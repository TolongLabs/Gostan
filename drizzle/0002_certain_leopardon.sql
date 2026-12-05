ALTER TABLE "controller_sessions" ADD COLUMN "host_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "controller_sessions" ADD COLUMN "held" boolean DEFAULT false NOT NULL;