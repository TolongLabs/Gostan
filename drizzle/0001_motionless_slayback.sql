CREATE TABLE "controller_sessions" (
	"code" text PRIMARY KEY NOT NULL,
	"host_hash" text NOT NULL,
	"phone_hash" text,
	"challenge" text,
	"approved" boolean DEFAULT false NOT NULL,
	"armed" boolean DEFAULT false NOT NULL,
	"seq" integer DEFAULT 0 NOT NULL,
	"drive" integer DEFAULT 0 NOT NULL,
	"steer" real DEFAULT 0 NOT NULL,
	"updated" timestamp with time zone DEFAULT now() NOT NULL,
	"expires" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "controller_expiry_idx" ON "controller_sessions" USING btree ("expires");