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

--> statement-breakpoint
ALTER TABLE public.edge_week_notes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON TABLE public.edge_week_notes FROM PUBLIC;
--> statement-breakpoint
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
