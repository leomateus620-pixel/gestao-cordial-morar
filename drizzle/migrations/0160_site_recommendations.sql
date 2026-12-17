-- Extend the controlled vocabulary. No contact destination, free text or advertising ID is stored.
ALTER TABLE site_audience.events DROP CONSTRAINT events_kind_check,
  ADD CONSTRAINT events_kind_check CHECK (kind IN (
    'session_start', 'page_view', 'menu_click', 'property_click', 'property_view', 'quick_view',
    'active_time', 'search', 'whatsapp_click', 'form_received', 'gallery_open',
    'favorite_change', 'selection_change', 'phone_click', 'email_click',
    'recommendation_shown', 'recommendation_open', 'recommendation_dismiss'
  )) NOT VALID;
--> statement-breakpoint
ALTER TABLE site_audience.events VALIDATE CONSTRAINT events_kind_check;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION site_audience.rank_pages(
  b text, e text, start_at timestamptz, stop_at timestamptz, min_sample int, row_limit int
) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, site_audience AS $$
  WITH counted AS (
    SELECT kind, CASE WHEN kind = 'menu_click' THEN menu ELSE page END AS key, count(*) AS count
      FROM site_audience.events
      WHERE brand = b AND environment = e AND happened_at >= start_at AND happened_at < stop_at
        AND kind IN ('page_view', 'menu_click')
      GROUP BY 1, 2 HAVING count(DISTINCT session_id) >= min_sample
  ), ranked AS (
    SELECT *, row_number() OVER (PARTITION BY kind ORDER BY count DESC, key) AS rank FROM counted
  )
  SELECT jsonb_build_object(
    'pages', coalesce(jsonb_agg(jsonb_build_object('key',key,'count',count) ORDER BY rank)
      FILTER (WHERE kind = 'page_view' AND rank <= row_limit), '[]'::jsonb),
    'menus', coalesce(jsonb_agg(jsonb_build_object('key',key,'count',count) ORDER BY rank)
      FILTER (WHERE kind = 'menu_click' AND rank <= row_limit), '[]'::jsonb)
  ) || CASE WHEN row_limit > 5 THEN jsonb_build_object('actions', (
    SELECT coalesce(jsonb_agg(jsonb_build_object('key', kind, 'count', n) ORDER BY n DESC, kind), '[]'::jsonb)
    FROM (
      SELECT kind, count(*) AS n FROM site_audience.events
      WHERE brand = b AND environment = e AND happened_at >= start_at AND happened_at < stop_at
        AND kind NOT IN ('session_start','page_view','property_view','active_time',
          'recommendation_shown','recommendation_open','recommendation_dismiss')
      GROUP BY kind
    ) totals
  ), 'suggestions', (
    -- Report an opened listing only after seeing the same public property on the
    -- next detail view. A failed link, unrelated navigation or reload does not count.
    WITH activity AS (
      SELECT kind, placement, happened_at, property_id,
        lead(kind) OVER w AS next_kind, lead(property_id) OVER w AS next_id,
        lead(is_reload) OVER w AS reload, lead(happened_at) OVER w AS next_at
      FROM site_audience.events
      WHERE brand = b AND environment = e AND happened_at >= start_at AND happened_at < stop_at
        AND (kind IN ('property_view','property_click','whatsapp_click',
              'recommendation_shown','recommendation_open','recommendation_dismiss')
             OR (kind = 'page_view' AND page <> 'property'))
      WINDOW w AS (PARTITION BY session_id ORDER BY sequence)
    ), counts AS (
      SELECT placement, jsonb_build_object(
        'shown', count(*) FILTER (WHERE kind = 'recommendation_shown'),
        'opens', count(*) FILTER (WHERE kind = 'recommendation_open'),
        'dismissed', count(*) FILTER (WHERE kind = 'recommendation_dismiss'),
        'whatsapp', count(*) FILTER (WHERE kind = 'whatsapp_click'),
        'details', count(*) FILTER (WHERE kind = 'property_click' AND next_kind = 'property_view'
          AND next_id = property_id AND NOT reload AND next_at <= happened_at + interval '2 minutes')
      ) AS metrics
      FROM activity WHERE placement IN ('suggestion_auto','suggestion_manual')
      GROUP BY placement
    )
    SELECT jsonb_object_agg(placement, metrics) FROM counts
  )) ELSE '{}'::jsonb END FROM ranked
$$;
