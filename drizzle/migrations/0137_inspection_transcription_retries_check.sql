DO $$
BEGIN
  PERFORM 'public.inspection_note_transcription_claim(uuid,integer,text)'::regprocedure;
  PERFORM 'public.inspection_note_transcription_renew(uuid,uuid)'::regprocedure;
  IF to_regprocedure('public.inspection_note_transcription_claim(uuid,integer)') IS NOT NULL THEN
    RAISE EXCEPTION '0136 check: old claim signature still present';
  END IF;
  IF has_function_privilege('anon','public.inspection_note_transcription_claim(uuid,integer,text)','EXECUTE') THEN
    RAISE EXCEPTION '0136 check: anon can execute claim';
  END IF;
  IF NOT has_function_privilege('authenticated','public.inspection_note_transcription_claim(uuid,integer,text)','EXECUTE') THEN
    RAISE EXCEPTION '0136 check: authenticated cannot execute claim';
  END IF;
END $$;