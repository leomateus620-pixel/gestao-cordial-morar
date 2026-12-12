-- Extend 0120 in place. No new public RPC, table, grant or identifiers.
-- Use ingestion sequence (including ordered events in a single batch), not tied timestamps.
-- An explicit search is distinct from opening a catalog. Existing behavior metrics are preserved.
CREATE OR REPLACE FUNCTION site_audience.engagement(
  b text, e text, start_at timestamptz, stop_at timestamptz, expires_at timestamptz,
  report_at timestamptz, min_sample int, rank_limit int
) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, site_audience AS $$
  WITH picked AS MATERIALIZED (
    SELECT v.* FROM site_audience.events v WHERE v.brand = b AND v.environment = e
      AND v.happened_at >= start_at AND v.happened_at < stop_at
  ), sessions AS MATERIALIZED (
    SELECT s.id, s.visitor_id, s.last_activity_at, s.measurable_activity,
      count(*) FILTER (WHERE v.kind = 'page_view') AS pages,
      count(DISTINCT property_id) FILTER (WHERE v.kind = 'property_view') AS properties,
      bool_or(v.kind NOT IN ('session_start','page_view','property_view','active_time')) AS interacted,
      bool_or(v.kind = 'form_received') AS form
    FROM picked v JOIN site_audience.sessions s ON (s.brand,s.environment,s.id) = (b,e,v.session_id)
    GROUP BY s.id,s.visitor_id,s.last_activity_at,s.measurable_activity,s.started_at
    HAVING bool_or(v.kind = 'page_view')
  ), durations AS (
    SELECT s.id, least(sum(v.active_seconds), greatest(0,floor(extract(epoch FROM
      least(stop_at,s.last_activity_at) - greatest(start_at,x.started_at)))))::integer AS seconds
    FROM sessions s JOIN picked v ON v.session_id = s.id AND v.kind = 'active_time'
    JOIN site_audience.sessions x ON (x.brand,x.environment,x.id) = (b,e,s.id)
    WHERE s.measurable_activity GROUP BY s.id,s.last_activity_at,x.started_at
  ), property_views AS MATERIALIZED (
    SELECT v.session_id,v.sequence,v.happened_at,v.property_id,v.is_reload,
      row_number() OVER (PARTITION BY v.session_id,v.property_id ORDER BY v.sequence) AS seen_order,
      CASE WHEN v.is_reload THEN false ELSE EXISTS (
        SELECT FROM site_audience.sessions earlier
        JOIN site_audience.events ev ON (ev.brand,ev.environment,ev.session_id) = (b,e,earlier.id)
          AND ev.kind = 'property_view' AND ev.property_id = v.property_id
          AND ev.happened_at >= expires_at AND (ev.happened_at,ev.sequence) < (v.happened_at,v.sequence)
        WHERE earlier.brand = b AND earlier.environment = e AND earlier.visitor_id = s.visitor_id
          AND earlier.id <> v.session_id
      ) END AS returned
    FROM picked v JOIN sessions s ON s.id = v.session_id WHERE v.kind = 'property_view'
  ), steps AS (
    SELECT session_id, min(sequence) AS first_search FROM picked
    WHERE kind = 'search' OR (kind = 'page_view' AND page = 'search') GROUP BY session_id
  ), first_property_after_search AS (
    SELECT DISTINCT ON (v.session_id) v.session_id,v.property_id,v.sequence
    FROM property_views v JOIN steps k ON k.session_id = v.session_id AND v.sequence > k.first_search
    ORDER BY v.session_id,v.sequence
  ), actions AS (
    SELECT session_id,
      min(sequence) FILTER (WHERE kind = 'search') AS applied,
      max(sequence) FILTER (WHERE kind IN ('whatsapp_click','phone_click','email_click','form_received')) AS contacted,
      count(*) FILTER (WHERE kind = 'whatsapp_click') AS wa_clicks,
      count(*) FILTER (WHERE kind = 'form_received') AS receipts
    FROM picked GROUP BY session_id
  ), first_listing AS (
    SELECT DISTINCT ON (v.session_id) v.session_id, v.property_id, v.sequence
    FROM property_views v JOIN actions a USING (session_id)
    WHERE v.sequence > a.applied AND NOT v.is_reload
    ORDER BY v.session_id, v.sequence
  ), second_listing AS (
    SELECT v.session_id, min(v.sequence) AS sequence
    FROM property_views v JOIN first_listing f USING (session_id)
    WHERE v.sequence > f.sequence AND v.property_id <> f.property_id AND NOT v.is_reload
    GROUP BY v.session_id
  ), journey AS (
    -- A receipt after midnight belongs to the new period, even if the page
    -- was opened before it. Only sessions with a page here enter the funnel.
    SELECT count(s.id) AS entered, count(a.applied) FILTER (WHERE s.id IS NOT NULL) AS searches,
      count(f.sequence) AS first_views, count(t.sequence) AS second_views,
      count(*) FILTER (WHERE a.contacted > t.sequence) AS contacts,
      sum(a.wa_clicks) AS clicks, sum(a.receipts) AS receipts
    FROM actions a LEFT JOIN sessions s ON s.id = a.session_id
    LEFT JOIN first_listing f ON s.id = f.session_id
    LEFT JOIN second_listing t ON s.id = t.session_id
  ), last_whatsapp AS (
    SELECT session_id,property_id,max(sequence) AS sequence FROM picked
    WHERE kind = 'whatsapp_click' AND property_id IS NOT NULL GROUP BY session_id,property_id
  ), session_views AS (
    SELECT v.session_id,
      bool_or(v.seen_order > 1 AND NOT v.is_reload) AS reopened,
      bool_or(v.returned) AS returned,
      bool_or(c.sequence > v.sequence) AS reached_whatsapp,
      bool_or(v.sequence > f.sequence AND v.property_id <> f.property_id) AS found_second
    FROM property_views v LEFT JOIN first_property_after_search f ON f.session_id = v.session_id
    LEFT JOIN last_whatsapp c ON c.session_id = v.session_id AND c.property_id = v.property_id
    GROUP BY v.session_id
  ), behavior AS (
    SELECT count(*) AS sessions,
      count(*) FILTER (WHERE s.properties >= 2) AS multi,
      count(*) FILTER (WHERE s.properties > 0) AS property_sessions,
      count(*) FILTER (WHERE s.form) AS forms,
      count(*) FILTER (WHERE k.session_id IS NOT NULL) AS searched,
      count(*) FILTER (WHERE q.reopened) AS reopened,
      count(*) FILTER (WHERE q.returned) AS returned,
      count(*) FILTER (WHERE q.reached_whatsapp) AS reached_whatsapp,
      count(*) FILTER (WHERE q.found_second) AS second_after_search,
      count(*) FILTER (WHERE d.seconds > 0) AS time_sample,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY d.seconds) FILTER (WHERE d.seconds > 0) AS median_seconds,
      count(*) FILTER (WHERE d.seconds > 0 AND s.last_activity_at < stop_at
        AND s.last_activity_at <= report_at - interval '30 minutes') AS exit_sample,
      count(*) FILTER (WHERE d.seconds > 0 AND d.seconds < 10 AND s.pages = 1 AND NOT s.interacted
        AND s.last_activity_at < stop_at AND s.last_activity_at <= report_at - interval '30 minutes') AS exited_fast
    FROM sessions s LEFT JOIN durations d ON d.id = s.id
    LEFT JOIN session_views q ON q.session_id = s.id LEFT JOIN steps k ON k.session_id = s.id
  ), property_history AS (
    SELECT property_id,
      count(*) FILTER (WHERE seen_order > 1 AND NOT is_reload) AS reopens,
      count(DISTINCT session_id) FILTER (WHERE returned) AS return_sessions
    FROM property_views GROUP BY property_id
  ), property_counts AS (
    SELECT property_id,
      count(DISTINCT session_id) FILTER (WHERE kind IN ('property_click','property_view')) AS sample,
      count(*) FILTER (WHERE kind = 'property_view') AS views,
      count(*) FILTER (WHERE kind = 'property_click') AS clicks,
      count(DISTINCT session_id) FILTER (WHERE kind = 'property_view') AS sessions,
      count(*) FILTER (WHERE kind = 'quick_view') AS previews,
      count(*) FILTER (WHERE kind = 'whatsapp_click') AS whatsapp,
      count(*) FILTER (WHERE kind = 'form_received') AS forms
    FROM picked WHERE property_id IS NOT NULL
    GROUP BY property_id HAVING bool_or(kind IN ('property_view','property_click'))
  ), ranked AS (
    SELECT p.*, coalesce(h.reopens,0) AS reopens,coalesce(h.return_sessions,0) AS return_sessions,
      row_number() OVER (ORDER BY views DESC,clicks DESC,p.property_id) AS view_rank,
      row_number() OVER (ORDER BY clicks DESC,views DESC,p.property_id) AS click_rank
    FROM property_counts p LEFT JOIN property_history h USING(property_id)
  ), property_json AS (
    SELECT view_rank,click_rank,views,clicks,
      jsonb_build_object('publicId', property_id, 'listing', NULL, 'views', views, 'clicks', clicks,
        'sessions', CASE WHEN sample >= min_sample THEN sessions END, 'reopens', CASE WHEN sample >= min_sample THEN reopens END, 'returnSessions', CASE WHEN sample >= min_sample THEN return_sessions END,
        'whatsapp', CASE WHEN sample >= min_sample THEN whatsapp END, 'forms', CASE WHEN sample >= min_sample THEN forms END, 'previews', CASE WHEN sample >= min_sample THEN previews END) AS item
    FROM ranked
  )
  SELECT jsonb_build_object(
    'properties', (
      SELECT jsonb_build_object(
        'views', coalesce(jsonb_agg(item ORDER BY view_rank) FILTER (WHERE views > 0 AND view_rank <= rank_limit),'[]'::jsonb),
        'clicks', coalesce(jsonb_agg(item ORDER BY click_rank) FILTER (WHERE clicks > 0 AND click_rank <= rank_limit),'[]'::jsonb)
      ) FROM property_json
    ),
    'journey', (SELECT CASE WHEN entered >= min_sample THEN jsonb_build_object(
      'entries', entered, 'searches', searches, 'first', first_views,
      'second', second_views, 'contacts', contacts, 'whatsappClicks', clicks, 'forms', receipts
    ) END FROM journey),
    'behavior', jsonb_build_object(
      'quickExits',site_audience.ratio(exited_fast,exit_sample,min_sample),
      'activeTime',CASE WHEN time_sample >= min_sample
        THEN jsonb_build_object('medianSeconds',median_seconds,'sample',time_sample,'total',sessions) END,
      'multipleProperties',site_audience.ratio(multi,sessions,min_sample),
      'sameSessionReopen',site_audience.ratio(reopened,property_sessions,min_sample),
      'laterSessionReturn',site_audience.ratio(returned,property_sessions,min_sample),
      'searchToSecondProperty',site_audience.ratio(second_after_search,searched,min_sample),
      'propertyToWhatsapp',site_audience.ratio(reached_whatsapp,property_sessions,min_sample),
      'forms',site_audience.ratio(forms,sessions,min_sample)
    )
  ) FROM behavior
$$;
