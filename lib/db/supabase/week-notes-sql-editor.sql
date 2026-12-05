-- EDGE: weekly reviews (migration 0006_week_notes), to run once in the Supabase SQL Editor.
-- Everything runs in one transaction: if any check fails, nothing is changed.
BEGIN;

-- 1. Safety checks: stop unless the database is exactly at migration 0005 and the table does not exist yet.
DO $check$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM drizzle.__drizzle_migrations;
  IF n <> 6 THEN
    RAISE EXCEPTION 'STOP: % migrations recorded, 6 expected. Nothing was changed.', n;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM drizzle.__drizzle_migrations
    WHERE hash = '2f077e9c5f8915b2b506c43368f11a5e9541461dadca45c31d140df51997374d'
      AND created_at = 1795831144091
  ) THEN
    RAISE EXCEPTION 'STOP: the last recorded migration is not 0005. Nothing was changed.';
  END IF;
  IF to_regclass('public.edge_week_notes') IS NOT NULL THEN
    RAISE EXCEPTION 'STOP: table edge_week_notes already exists. Nothing was changed.';
  END IF;
END
$check$;

-- 2. The reviewed migration, unchanged (drizzle/0006_week_notes.sql).
CREATE TABLE "edge_week_notes" (
	"owner_id" text NOT NULL,
	"week_start" date NOT NULL,
	"learned" text DEFAULT '' NOT NULL,
	"did_well" text DEFAULT '' NOT NULL,
	"rating" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "edge_week_notes_owner_id_week_start_pk" PRIMARY KEY("owner_id","week_start"),
	CONSTRAINT "edge_week_notes_rating_range" CHECK ("edge_week_notes"."rating" IS NULL OR ("edge_week_notes"."rating" BETWEEN 1 AND 10))
);

ALTER TABLE public.edge_week_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.edge_week_notes FROM PUBLIC;
DO $$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated']
  LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.edge_week_notes FROM %I', api_role);
    END IF;
  END LOOP;
END $$;

-- 3. Record it in Drizzle's journal, exactly as the migrator would (same hash and timestamp).
INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
VALUES ('e1f663213181abbb15a72bd13afd21401b8921298e6f81f329e08ae3926960ea', 1796480907233);

COMMIT;
