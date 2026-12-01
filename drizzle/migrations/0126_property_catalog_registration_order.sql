-- The listing's original registration date is stable across edits, photo work and republication.
CREATE OR REPLACE FUNCTION public.cordial_site_search(f jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH area_filtered AS MATERIALIZED (SELECT d.*, p.created_at AS registered_at, CASE f->>'areaTipo' WHEN 'util' THEN d.area_util WHEN 'total' THEN d.area_total WHEN 'terreno' THEN d.area_terreno ELSE d.area_construida END selected_area FROM public.cordial_site_filtered(f) d JOIN public.properties p ON p.id=d.property_id), paged AS MATERIALIZED (
 SELECT public_id,row_number() OVER (ORDER BY
 CASE WHEN f->>'ordem'='preco_asc' THEN valor END ASC NULLS LAST,
 CASE WHEN f->>'ordem'='preco_desc' THEN valor END DESC NULLS LAST,
 CASE WHEN f->>'ordem'='area_desc' THEN selected_area END DESC NULLS LAST,
 registered_at DESC NULLS LAST, public_id) AS result_order FROM area_filtered
 ORDER BY CASE WHEN f->>'ordem'='preco_asc' THEN valor END ASC NULLS LAST,
 CASE WHEN f->>'ordem'='preco_desc' THEN valor END DESC NULLS LAST,
 CASE WHEN f->>'ordem'='area_desc' THEN selected_area END DESC NULLS LAST,
 registered_at DESC NULLS LAST, public_id
 LIMIT 12 OFFSET (greatest(1,least(10000,coalesce((f->>'pagina')::int,1)))-1)*12
), page_documents AS (
 SELECT p.result_order,d.document - 'description' || jsonb_build_object('description','') AS document
 FROM paged p JOIN public.cordial_site_documents d ON d.public_id=p.public_id
)
SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(document ORDER BY result_order) FROM page_documents),'[]'::jsonb),'total',(SELECT count(*) FROM area_filtered),'page',greatest(1,least(10000,coalesce((f->>'pagina')::int,1))),'pageSize',12)
$function$
;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.morar_site_search(f jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
WITH area_filtered AS MATERIALIZED (SELECT d.*, p.created_at AS registered_at, CASE f->>'areaTipo' WHEN 'util' THEN d.area_util WHEN 'total' THEN d.area_total WHEN 'terreno' THEN d.area_terreno ELSE d.area_construida END selected_area FROM public.morar_site_filtered(f) d JOIN public.properties p ON p.id=d.property_id), paged AS MATERIALIZED (
 SELECT public_id,row_number() OVER (ORDER BY
 CASE WHEN f->>'ordem'='preco_asc' THEN valor END ASC NULLS LAST,
 CASE WHEN f->>'ordem'='preco_desc' THEN valor END DESC NULLS LAST,
 CASE WHEN f->>'ordem'='area_desc' THEN selected_area END DESC NULLS LAST,
 registered_at DESC NULLS LAST, public_id) AS result_order FROM area_filtered
 ORDER BY CASE WHEN f->>'ordem'='preco_asc' THEN valor END ASC NULLS LAST,
 CASE WHEN f->>'ordem'='preco_desc' THEN valor END DESC NULLS LAST,
 CASE WHEN f->>'ordem'='area_desc' THEN selected_area END DESC NULLS LAST,
 registered_at DESC NULLS LAST, public_id
 LIMIT 12 OFFSET (greatest(1,least(10000,coalesce((f->>'pagina')::int,1)))-1)*12
), page_documents AS (
 SELECT p.result_order,d.document - 'description' || jsonb_build_object('description','') AS document
 FROM paged p JOIN public.morar_site_documents d ON d.public_id=p.public_id
)
SELECT jsonb_build_object('items',coalesce((SELECT jsonb_agg(document ORDER BY result_order) FROM page_documents),'[]'::jsonb),'total',(SELECT count(*) FROM area_filtered),'page',greatest(1,least(10000,coalesce((f->>'pagina')::int,1))),'pageSize',12)
$function$
;
