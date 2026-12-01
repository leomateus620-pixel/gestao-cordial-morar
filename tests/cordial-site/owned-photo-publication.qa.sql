-- Run inside a transaction in a validation database, or finish with ROLLBACK for a schema rehearsal.
-- All IDs and listings are synthetic. Rendered-file metadata is a fixture, never a production asset.
SELECT set_config('request.jwt.claim.role','service_role',true);
UPDATE public.app_settings SET value='null' WHERE key='site_media_worker_origin';
INSERT INTO public.app_settings(key,value) VALUES ('owned_photo_publication','false')
ON CONFLICT(key) DO UPDATE SET value=excluded.value;

CREATE TEMP TABLE photo_qa (
  legacy uuid DEFAULT gen_random_uuid(), fresh uuid DEFAULT gen_random_uuid(), broker uuid,
  old_url uuid, cordial_url uuid, morar_url uuid, initial_cover uuid,
  result jsonb
);
INSERT INTO photo_qa(broker) SELECT user_id FROM public.user_roles WHERE role='admin' LIMIT 1;

INSERT INTO public.properties(id,source,source_property_id,carteira,operacao,tipo,cidade,valor,created_at,registration_completed_at)
SELECT legacy,'gestao_cordial','qa-realce-'||legacy,'cordial','venda','Casa','Teste de realce de galerias',100000,'2020-01-01'::timestamptz,now()
FROM photo_qa
UNION ALL
SELECT fresh,'gestao_cordial','qa-realce-'||fresh,'cordial','venda','Casa','Teste de realce de galerias',200000,'2021-01-01'::timestamptz,now()
FROM photo_qa;
INSERT INTO public.property_images(property_id,storage_path,original_storage_path,file_name,position,is_cover,processing_status,width,height)
SELECT legacy,legacy||'/qa-old-'||n||'.jpg',legacy||'/qa-old-'||n||'.jpg','qa-old-'||n||'.jpg',n,n=0,'legacy',960,640
FROM photo_qa CROSS JOIN generate_series(0,4) n;
UPDATE photo_qa SET old_url=(public.cordial_site_request_publication(legacy,broker,true)->>'publicId')::uuid;
-- Deliberately publish the older registration later. Date of publication must not change catalog order.
UPDATE public.cordial_site_publications s SET published_at=now()+interval '1 day' WHERE s.property_id=(SELECT legacy FROM photo_qa);

UPDATE public.app_settings SET value='true' WHERE key='owned_photo_publication';
INSERT INTO public.property_images(property_id,storage_path,original_storage_path,file_name,position,is_cover)
SELECT fresh,fresh||'/qa-'||n||'.jpg',fresh||'/qa-'||n||'.jpg','qa-'||n||'.jpg',n,n=0
FROM photo_qa CROSS JOIN generate_series(0,23) n;
UPDATE photo_qa SET cordial_url=(public.cordial_site_request_publication(fresh,broker,true)->>'publicId')::uuid;
UPDATE photo_qa SET morar_url=(public.morar_site_request_publication(fresh,broker,true)->>'publicId')::uuid;

SET CONSTRAINTS ALL IMMEDIATE;
DO $$
DECLARE q photo_qa;
DECLARE lease uuid := gen_random_uuid();
DECLARE j jsonb;
BEGIN
  SELECT * INTO q FROM photo_qa;
  IF (SELECT count(*) FROM public.owned_photo_analysis WHERE property_id=q.fresh)<>24
     OR (SELECT count(*) FROM public.owned_photo_assets a JOIN public.owned_photo_analysis k ON k.id=a.analysis_id WHERE k.property_id=q.fresh)<>48 THEN
    RAISE EXCEPTION '24 analyses must serve 48 brand assets';
  END IF;
  IF EXISTS (SELECT 1 FROM public.owned_photo_analysis WHERE property_id=q.legacy) THEN
    RAISE EXCEPTION 'a historical gallery was enqueued';
  END IF;
  IF public.owned_photo_read_gallery('cordial',q.cordial_url)<>'[]'::jsonb OR public.owned_photo_read_gallery('morar',q.morar_url)<>'[]'::jsonb
     OR EXISTS (SELECT 1 FROM cordial_site_eligible WHERE property_id=q.fresh)
     OR EXISTS (SELECT 1 FROM morar_site_eligible WHERE property_id=q.fresh) THEN
    RAISE EXCEPTION 'new listing was visible before all files were ready';
  END IF;
  j:=public.owned_photo_claim(lease);
  IF j->>'kind' IS DISTINCT FROM 'analysis' OR NOT public.owned_photo_begin_analysis((j->'analysis'->>'id')::uuid,lease) THEN
    RAISE EXCEPTION 'no analysis was claimable';
  END IF;
  IF NOT public.owned_photo_finish_analysis((j->'analysis'->>'id')::uuid,lease,'retry','limite de QA',NULL,60,true) THEN
    RAISE EXCEPTION 'provider rejection was not recovered';
  END IF;
  IF public.owned_photo_claim(gen_random_uuid()) IS NOT NULL THEN
    RAISE EXCEPTION 'supplier pause did not stop new calls';
  END IF;
END $$;

-- Model successful independently running workers. Actual file integrity is tested through the HTTP and worker suites.
UPDATE public.owned_photo_analysis SET state='ready',plan='{"focalX":0.35,"focalY":0.6}' WHERE property_id=(SELECT fresh FROM photo_qa);
UPDATE public.owned_photo_assets a SET state='ready',
  variants='{"thumb":{"width":480,"height":320},"card":{"width":960,"height":640},"full":{"width":1440,"height":960}}'
FROM public.owned_photo_analysis k WHERE a.analysis_id=k.id AND k.property_id=(SELECT fresh FROM photo_qa) AND a.id<>(
  SELECT a0.id FROM public.owned_photo_assets a0 JOIN public.owned_photo_analysis k0 ON k0.id=a0.analysis_id
  WHERE k0.property_id=(SELECT fresh FROM photo_qa) AND a0.brand='cordial' LIMIT 1
);

DO $$
DECLARE q photo_qa;
DECLARE j jsonb;
DECLARE lease uuid := gen_random_uuid();
BEGIN
  SELECT * INTO q FROM photo_qa;
  PERFORM public.owned_photo_reconcile(q.fresh);
  IF public.owned_photo_read_gallery('cordial',q.cordial_url)<>'[]'::jsonb
     OR jsonb_array_length(public.owned_photo_read_gallery('morar',q.morar_url))<>24 THEN
    RAISE EXCEPTION 'partial brand readiness escaped its own destination';
  END IF;
  j:=public.owned_photo_claim(lease);
  IF j->>'kind' IS DISTINCT FROM 'render' OR NOT public.owned_photo_finish_asset(
    (j->>'id')::uuid,lease,'ready',
    '{"thumb":{"width":480,"height":320},"card":{"width":960,"height":640},"full":{"width":1440,"height":960}}'
  ) THEN RAISE EXCEPTION 'final file did not switch the complete gallery'; END IF;
  IF jsonb_array_length(public.owned_photo_read_gallery('cordial',q.cordial_url))<>24
     OR (SELECT document->'cover'->>'focalX' FROM public.cordial_site_documents WHERE public_id=q.cordial_url) IS DISTINCT FROM '0.35'
     OR (public.cordial_site_search('{"cidade":"Teste de realce de galerias"}')->'items'->0->>'id')::uuid IS DISTINCT FROM q.cordial_url THEN
    RAISE EXCEPTION 'published deck, focus or chronological ordering differs';
  END IF;
  IF (SELECT document->'cover'->>'version' FROM public.cordial_site_documents WHERE public_id=q.cordial_url)
     IS NOT DISTINCT FROM (SELECT document->'cover'->>'version' FROM public.morar_site_documents WHERE public_id=q.morar_url) THEN
    RAISE EXCEPTION 'brand variants did not get independent identities';
  END IF;
  UPDATE photo_qa SET initial_cover=(public.owned_photo_read_gallery('cordial',q.cordial_url)->0->>'id')::uuid;
END $$;

-- Add three, replace one, and move the replacement to the cover in another transaction boundary.
SET CONSTRAINTS ALL DEFERRED;
INSERT INTO public.property_images(property_id,storage_path,original_storage_path,file_name,position,is_cover)
SELECT fresh,fresh||'/qa-new-'||n||'.jpg',fresh||'/qa-new-'||n||'.jpg','qa-new-'||n||'.jpg',n,false
FROM photo_qa CROSS JOIN generate_series(24,26) n;
DO $$
DECLARE pid uuid := (SELECT fresh FROM photo_qa);
DECLARE old_image uuid := (SELECT id FROM property_images WHERE property_id=pid AND position=1);
DECLARE replacement uuid;
BEGIN
  replacement:=public.property_image_stage_replacement(pid,old_image,
    jsonb_build_object('storage_path',pid||'/qa-replacement.jpg','original_storage_path',pid||'/qa-replacement.jpg',
                       'file_name','qa-replacement.jpg'));
  PERFORM public.property_image_replace_atomic(pid,old_image,replacement,NULL);
  IF (SELECT owned_photo_slot FROM property_images WHERE id=replacement) IS DISTINCT FROM old_image THEN
    RAISE EXCEPTION 'replacement lost its publication slot';
  END IF;
END $$;
UPDATE public.property_images SET is_cover=(position=1) WHERE property_id=(SELECT fresh FROM photo_qa);
SET CONSTRAINTS ALL IMMEDIATE;

DO $$
DECLARE q photo_qa;
DECLARE removed uuid;
DECLARE asset record;
DECLARE stale_lease uuid := gen_random_uuid();
BEGIN
  SELECT * INTO q FROM photo_qa;
  IF (SELECT count(*) FROM public.owned_photo_analysis WHERE property_id=q.fresh)<>28
     OR jsonb_array_length(public.owned_photo_read_gallery('cordial',q.cordial_url))<>24
     OR (public.owned_photo_read_gallery('cordial',q.cordial_url)->0->>'id')::uuid IS DISTINCT FROM q.initial_cover THEN
    RAISE EXCEPTION 'expected four analyses and last good gallery';
  END IF;
  SELECT id INTO removed FROM public.property_images WHERE property_id=q.fresh AND position=26;
  SELECT a.id INTO asset FROM public.owned_photo_assets a JOIN public.owned_photo_analysis k ON k.id=a.analysis_id
  WHERE k.image_id=removed AND a.brand='cordial';
  UPDATE public.owned_photo_assets SET state='running',lease=stale_lease,lease_until=now()+interval '1 minute' WHERE id=asset.id;
  DELETE FROM public.property_images WHERE id=removed;
  PERFORM public.owned_photo_finish_asset(asset.id,stale_lease,'ready',
    '{"thumb":{"width":480,"height":320},"card":{"width":960,"height":640},"full":{"width":1440,"height":960}}');
  PERFORM public.cordial_site_request_publication(q.fresh,q.broker,false);
  UPDATE public.owned_photo_analysis SET state='ready',plan='{"focalX":0.5,"focalY":0.5}' WHERE property_id=q.fresh;
  UPDATE public.owned_photo_assets a SET state='ready',variants='{"thumb":{"width":480,"height":320},"card":{"width":960,"height":640},"full":{"width":1440,"height":960}}'
  FROM public.owned_photo_analysis k WHERE a.analysis_id=k.id AND k.property_id=q.fresh AND a.requested;
  PERFORM public.owned_photo_reconcile(q.fresh);
  IF public.owned_photo_read_gallery('cordial',q.cordial_url)<>'[]'::jsonb
     OR jsonb_array_length(public.owned_photo_read_gallery('morar',q.morar_url))<>26
     OR EXISTS (SELECT 1 FROM public.morar_site_authorized_media WHERE id=removed) THEN
    RAISE EXCEPTION 'a late job restored a withdrawal or removed photo';
  END IF;
  UPDATE photo_qa SET result=jsonb_build_object('initialPhotos',24,'brands',2,'initialAnalyses',24,'newAnalyses',4,'finalMorarPhotos',26,'withdrawnCordial',true,'rateLimitRespected',true);
END $$;
-- An existing site's first edit retains every already-published photo and only queues the new upload.
INSERT INTO property_images(property_id,storage_path,original_storage_path,file_name,position)
SELECT legacy,legacy||'/qa-added.jpg',legacy||'/qa-added.jpg','qa-added.jpg',5 FROM photo_qa;
DO $$
DECLARE q photo_qa;
BEGIN
  SELECT * INTO q FROM photo_qa;
  IF (SELECT count(*) FROM public.owned_photo_analysis WHERE property_id=q.legacy)<>1
    OR jsonb_array_length(public.owned_photo_read_gallery('cordial',q.old_url))<>5 THEN
    RAISE EXCEPTION 'historical images should survive an incremental upload without analysis';
  END IF;
  UPDATE photo_qa SET result=result||'{"historicalPhotosRetained":5,"historicalNewAnalyses":1}';
END $$;
SELECT result AS validation FROM photo_qa;
