CREATE TABLE "hr_motive" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"article" text,
	"clause" text,
	"match_key" text NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_motive_match_unique" UNIQUE("match_key"),
	CONSTRAINT "hr_motive_name_valid" CHECK (char_length(btrim("hr_motive"."name")) between 1 and 120),
	CONSTRAINT "hr_motive_reference_valid" CHECK (("hr_motive"."article" is null or char_length(btrim("hr_motive"."article")) between 1 and 10) and ("hr_motive"."clause" is null or ("hr_motive"."article" is not null and char_length(btrim("hr_motive"."clause")) between 1 and 5)))
);
--> statement-breakpoint
CREATE TABLE "hr_novelty" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_operation_id" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"staff_id" uuid NOT NULL,
	"motive_key" text NOT NULL,
	"motive_name" text NOT NULL,
	"article" text,
	"clause" text,
	"start_date" text NOT NULL,
	"end_date" text,
	"note" text,
	"report_id" uuid,
	"created_by_user_id" text NOT NULL,
	"created_by_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by_name" text,
	"void_reason" text,
	CONSTRAINT "hr_novelty_operation_unique" UNIQUE("client_operation_id"),
	CONSTRAINT "hr_novelty_version_positive" CHECK ("hr_novelty"."version" > 0),
	CONSTRAINT "hr_novelty_dates_valid" CHECK ("hr_novelty"."start_date" ~ '^\d{4}-\d{2}-\d{2}$' and ("hr_novelty"."end_date" is null or ("hr_novelty"."end_date" ~ '^\d{4}-\d{2}-\d{2}$' and "hr_novelty"."end_date" > "hr_novelty"."start_date"))),
	CONSTRAINT "hr_novelty_note_valid" CHECK ("hr_novelty"."note" is null or char_length(btrim("hr_novelty"."note")) between 1 and 300),
	CONSTRAINT "hr_novelty_void_shape" CHECK (("hr_novelty"."voided_at" is null and "hr_novelty"."voided_by_name" is null and "hr_novelty"."void_reason" is null) or ("hr_novelty"."voided_at" is not null and "hr_novelty"."voided_by_name" is not null and "hr_novelty"."void_reason" is not null and char_length(btrim("hr_novelty"."void_reason")) between 1 and 300))
);
--> statement-breakpoint
CREATE TABLE "hr_novelty_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"novelty_id" uuid NOT NULL,
	"action" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"before_state" jsonb,
	"after_state" jsonb,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_novelty_audit_action_allowed" CHECK ("hr_novelty_audit"."action" in ('created', 'updated', 'voided'))
);
--> statement-breakpoint
CREATE TABLE "hr_report" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_report_date_unique" UNIQUE("date"),
	CONSTRAINT "hr_report_date_valid" CHECK ("hr_report"."date" ~ '^\d{4}-\d{2}-\d{2}$'),
	CONSTRAINT "hr_report_status_allowed" CHECK ("hr_report"."status" in ('pending', 'sent')),
	CONSTRAINT "hr_report_snapshot_object" CHECK (jsonb_typeof("hr_report"."snapshot") = 'object')
);
--> statement-breakpoint
CREATE TABLE "hr_report_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"action" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"actor_name" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hr_report_event_action_allowed" CHECK ("hr_report_event"."action" in ('downloaded', 'sent', 'reopened'))
);
--> statement-breakpoint
ALTER TABLE "hr_motive" ADD CONSTRAINT "hr_motive_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_novelty" ADD CONSTRAINT "hr_novelty_staff_id_compensatory_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."compensatory_staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_novelty" ADD CONSTRAINT "hr_novelty_report_id_hr_report_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."hr_report"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_novelty" ADD CONSTRAINT "hr_novelty_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_novelty_audit" ADD CONSTRAINT "hr_novelty_audit_novelty_id_hr_novelty_id_fk" FOREIGN KEY ("novelty_id") REFERENCES "public"."hr_novelty"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_novelty_audit" ADD CONSTRAINT "hr_novelty_audit_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_report_event" ADD CONSTRAINT "hr_report_event_report_id_hr_report_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."hr_report"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hr_report_event" ADD CONSTRAINT "hr_report_event_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "hr_novelty_same_absence_unique" ON "hr_novelty" USING btree ("staff_id","motive_key","start_date") WHERE "hr_novelty"."voided_at" is null;--> statement-breakpoint
CREATE INDEX "hr_novelty_start_idx" ON "hr_novelty" USING btree ("start_date");--> statement-breakpoint
CREATE INDEX "hr_novelty_report_idx" ON "hr_novelty" USING btree ("report_id");--> statement-breakpoint
CREATE INDEX "hr_novelty_audit_novelty_idx" ON "hr_novelty_audit" USING btree ("novelty_id");--> statement-breakpoint
CREATE INDEX "hr_report_event_report_idx" ON "hr_report_event" USING btree ("report_id","occurred_at");