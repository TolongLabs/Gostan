CREATE TABLE "controller_questions" (
	"code" text NOT NULL,
	"seq" integer NOT NULL,
	"text" text NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "controller_questions_code_seq_pk" PRIMARY KEY("code","seq")
);
--> statement-breakpoint
ALTER TABLE "controller_questions" ADD CONSTRAINT "controller_questions_code_controller_sessions_code_fk" FOREIGN KEY ("code") REFERENCES "public"."controller_sessions"("code") ON DELETE cascade ON UPDATE no action;