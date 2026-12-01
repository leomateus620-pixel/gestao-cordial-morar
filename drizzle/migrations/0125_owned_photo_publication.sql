-- Publication photos are retained independently of the weekly showcase and Realce.
-- Setting owned_photo_publication = true enables new galleries after the worker is deployed.
CREATE TABLE public.owned_photo_galleries (
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  brand text NOT NULL CHECK (brand IN ('cordial', 'morar')),
  wanted jsonb NOT NULL DEFAULT '[]',
  active jsonb NOT NULL DEFAULT '[]',
  legacy jsonb NOT NULL DEFAULT '[]',
  PRIMARY KEY (property_id, brand)
);
CREATE TABLE public.owned_photo_analysis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  image_id uuid NOT NULL,
  source_version text NOT NULL,
  source_path text NOT NULL,
  source_checksum text,
  treatment_version text NOT NULL,
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','retry','ready','failed','uncertain')),
  attempts integer NOT NULL DEFAULT 0,
  provider_calls integer NOT NULL DEFAULT 0,
  submitted_at timestamptz,
  provider_id text,
  plan jsonb,
  error text,
  next_at timestamptz NOT NULL DEFAULT now(),
  lease uuid,
  lease_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  UNIQUE (image_id, source_version, treatment_version)
);
CREATE TABLE public.owned_photo_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id uuid NOT NULL REFERENCES public.owned_photo_analysis(id) ON DELETE CASCADE,
  brand text NOT NULL CHECK (brand IN ('cordial', 'morar')),
  render_version text NOT NULL,
  requested boolean NOT NULL DEFAULT true,
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','retry','ready','failed')),
  attempts integer NOT NULL DEFAULT 0,
  variants jsonb CHECK (variants IS NULL OR variants ?& ARRAY['thumb','card','full']),
  error text,
  next_at timestamptz NOT NULL DEFAULT now(),
  lease uuid,
  lease_until timestamptz,
  UNIQUE (analysis_id, brand, render_version)
);
CREATE TABLE public.owned_photo_worker_state (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  dispatch_at timestamptz,
  supplier_pause_until timestamptz NOT NULL DEFAULT '-infinity',
  supplier_window timestamptz NOT NULL DEFAULT '-infinity',
  supplier_starts integer NOT NULL DEFAULT 0
);
INSERT INTO public.owned_photo_worker_state DEFAULT VALUES;
CREATE INDEX owned_photo_analysis_property ON public.owned_photo_analysis(property_id);
CREATE INDEX owned_photo_analysis_queue ON public.owned_photo_analysis(next_at, id)
  WHERE state IN ('queued','running','retry');
CREATE INDEX owned_photo_assets_queue ON public.owned_photo_assets(next_at, id)
  WHERE requested AND state IN ('queued','running','retry');

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['owned_photo_galleries','owned_photo_analysis','owned_photo_assets','owned_photo_worker_state'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('CREATE POLICY meta_reviewer_block ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.has_role(auth.uid(), ''meta_reviewer''))', t);
    EXECUTE format('CREATE POLICY atendimentos_viewer_block ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (NOT public.has_role(auth.uid(), ''atendimentos_viewer''))', t);
  END LOOP;
END $$;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('owned-publication-photos', 'owned-publication-photos', false, 10485760, ARRAY['image/jpeg']);
ALTER TABLE public.property_images ADD COLUMN owned_photo_slot uuid;
--> statement-breakpoint
CREATE FUNCTION public.owned_photo_enabled() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT value = 'true'::jsonb FROM app_settings WHERE key = 'owned_photo_publication'), false)
$$;

CREATE FUNCTION public.owned_photo_source_version(i public.property_images) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT md5(jsonb_build_array(coalesce(i.original_storage_path, i.storage_path),
         coalesce(i.original_checksum, i.content_hash))::text)
$$;

-- Preserve the exact historical projection until a property first needs its own manifest.
DO $$
DECLARE brand text;
DECLARE definition text;
BEGIN
  FOREACH brand IN ARRAY ARRAY['cordial','morar'] LOOP
    definition := pg_get_viewdef(format('public.%I', brand || '_site_authorized_media')::regclass, true);
    EXECUTE format('CREATE VIEW public.%I WITH (security_invoker=true) AS %s', brand || '_site_legacy_photo_media', definition);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', brand || '_site_legacy_photo_media');
    EXECUTE format('GRANT SELECT ON public.%I TO service_role, public_bot_owner', brand || '_site_legacy_photo_media');
  END LOOP;
END $$;
GRANT SELECT (property_id, brand, active) ON public.owned_photo_galleries TO public_bot_owner;
CREATE POLICY public_bot_projector_read ON public.owned_photo_galleries FOR SELECT TO public_bot_owner USING (true);

CREATE FUNCTION public.owned_photo_capture(_property uuid, _brand text, _new_destination boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE old_gallery jsonb;
DECLARE retained jsonb;
DECLARE previous_public_id uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM owned_photo_galleries WHERE property_id=_property AND brand=_brand) THEN RETURN; END IF;
  EXECUTE format('SELECT public_id FROM %I WHERE property_id=$1 AND published_at IS NOT NULL',
    _brand || '_site_publications') INTO previous_public_id USING _property;
  IF previous_public_id IS NULL THEN
    IF _new_destination THEN
      INSERT INTO owned_photo_galleries(property_id,brand) VALUES (_property,_brand)
      ON CONFLICT (property_id,brand) DO NOTHING;
    END IF;
    RETURN;
  END IF;
  EXECUTE format(
    'SELECT jsonb_agg(jsonb_build_object(''slot'',coalesce(i.owned_photo_slot,i.id),
       ''image_id'',i.id,''source_version'',owned_photo_source_version(i),''id'',m.id,
       ''version'',m.version,''storage_path'',m.storage_path,''width'',m.width,''height'',m.height,
       ''position'',m.position) ORDER BY m.position,m.id)
     FROM %I m JOIN %I a ON a.id=m.id JOIN property_images i ON i.id=a.image_id
     WHERE m.public_id=$1 AND i.property_id=$2 AND NOT coalesce(i.pending_remote_delete,false)',
    _brand || '_site_legacy_photo_media', _brand || '_site_media')
    INTO old_gallery USING previous_public_id,_property;
  retained := old_gallery;
  IF retained IS NULL THEN
    -- A withdrawn listing can reuse its last approved files when it returns.
    -- Only exact, previously approved file versions qualify, and nothing here makes them public.
    EXECUTE format(
      'SELECT jsonb_agg(jsonb_build_object(''slot'',coalesce(i.owned_photo_slot,i.id),
         ''image_id'',i.id,''source_version'',owned_photo_source_version(i),''id'',a.id,
         ''version'',a.approved_signature,''width'',i.width,''height'',i.height,''position'',i.position,
         ''storage_path'',CASE WHEN i.processing_status=''ready'' THEN i.processed_storage_path ELSE i.storage_path END)
        ORDER BY i.position,i.id)
       FROM %1$I b JOIN property_images i ON i.property_id=b.property_id
       JOIN %2$I a ON a.image_id=i.id AND a.approved_signature=%3$I(i)
       WHERE b.property_id=$1 AND b.published_at IS NOT NULL
         AND NOT coalesce(i.pending_remote_delete,false) AND i.storage_path !~ ''(^https?:|\.\.)''
         AND (i.processing_status=''legacy'' OR (i.processing_status=''ready'' AND i.processed_storage_path IS NOT NULL
              AND i.watermark_variant IN (%4$L,''morar-cordial'')))',
      _brand || '_site_publications', _brand || '_site_media', _brand || '_site_image_signature', _brand)
      INTO retained USING _property;
  END IF;
  IF retained IS NOT NULL OR _new_destination THEN
    INSERT INTO owned_photo_galleries(property_id,brand,legacy,active)
    VALUES (_property,_brand,coalesce(retained,'[]'),coalesce(old_gallery,'[]'))
    ON CONFLICT (property_id,brand) DO NOTHING;
  END IF;
END $$;

DO $$
DECLARE brand text;
DECLARE definition text;
BEGIN
  FOREACH brand IN ARRAY ARRAY['cordial','morar'] LOOP
    EXECUTE format($view$
      CREATE OR REPLACE VIEW public.%1$I WITH (security_invoker=true) AS
      SELECT l.id,l.public_id,l.property_id,l.position,l.version,l.width,l.height,l.storage_path,
        null::double precision AS focal_x,null::double precision AS focal_y
      FROM public.%2$I l
      WHERE NOT EXISTS (SELECT 1 FROM public.owned_photo_galleries g
                        WHERE g.property_id=l.property_id AND g.brand=%3$L)
      UNION ALL
      SELECT m.id,e.public_id,g.property_id,m.position,m.version,m.width,m.height,m.storage_path,
        m.focal_x,m.focal_y
      FROM public.%4$I e
      JOIN public.owned_photo_galleries g ON g.property_id=e.property_id AND g.brand=%3$L
      CROSS JOIN LATERAL jsonb_to_recordset(g.active) AS m(
        id uuid,position integer,version text,width integer,height integer,storage_path text,
        focal_x double precision,focal_y double precision)
    $view$, brand || '_site_authorized_media', brand || '_site_legacy_photo_media', brand, brand || '_site_eligible');

    definition := pg_get_viewdef(format('public.%I', brand || '_site_documents')::regclass, true);
    -- Keep the existing catalog/search/SEO shape and carry the cover's own framing.
    definition := replace(definition,
      '''position'', m."position") ORDER BY',
      '''position'', m."position", ''focalX'', m.focal_x, ''focalY'', m.focal_y) ORDER BY');
    EXECUTE format('CREATE OR REPLACE VIEW public.%I WITH (security_invoker=true) AS %s', brand || '_site_documents', definition);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.owned_gallery_ready(_property_id uuid, _brand text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(
    (SELECT jsonb_array_length(active)>0 FROM owned_photo_galleries WHERE property_id=_property_id AND brand=_brand),
    (SELECT count(*)>0 AND bool_and(
      CASE WHEN _brand='morar' THEN i.processing_status='ready' AND i.watermark_variant IN ('morar','morar-cordial')
           ELSE i.processing_status IN ('ready','legacy') END)
     FROM property_images i WHERE i.property_id=_property_id AND NOT coalesce(i.pending_remote_delete,false)),
    false)
$$;

CREATE FUNCTION public.owned_photo_capture_image() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pid uuid := coalesce(NEW.property_id, OLD.property_id);
BEGIN
  IF TG_OP='INSERT' THEN
    NEW.owned_photo_slot := NULL;
    IF NEW.replacement_target_image_id IS NOT NULL THEN
      SELECT coalesce(i.owned_photo_slot,i.id) INTO NEW.owned_photo_slot
      FROM property_images i WHERE i.id=NEW.replacement_target_image_id AND i.property_id=pid;
    END IF;
  ELSIF TG_OP='UPDATE' THEN
    NEW.owned_photo_slot := OLD.owned_photo_slot;
  END IF;
  IF public.owned_photo_enabled() THEN
    PERFORM public.owned_photo_capture(pid,'cordial');
    PERFORM public.owned_photo_capture(pid,'morar');
  END IF;
  RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER owned_photo_capture_image BEFORE INSERT OR DELETE OR UPDATE OF
  storage_path, original_storage_path, original_checksum, content_hash, position, is_cover,
  pending_remote_delete, processed_storage_path, processed_checksum, processing_status, watermark_variant,
  owned_photo_slot
ON public.property_images FOR EACH ROW EXECUTE FUNCTION public.owned_photo_capture_image();

CREATE FUNCTION public.owned_photo_guard_publication() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_brand text := split_part(TG_TABLE_NAME,'_',1);
DECLARE j jsonb := to_jsonb(NEW);
DECLARE requested boolean;
BEGIN
  requested := CASE WHEN v_brand='cordial' THEN (j->>'own_decision')='publish'
    ELSE NOT (j->>'manual_withdrawn')::boolean AND
      ((j->>'morar_authorized')::boolean OR j->>'admin_release_at' IS NOT NULL) END;
  IF requested AND public.owned_photo_enabled() THEN
    PERFORM public.owned_photo_capture(NEW.property_id,v_brand,true);
  END IF;
  IF NEW.state='published' AND EXISTS (
      SELECT 1 FROM owned_photo_galleries g
      WHERE g.property_id=NEW.property_id AND g.brand=v_brand AND jsonb_array_length(g.active)=0
  ) THEN
    NEW.state := CASE WHEN v_brand='cordial' THEN 'withdrawn' ELSE 'draft' END;
    NEW.published_at := CASE WHEN TG_OP='INSERT' THEN NULL ELSE OLD.published_at END;
  END IF;
  RETURN NEW;
END $$;
-- Runs after Cordial's manual decision trigger.
CREATE TRIGGER zz_owned_photo_guard BEFORE INSERT OR UPDATE ON public.cordial_site_publications
  FOR EACH ROW EXECUTE FUNCTION public.owned_photo_guard_publication();
CREATE TRIGGER zz_owned_photo_guard BEFORE INSERT OR UPDATE ON public.morar_site_publications
  FOR EACH ROW EXECUTE FUNCTION public.owned_photo_guard_publication();

CREATE FUNCTION public.owned_photo_inputs(_property uuid, _brand text)
RETURNS TABLE (image_id uuid, slot uuid, source_version text, source_path text, source_checksum text, "position" integer, retained jsonb)
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT i.id, coalesce(i.owned_photo_slot,i.id), v.version,
    coalesce(i.original_storage_path,i.storage_path), coalesce(i.original_checksum,i.content_hash),
    (row_number() OVER (ORDER BY i.is_cover DESC NULLS LAST,i.position,i.id)-1)::integer, l.item
  FROM owned_photo_galleries g
  JOIN property_images i ON i.property_id=g.property_id AND NOT coalesce(i.pending_remote_delete,false)
  CROSS JOIN LATERAL (SELECT owned_photo_source_version(i) AS version) v
  LEFT JOIN LATERAL (
    SELECT item FROM jsonb_array_elements(g.legacy) item
    WHERE item->>'image_id'=i.id::text AND item->>'source_version'=v.version
  ) l ON true
  WHERE g.property_id=_property AND g.brand=_brand
$$;

CREATE FUNCTION public.owned_photo_reconcile(_property uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p properties;
DECLARE g owned_photo_galleries;
DECLARE desired_manifest jsonb;
DECLARE next_active jsonb;
DECLARE total integer;
DECLARE ready integer;
DECLARE intended boolean;
DECLARE released boolean;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM owned_photo_galleries WHERE property_id=_property) THEN RETURN; END IF;
  -- Same lock as property mutations. Finalization always reads the *current* desired photos.
  SELECT * INTO p FROM properties WHERE id=_property FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  FOR g IN SELECT * FROM owned_photo_galleries WHERE property_id=_property ORDER BY brand LOOP
    IF g.brand='cordial' THEN
      SELECT s.own_decision='publish', s.admin_release_at IS NOT NULL
      INTO intended,released FROM cordial_site_publications s WHERE s.property_id=p.id;
    ELSE
      SELECT NOT s.manual_withdrawn AND (s.morar_authorized OR s.admin_release_at IS NOT NULL), s.admin_release_at IS NOT NULL
      INTO intended,released FROM morar_site_publications s WHERE s.property_id=p.id;
    END IF;
    IF intended IS NOT TRUE OR p.is_draft IS DISTINCT FROM false OR p.exibir_imovel IS DISTINCT FROM true
        OR p.operacao IS NULL OR p.operacao NOT IN ('venda','aluguel')
        OR p.archived_at IS NOT NULL OR p.removal_state IS NOT NULL
        OR (p.source='gestao_cordial' AND p.registration_completed_at IS NULL AND NOT released)
        OR (p.disponibilidade IS NOT NULL AND lower(btrim(p.disponibilidade)) NOT IN ('sim','disponivel','disponível')) THEN
      UPDATE owned_photo_assets a SET requested=false
      FROM owned_photo_analysis k WHERE a.analysis_id=k.id AND k.property_id=p.id AND a.brand=g.brand AND a.requested;
      UPDATE owned_photo_galleries v SET wanted='[]',active='[]'
      WHERE v.property_id=p.id AND v.brand=g.brand AND (v.wanted IS DISTINCT FROM '[]'::jsonb OR v.active IS DISTINCT FROM '[]'::jsonb);
      CONTINUE;
    END IF;

    INSERT INTO owned_photo_analysis(property_id,image_id,source_version,source_path,source_checksum,treatment_version)
    SELECT p.id,i.image_id,i.source_version,i.source_path,i.source_checksum,'faithful-tone-v2'
    FROM owned_photo_inputs(p.id,g.brand) i WHERE i.retained IS NULL
    ON CONFLICT (image_id,source_version,treatment_version) DO NOTHING;

    INSERT INTO owned_photo_assets(analysis_id,brand,render_version)
    SELECT k.id,g.brand,'jpeg-v1-watermark-v2'
    FROM owned_photo_inputs(p.id,g.brand) i JOIN owned_photo_analysis k
      ON k.property_id=p.id AND k.image_id=i.image_id AND k.source_version=i.source_version AND k.treatment_version='faithful-tone-v2'
    WHERE i.retained IS NULL
    ON CONFLICT (analysis_id,brand,render_version) DO UPDATE SET requested=true WHERE NOT owned_photo_assets.requested;

    WITH desired AS (
      SELECT i.*,a.id AS asset_id,a.state,a.variants,
             ('owned-photos/'||g.brand||'/'||a.id) AS prefix, k.plan
      FROM owned_photo_inputs(p.id,g.brand) i
      LEFT JOIN owned_photo_analysis k ON k.property_id=p.id AND k.image_id=i.image_id AND k.source_version=i.source_version AND k.treatment_version='faithful-tone-v2'
      LEFT JOIN owned_photo_assets a ON a.analysis_id=k.id AND a.brand=g.brand AND a.render_version='jpeg-v1-watermark-v2'
    ) SELECT
      coalesce(jsonb_agg(jsonb_build_object('image_id',image_id,'asset_id',asset_id,'position',position,
        'retained',retained IS NOT NULL) ORDER BY position),'[]'),
      count(*)::integer, count(*) FILTER (WHERE retained IS NOT NULL OR state='ready')::integer,
      coalesce(jsonb_agg(
        CASE WHEN retained IS NOT NULL THEN retained || jsonb_build_object('position',position)
        ELSE jsonb_build_object('slot',slot,'id',slot,'image_id',image_id,'source_version',source_version,
          'position',position,'version',md5(asset_id::text),'storage_path',prefix,
          'width',variants->'full'->'width','height',variants->'full'->'height',
          'focal_x',plan->'focalX','focal_y',plan->'focalY') END ORDER BY position), '[]')
      INTO desired_manifest,total,ready,next_active
      FROM desired;

    UPDATE owned_photo_assets a SET requested=false
    FROM owned_photo_analysis k
    WHERE a.analysis_id=k.id AND k.property_id=p.id AND a.brand=g.brand AND a.requested
      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(desired_manifest) x WHERE x->>'asset_id'=a.id::text AND NOT (x->>'retained')::boolean);

    IF ready<>total THEN
      -- Explicit deletion wins immediately. A replacement still occupies the same logical slot.
      SELECT coalesce(jsonb_agg(x.item || jsonb_build_object('position',x.n-1) ORDER BY x.n),'[]')
      INTO next_active FROM (
        SELECT item, row_number() OVER (ORDER BY seq) n
        FROM jsonb_array_elements(g.active) WITH ORDINALITY a(item,seq)
        WHERE EXISTS (SELECT 1 FROM owned_photo_inputs(p.id,g.brand) i WHERE i.slot::text=item->>'slot')
      ) x;
    END IF;

    UPDATE owned_photo_galleries v
    SET wanted=desired_manifest, active=next_active
    WHERE v.property_id=p.id AND v.brand=g.brand
      AND (v.wanted IS DISTINCT FROM desired_manifest OR v.active IS DISTINCT FROM next_active);

    IF g.active IS DISTINCT FROM next_active THEN
      IF total>0 AND ready=total THEN
        IF g.brand='cordial' THEN PERFORM cordial_site_sync_property(p.id);
        ELSE PERFORM morar_site_sync_property(p.id); END IF;
      END IF;
      -- Search maintained by the bot uses the same authorized media projection.
      PERFORM public_bot.refresh_property(p.id);
    END IF;
  END LOOP;
END $$;

CREATE FUNCTION public.owned_photo_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE j jsonb := CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
DECLARE pid uuid;
BEGIN
  pid := (CASE WHEN TG_TABLE_NAME='properties' THEN j->>'id' ELSE j->>'property_id' END)::uuid;
  PERFORM public.owned_photo_reconcile(pid);
  RETURN NULL;
END $$;

-- Evaluate after replacement/reordering has reached its final state, including calls from upload recovery.
CREATE CONSTRAINT TRIGGER owned_photo_images_insert_delete AFTER INSERT OR DELETE ON public.property_images
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.owned_photo_event();
CREATE CONSTRAINT TRIGGER owned_photo_images_update AFTER UPDATE ON public.property_images
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN ((OLD.storage_path,OLD.original_storage_path,OLD.original_checksum,OLD.content_hash,OLD.position,OLD.is_cover,OLD.pending_remote_delete)
    IS DISTINCT FROM (NEW.storage_path,NEW.original_storage_path,NEW.original_checksum,NEW.content_hash,NEW.position,NEW.is_cover,NEW.pending_remote_delete))
  EXECUTE FUNCTION public.owned_photo_event();
CREATE CONSTRAINT TRIGGER owned_photo_property_update AFTER UPDATE ON public.properties
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  WHEN ((OLD.is_draft,OLD.exibir_imovel,OLD.operacao,OLD.disponibilidade,OLD.archived_at,OLD.removal_state,OLD.registration_completed_at)
    IS DISTINCT FROM (NEW.is_draft,NEW.exibir_imovel,NEW.operacao,NEW.disponibilidade,NEW.archived_at,NEW.removal_state,NEW.registration_completed_at))
  EXECUTE FUNCTION public.owned_photo_event();
CREATE CONSTRAINT TRIGGER owned_photo_cordial_intent AFTER INSERT OR UPDATE OR DELETE ON public.cordial_site_publications
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.owned_photo_event();
CREATE CONSTRAINT TRIGGER owned_photo_morar_intent AFTER INSERT OR UPDATE OR DELETE ON public.morar_site_publications
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.owned_photo_event();
--> statement-breakpoint
-- Storage cleanup of a predecessor must wait while either site is still serving it.
CREATE FUNCTION public.owned_photo_unreferenced_paths(_property uuid,_paths text[])
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT ARRAY(SELECT path FROM unnest(_paths) path
    WHERE NOT EXISTS (
      SELECT 1 FROM owned_photo_galleries g CROSS JOIN LATERAL jsonb_array_elements(g.active) a
      WHERE g.property_id=_property AND a->>'storage_path'=path
    ))
$$;

CREATE FUNCTION public.owned_photo_progress(_property uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(x), '[]') FROM (
    SELECT g.brand, jsonb_array_length(g.wanted) AS total, count(*) FILTER
      (WHERE (w->>'retained')::boolean OR a.state='ready')::integer AS ready,
      count(*) FILTER (WHERE (w->>'retained')::boolean)::integer AS retained,
      count(*) FILTER (WHERE NOT (w->>'retained')::boolean AND
        a.state IN ('queued','retry','running') AND k.state NOT IN ('failed','uncertain'))::integer AS working,
      coalesce(jsonb_agg(jsonb_build_object('imageId',w->>'image_id','position',(w->>'position')::integer,
        'message',coalesce(a.error,k.error),'uncertain',k.state='uncertain',
        'canRetry',k.state<>'uncertain' OR k.provider_id IS NOT NULL) ORDER BY (w->>'position')::integer)
        FILTER (WHERE a.state='failed' OR k.state IN ('failed','uncertain')), '[]') AS failed
    FROM owned_photo_galleries g CROSS JOIN LATERAL jsonb_array_elements(g.wanted) w
    LEFT JOIN owned_photo_assets a ON a.id=(w->>'asset_id')::uuid
    LEFT JOIN owned_photo_analysis k ON k.id=a.analysis_id
    WHERE g.property_id=_property
    GROUP BY g.brand,g.wanted ORDER BY g.brand
  ) x
$$;

CREATE FUNCTION public.owned_photo_retry(_property uuid,_brand text,_image uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE asset uuid;
DECLARE analysis uuid;
BEGIN
  PERFORM 1 FROM properties WHERE id=_property FOR UPDATE;
  SELECT a.id,a.analysis_id INTO asset,analysis
  FROM owned_photo_assets a JOIN owned_photo_analysis k ON k.id=a.analysis_id
  WHERE k.property_id=_property AND k.image_id=_image AND a.brand=_brand AND a.requested;
  IF NOT FOUND THEN RETURN false; END IF;

  UPDATE owned_photo_analysis SET state='queued',attempts=0,next_at=now(),error=NULL
  WHERE id=analysis AND (state='failed' OR (state='uncertain' AND provider_id IS NOT NULL));
  IF FOUND THEN RETURN true; END IF;
  UPDATE owned_photo_assets SET state='queued',attempts=0,next_at=now(),error=NULL
  WHERE id=asset AND state='failed';
  RETURN FOUND;
END $$;

CREATE FUNCTION public.owned_photo_claim(_lease uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a owned_photo_assets;
DECLARE k owned_photo_analysis;
DECLARE clock_now timestamptz := now();
BEGIN
  IF NOT owned_photo_enabled() THEN RETURN NULL; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('owned_photo_claim',0));

  UPDATE owned_photo_analysis SET state=CASE
    WHEN submitted_at IS NOT NULL AND (provider_id IS NULL OR attempts>=5) THEN 'uncertain'
    WHEN attempts>=5 THEN 'failed' ELSE 'retry' END,
    error='A análise foi interrompida.',lease=NULL,lease_until=NULL
  WHERE state='running' AND lease_until<=clock_now;
  UPDATE owned_photo_assets SET state=CASE WHEN attempts>=5 THEN 'failed' ELSE 'retry' END,
    error='A gravação foi interrompida.',lease=NULL,lease_until=NULL
  WHERE state='running' AND lease_until<=clock_now;

  IF NOT EXISTS (SELECT 1 FROM owned_photo_assets WHERE state='running') THEN
    SELECT j.* INTO a FROM owned_photo_assets j JOIN owned_photo_analysis t ON t.id=j.analysis_id
    WHERE j.requested AND j.state IN ('queued','retry') AND j.next_at<=clock_now AND t.state='ready'
    ORDER BY j.next_at,j.id LIMIT 1 FOR UPDATE OF j SKIP LOCKED;
    IF FOUND THEN
      UPDATE owned_photo_assets SET state='running',attempts=attempts+1,lease=_lease,lease_until=clock_now+interval '3 minutes'
      WHERE id=a.id RETURNING * INTO a;
      SELECT * INTO k FROM owned_photo_analysis WHERE id=a.analysis_id;
      RETURN jsonb_build_object('kind','render','id',a.id,'brand',a.brand,'analysis',to_jsonb(k),'attempts',a.attempts);
    END IF;
  END IF;

  IF (SELECT count(*) FROM owned_photo_analysis WHERE state='running')>=2 THEN RETURN NULL; END IF;
  SELECT j.* INTO k FROM owned_photo_analysis j
  WHERE j.state IN ('queued','retry') AND j.next_at<=clock_now
    AND EXISTS (SELECT 1 FROM owned_photo_assets a0 WHERE a0.analysis_id=j.id AND a0.requested)
    AND (j.provider_id IS NOT NULL OR (SELECT supplier_pause_until<=clock_now
      AND (supplier_window<=clock_now-interval '1 minute' OR supplier_starts<12) FROM owned_photo_worker_state WHERE id))
  ORDER BY j.next_at,j.id LIMIT 1 FOR UPDATE OF j SKIP LOCKED;
  IF NOT FOUND THEN RETURN NULL; END IF;
  UPDATE owned_photo_analysis SET state='running',attempts=attempts+1,lease=_lease,lease_until=clock_now+interval '3 minutes'
  WHERE id=k.id RETURNING * INTO k;
  RETURN jsonb_build_object('kind','analysis','analysis',to_jsonb(k));
END $$;

CREATE FUNCTION public.owned_photo_begin_analysis(_id uuid, _lease uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE limits owned_photo_worker_state;
BEGIN
  SELECT * INTO limits FROM owned_photo_worker_state WHERE id FOR UPDATE;
  IF limits.supplier_pause_until>now()
    OR (limits.supplier_window>now()-interval '1 minute' AND limits.supplier_starts>=12) THEN RETURN false; END IF;
  UPDATE owned_photo_analysis k SET submitted_at=now(),provider_calls=provider_calls+1
  WHERE k.id=_id AND k.lease=_lease AND k.state='running' AND k.submitted_at IS NULL AND k.lease_until>now()
    AND EXISTS (SELECT 1 FROM owned_photo_assets a WHERE a.analysis_id=k.id AND a.requested);
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE owned_photo_worker_state SET
    supplier_window=CASE WHEN supplier_window<=now()-interval '1 minute' THEN now() ELSE supplier_window END,
    supplier_starts=CASE WHEN supplier_window<=now()-interval '1 minute' THEN 1 ELSE supplier_starts+1 END
    WHERE id;
  RETURN true;
END $$;

CREATE FUNCTION public.owned_photo_finish_analysis(
  _id uuid,_lease uuid,_state text,_error text DEFAULT NULL,_plan jsonb DEFAULT NULL,
  _delay integer DEFAULT 0,_supplier_rejected boolean DEFAULT false
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _state NOT IN ('ready','retry','failed','uncertain','queued') OR
     (_state='ready' AND jsonb_typeof(_plan) IS DISTINCT FROM 'object') THEN RAISE EXCEPTION 'invalid analysis result'; END IF;
  -- Keep lock order between the rate reservation and the result of a rejection.
  IF _supplier_rejected THEN
    UPDATE owned_photo_worker_state SET supplier_pause_until=greatest(supplier_pause_until,now()+make_interval(secs=>_delay)) WHERE id;
  END IF;
  UPDATE owned_photo_analysis SET state=_state,error=_error,plan=_plan,lease=NULL,lease_until=NULL,
    next_at=now()+make_interval(secs=>_delay),
    attempts=CASE WHEN _state='queued' THEN greatest(attempts-1,0) ELSE attempts END,
    submitted_at=CASE WHEN _supplier_rejected OR _state='failed' THEN NULL ELSE submitted_at END,
    provider_id=CASE WHEN _supplier_rejected OR _state='failed' THEN NULL ELSE provider_id END,
    finished_at=CASE WHEN _state='ready' THEN now() ELSE NULL END
  WHERE id=_id AND lease=_lease AND state='running' AND lease_until>now();
  RETURN FOUND;
END $$;

CREATE FUNCTION public.owned_photo_finish_asset(
  _id uuid,_lease uuid,_state text,_variants jsonb DEFAULT NULL,_error text DEFAULT NULL,_delay integer DEFAULT 0
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pid uuid;
BEGIN
  IF _state NOT IN ('ready','retry','failed') OR
    (_state='ready' AND (_variants IS NULL OR NOT (_variants ?& ARRAY['thumb','card','full']))) THEN
    RAISE EXCEPTION 'invalid photo result';
  END IF;
  SELECT k.property_id INTO pid FROM owned_photo_assets a JOIN owned_photo_analysis k ON k.id=a.analysis_id WHERE a.id=_id;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM properties WHERE id=pid FOR UPDATE;
  UPDATE owned_photo_assets SET state=_state,variants=_variants,error=_error,lease=NULL,lease_until=NULL,
    next_at=now()+make_interval(secs=>_delay)
  WHERE id=_id AND lease=_lease AND state='running' AND lease_until>now();
  IF NOT FOUND THEN RETURN false; END IF;
  IF _state='ready' THEN PERFORM owned_photo_reconcile(pid); END IF;
  RETURN true;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.owned_photo_dispatch()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT owned_photo_enabled() OR NOT EXISTS (
    SELECT 1 FROM owned_photo_assets WHERE requested AND state IN ('queued','retry','running')
  ) THEN RETURN; END IF;
  UPDATE owned_photo_worker_state SET dispatch_at=now()
  WHERE id AND (dispatch_at IS NULL OR dispatch_at<=now()-interval '8 seconds');
  IF NOT FOUND THEN RETURN; END IF;
  -- Separate requests reserve distinct jobs under the database concurrency limits.
  PERFORM property_worker_dispatch('site-media-worker','{"publicationPhotos": true}'::jsonb)
  FROM generate_series(1,3);
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'owned photo dispatch: %', SQLSTATE;
END $$;

CREATE FUNCTION public.owned_photo_wake() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM owned_photo_dispatch();
  RETURN NULL;
END $$;
CREATE TRIGGER owned_photo_asset_insert AFTER INSERT ON public.owned_photo_assets
FOR EACH STATEMENT EXECUTE FUNCTION public.owned_photo_wake();
SELECT cron.schedule('owned-publication-photos','10 seconds','SELECT public.owned_photo_dispatch()');

-- The legacy resize/prewarm cron must never re-encode an already-published treated file.
DO $$
DECLARE definition text := regexp_replace(pg_get_viewdef('public.public_site_derivative_candidates'::regclass, true), ';\s*$', '');
BEGIN
  EXECUTE 'CREATE OR REPLACE VIEW public.public_site_derivative_candidates WITH(security_invoker=true) AS
    SELECT c.* FROM ('||definition||') c
    WHERE NOT EXISTS (
      SELECT 1 FROM public.cordial_site_authorized_media m
      WHERE c.brand=''cordial'' AND m.id=c.id AND m.version=c.version AND m.storage_path LIKE ''owned-photos/%''
      UNION ALL
      SELECT 1 FROM public.morar_site_authorized_media m
      WHERE c.brand=''morar'' AND m.id=c.id AND m.version=c.version AND m.storage_path LIKE ''owned-photos/%''
    )';
END $$;

-- New weekly entries reference the gallery version directly. Previously prepared
-- weekly edits keep their recorded files and stay subject to the existing authorization.
DO $$
DECLARE t text;
DECLARE c text;
BEGIN
  FOREACH t IN ARRAY ARRAY['cordial_site_featured_photos','morar_site_featured_photos'] LOOP
    SELECT conname INTO STRICT c FROM pg_constraint
    WHERE conrelid=format('public.%I',t)::regclass AND contype='c'
      AND pg_get_constraintdef(oid) LIKE '%checksum IS NOT NULL%';
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN publication_reused boolean NOT NULL DEFAULT false', t);
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', t, c);
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (
      state <> ''ready'' OR (prepared_at IS NOT NULL AND (
        (publication_reused AND checksum IS NULL AND storage_prefix IS NULL)
        OR (NOT publication_reused AND checksum IS NOT NULL AND storage_prefix IS NOT NULL AND parameters IS NOT NULL
            AND width IS NOT NULL AND height IS NOT NULL AND variants ?& ARRAY[''thumb'',''card'',''full''])
      )))', t, c);
  END LOOP;
END $$;

CREATE FUNCTION public.owned_photo_read_gallery(_brand text,_public_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id, 'version', m.version, 'width', m.width, 'height', m.height, 'position', m.position,
    'focalX', m.focal_x, 'focalY', m.focal_y
  ) ORDER BY m.position,m.id),'[]')
  FROM (
    SELECT id,version,width,height,position,focal_x,focal_y FROM cordial_site_authorized_media
    WHERE _brand='cordial' AND public_id=_public_id
    UNION ALL
    SELECT id,version,width,height,position,focal_x,focal_y FROM morar_site_authorized_media
    WHERE _brand='morar' AND public_id=_public_id
  ) m
$$;

DO $$
DECLARE function_signature text;
BEGIN
  FOR function_signature IN
    SELECT oid::regprocedure::text FROM pg_proc
    WHERE pronamespace='public'::regnamespace AND proname LIKE 'owned_photo_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', function_signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', function_signature);
  END LOOP;
END $$;

--> statement-breakpoint
-- The publication trigger can hold a previously unpublished listing during image preparation.
CREATE OR REPLACE FUNCTION public.morar_site_request_publication(_property_id uuid, _requested_by uuid, _publish boolean, _expected_revision integer DEFAULT NULL::integer, _review_media boolean DEFAULT true, _areas_m2 boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p properties; result uuid; active boolean; code text; pending boolean;
BEGIN
 IF NOT public.morar_site_can_publish(_requested_by) THEN RAISE EXCEPTION 'Forbidden Morar scope'; END IF;
 SELECT * INTO p FROM properties WHERE id=_property_id FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'notFound',true); END IF;
 IF _expected_revision IS NOT NULL AND p.revision<>_expected_revision THEN
  RETURN jsonb_build_object('ok',false,'conflict',true,'revision',p.revision);
 END IF;
 IF _publish AND (p.exibir_imovel IS NOT TRUE OR p.archived_at IS NOT NULL OR p.removal_state IS NOT NULL OR p.operacao IS NULL OR p.operacao NOT IN ('venda','aluguel') OR (p.disponibilidade IS NOT NULL AND lower(btrim(p.disponibilidade)) NOT IN ('sim','disponivel','disponível')) OR (p.is_draft IS DISTINCT FROM false AND p.source IS DISTINCT FROM 'gestao_cordial')) THEN
  RAISE EXCEPTION 'Site Morar: imóvel arquivado, oculto, indisponível ou sem finalidade válida.';
 END IF;
 PERFORM set_config('morar_site.actor',_requested_by::text,true);
 pending:=(p.autorizacao IS NOT TRUE OR p.disponibilidade IS NULL) AND p.source IS DISTINCT FROM 'gestao_cordial';
 active:=_publish AND NOT pending AND p.is_draft IS FALSE AND (p.source IS DISTINCT FROM 'gestao_cordial' OR p.registration_completed_at IS NOT NULL);
 code:=NULLIF(btrim(p.codigo_morar),'');
 IF code IS NULL OR code ~* '^GC-' THEN code:='M-'||lpad(nextval('morar_site_reference_seq')::text,6,'0'); END IF;
 INSERT INTO morar_site_publications(property_id,public_reference,state,morar_authorized,availability_confirmed,reviewed_content_hash,area_units_confirmed,published_at,reviewed_by,manual_withdrawn,decision_source,decision_revision)
 VALUES(p.id,code,CASE WHEN NOT _publish THEN 'withdrawn' WHEN active THEN 'published' ELSE 'draft' END,p.autorizacao IS TRUE OR NOT pending,p.disponibilidade IS NOT NULL OR NOT pending,morar_site_content_hash(p),_areas_m2,CASE WHEN active THEN now() END,_requested_by,NOT _publish,'registration',p.revision)
 ON CONFLICT(property_id) DO UPDATE SET state=excluded.state,morar_authorized=excluded.morar_authorized,availability_confirmed=excluded.availability_confirmed,reviewed_content_hash=excluded.reviewed_content_hash,area_units_confirmed=excluded.area_units_confirmed,published_at=coalesce(morar_site_publications.published_at,excluded.published_at),reviewed_by=excluded.reviewed_by,manual_withdrawn=excluded.manual_withdrawn,decision_source=excluded.decision_source,decision_revision=excluded.decision_revision,updated_at=now()
 RETURNING public_id, state='published' INTO result, active;
 IF _review_media AND _publish THEN
  INSERT INTO morar_site_media(image_id,approved_signature,approved_by)
  SELECT i.id,morar_site_image_signature(i),_requested_by FROM property_images i WHERE i.property_id=p.id AND coalesce((to_jsonb(i)->>'pending_remote_delete')::boolean,false) IS FALSE AND (i.processing_status='legacy' OR (i.processing_status='ready' AND i.processed_storage_path IS NOT NULL AND i.watermark_variant IN ('morar','morar-cordial')))
  ON CONFLICT(image_id) DO UPDATE SET approved_signature=excluded.approved_signature,approved_by=excluded.approved_by,approved_at=now();
 END IF;
 RETURN jsonb_build_object('ok',true,'publicId',result,'state',CASE WHEN NOT _publish THEN 'withdrawn' WHEN active THEN 'published' ELSE 'draft' END,'active',active,'pendingReview',_publish AND NOT active,'blockReason',CASE WHEN _publish AND NOT active AND NOT pending AND p.registration_completed_at IS NOT NULL THEN 'Aguardando tratamento das fotos' END,'reason',CASE WHEN _publish AND pending AND p.autorizacao IS NOT TRUE THEN 'authorization_review' WHEN _publish AND pending AND p.disponibilidade IS NULL THEN 'availability_review' WHEN _publish AND NOT active THEN 'registration_pending' END);
END $function$;
