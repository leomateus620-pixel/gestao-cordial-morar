-- Extend the controlled vocabulary. No contact destination, free text or advertising ID is stored.
ALTER TABLE site_audience.events DROP CONSTRAINT events_kind_check,
  ADD CONSTRAINT events_kind_check CHECK (kind IN (
    'session_start', 'page_view', 'menu_click', 'property_click', 'property_view', 'quick_view',
    'active_time', 'search', 'whatsapp_click', 'form_received', 'gallery_open',
    'favorite_change', 'selection_change', 'phone_click', 'email_click',
    'recommendation_shown', 'recommendation_open', 'recommendation_dismiss',
    'recommendation_control', 'recommendation_eligible', 'recommendation_insufficient', 'recommendation_inventory', 'recommendation_fallback', 'recommendation_model', 'recommendation_deterministic'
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
        AND kind NOT IN ('session_start','page_view','property_view','active_time') AND kind !~ '^recommendation_'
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
        AND (kind IN ('property_view','property_click','whatsapp_click') OR kind ~ '^recommendation_'
             OR (kind = 'page_view' AND page <> 'property'))
      WINDOW w AS (PARTITION BY session_id ORDER BY sequence)
    ), counts AS (
      SELECT placement, jsonb_build_object(
        'control', count(*) FILTER (WHERE kind = 'recommendation_control'),
        'eligible', count(*) FILTER (WHERE kind = 'recommendation_eligible'),
        'insufficient', count(*) FILTER (WHERE kind = 'recommendation_insufficient'),
        'inventory', count(*) FILTER (WHERE kind = 'recommendation_inventory'),
        'fallback', count(*) FILTER (WHERE kind = 'recommendation_fallback'),
        'model', count(*) FILTER (WHERE kind = 'recommendation_model'),
        'deterministic', count(*) FILTER (WHERE kind = 'recommendation_deterministic'),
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
--> statement-breakpoint
-- Same canonical, available publications and filter contract as *_site_search.
-- Never return an internal ID or any document through this ranking function.
CREATE FUNCTION public.site_recommendation_candidates(
  _brand text, f jsonb, pref jsonb, excluded uuid[], viewed uuid[]
) RETURNS TABLE (id uuid, score numeric)
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = pg_catalog, public AS $$
BEGIN
  IF _brand NOT IN ('cordial','morar') OR pref->>'version' IS DISTINCT FROM '2'
     OR f->>'tipo' IS NULL OR f->>'finalidade' IS NULL OR f->>'fotos' IS DISTINCT FROM 'sim'
     OR (f->>'precoMax' IS NULL AND f->>'valorModo' IS DISTINCT FROM 'consulte')
     OR f ?| ARRAY['q','referencia'] THEN RETURN; END IF;
  RETURN QUERY
  WITH matching AS (
    SELECT * FROM public.cordial_site_filtered(f) WHERE _brand = 'cordial'
    UNION ALL
    SELECT * FROM public.morar_site_filtered(f) WHERE _brand = 'morar'
  ), candidates AS (
    -- Each publication has a single property_id (PK) and public_id (UNIQUE).
    SELECT d.*, CASE pref#>>'{area,kind}'
      WHEN 'util' THEN d.area_util WHEN 'construida' THEN d.area_construida
      WHEN 'terreno' THEN d.area_terreno WHEN 'total' THEN d.area_total END AS surface
    FROM matching d WHERE NOT (d.public_id = ANY(excluded))
      AND btrim(d.public_reference) <> '' AND (d.valor_modo = 'consulte' OR d.valor > 0)
  )
  SELECT c.public_id,
    (CASE WHEN c.cidade = pref#>>'{city,value}' THEN (pref#>>'{city,weight}')::int ELSE 0 END
    + CASE WHEN c.cidade = coalesce(f->>'cidade', pref#>>'{city,value}')
        AND c.bairro = pref#>>'{district,value}' THEN (pref#>>'{district,weight}')::int ELSE 0 END
    + CASE WHEN c.vagas = (pref#>>'{parking,value}')::int THEN (pref#>>'{parking,weight}')::int ELSE 0 END
    + CASE WHEN c.dormitorios = (pref#>>'{bedrooms,value}')::int THEN (pref#>>'{bedrooms,weight}')::int ELSE 0 END
    + CASE WHEN c.mobiliado = (pref#>>'{furnished,value}')::boolean THEN (pref#>>'{furnished,weight}')::int ELSE 0 END
    + CASE WHEN c.aceita_financiamento = (pref#>>'{financing,value}')::boolean THEN (pref#>>'{financing,weight}')::int ELSE 0 END
    + coalesce((pref#>>'{price,weight}')::numeric *
        greatest(0,1 - 4 * abs(c.valor / nullif((pref#>>'{price,value}')::numeric,0) - 1)),0)
    + coalesce((pref#>>'{area,weight}')::numeric *
        greatest(0,1 - 4 * abs(c.surface / nullif((pref#>>'{area,value}')::numeric,0) - 1)),0)
    )::numeric AS affinity
  FROM candidates c
  ORDER BY affinity DESC, (c.public_id = ANY(viewed)), c.published_at DESC NULLS LAST, c.public_id
  LIMIT 18;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.site_recommendation_candidates(text,jsonb,jsonb,uuid[],uuid[]) FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.site_recommendation_candidates(text,jsonb,jsonb,uuid[],uuid[]) TO service_role;
