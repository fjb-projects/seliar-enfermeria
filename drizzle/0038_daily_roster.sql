CREATE TABLE "calendar_holiday" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calendar_holiday_date_unique" UNIQUE("date"),
	CONSTRAINT "calendar_holiday_date_valid" CHECK ("calendar_holiday"."date" ~ '^\d{4}-\d{2}-\d{2}$'),
	CONSTRAINT "calendar_holiday_name_valid" CHECK (char_length(btrim("calendar_holiday"."name")) between 1 and 120),
	CONSTRAINT "calendar_holiday_kind_allowed" CHECK ("calendar_holiday"."kind" in ('holiday', 'non_working'))
);
--> statement-breakpoint
CREATE TABLE "daily_roster" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" text NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"planned_by_user_id" text NOT NULL,
	"planned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_by_user_id" text,
	"confirmed_at" timestamp with time zone,
	CONSTRAINT "daily_roster_date_unique" UNIQUE("date"),
	CONSTRAINT "daily_roster_date_valid" CHECK ("daily_roster"."date" ~ '^\d{4}-\d{2}-\d{2}$'),
	CONSTRAINT "daily_roster_version_positive" CHECK ("daily_roster"."version" > 0),
	CONSTRAINT "daily_roster_confirmation_shape" CHECK (("daily_roster"."status" = 'planned' and "daily_roster"."confirmed_by_user_id" is null and "daily_roster"."confirmed_at" is null) or ("daily_roster"."status" = 'confirmed' and "daily_roster"."confirmed_by_user_id" is not null and "daily_roster"."confirmed_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "daily_roster_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"action" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"operation_id" uuid NOT NULL,
	"reason" text,
	"before_state" jsonb,
	"after_state" jsonb,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "daily_roster_audit_entity_allowed" CHECK ("daily_roster_audit"."entity" in ('roster', 'activity', 'destination', 'holiday')),
	CONSTRAINT "daily_roster_audit_action_allowed" CHECK ("daily_roster_audit"."action" in ('planned', 'confirmed', 'corrected', 'created', 'updated', 'voided', 'removed')),
	CONSTRAINT "daily_roster_audit_correction_reason" CHECK ("daily_roster_audit"."action" not in ('corrected', 'voided') or ("daily_roster_audit"."reason" is not null and char_length(btrim("daily_roster_audit"."reason")) between 1 and 500))
);
--> statement-breakpoint
CREATE TABLE "daily_roster_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"roster_id" uuid NOT NULL,
	"stage" text NOT NULL,
	"position" integer NOT NULL,
	"staff_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"unit" text,
	"start_minute" integer,
	"end_minute" integer,
	"note" text,
	CONSTRAINT "daily_roster_entry_position_unique" UNIQUE("roster_id","stage","position"),
	CONSTRAINT "daily_roster_entry_stage_allowed" CHECK ("daily_roster_entry"."stage" in ('planned', 'worked')),
	CONSTRAINT "daily_roster_entry_shape" CHECK (("daily_roster_entry"."kind" in ('guard', 'floating') and "daily_roster_entry"."unit" is not null and "daily_roster_entry"."start_minute" is not null and "daily_roster_entry"."end_minute" is not null and "daily_roster_entry"."start_minute" between 0 and 1439 and "daily_roster_entry"."end_minute" > "daily_roster_entry"."start_minute" and "daily_roster_entry"."end_minute" <= 2880) or ("daily_roster_entry"."kind" in ('leave', 'compensatory') and "daily_roster_entry"."start_minute" is null and "daily_roster_entry"."end_minute" is null)),
	CONSTRAINT "daily_roster_entry_text_length" CHECK (("daily_roster_entry"."unit" is null or char_length(btrim("daily_roster_entry"."unit")) between 1 and 40) and ("daily_roster_entry"."note" is null or char_length(btrim("daily_roster_entry"."note")) between 1 and 300))
);
--> statement-breakpoint
CREATE TABLE "staff_extra_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_id" uuid NOT NULL,
	"date" text NOT NULL,
	"kind" text NOT NULL,
	"destination_id" uuid,
	"description" text,
	"start_minute" integer,
	"end_minute" integer,
	"status" text DEFAULT 'active' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_extra_activity_date_valid" CHECK ("staff_extra_activity"."date" ~ '^\d{4}-\d{2}-\d{2}$'),
	CONSTRAINT "staff_extra_activity_status_allowed" CHECK ("staff_extra_activity"."status" in ('active', 'void')),
	CONSTRAINT "staff_extra_activity_shape" CHECK (("staff_extra_activity"."kind" = 'trip' and ("staff_extra_activity"."destination_id" is not null or "staff_extra_activity"."description" is not null)) or ("staff_extra_activity"."kind" = 'event' and "staff_extra_activity"."destination_id" is null and "staff_extra_activity"."description" is not null)),
	CONSTRAINT "staff_extra_activity_description_length" CHECK ("staff_extra_activity"."description" is null or char_length(btrim("staff_extra_activity"."description")) between 1 and 120),
	CONSTRAINT "staff_extra_activity_times_valid" CHECK (("staff_extra_activity"."start_minute" is null and "staff_extra_activity"."end_minute" is null) or ("staff_extra_activity"."start_minute" is not null and "staff_extra_activity"."start_minute" between 0 and 1439 and ("staff_extra_activity"."end_minute" is null or ("staff_extra_activity"."end_minute" > "staff_extra_activity"."start_minute" and "staff_extra_activity"."end_minute" <= 4320)))),
	CONSTRAINT "staff_extra_activity_version_positive" CHECK ("staff_extra_activity"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "trip_destination" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"distance_km" integer NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trip_destination_name_unique" UNIQUE("normalized_name"),
	CONSTRAINT "trip_destination_name_valid" CHECK (char_length(btrim("trip_destination"."name")) between 1 and 80),
	CONSTRAINT "trip_destination_distance_valid" CHECK ("trip_destination"."distance_km" between 1 and 5000),
	CONSTRAINT "trip_destination_version_positive" CHECK ("trip_destination"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "daily_roster" ADD CONSTRAINT "daily_roster_planned_by_user_id_user_id_fk" FOREIGN KEY ("planned_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_roster" ADD CONSTRAINT "daily_roster_confirmed_by_user_id_user_id_fk" FOREIGN KEY ("confirmed_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_roster_audit" ADD CONSTRAINT "daily_roster_audit_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_roster_entry" ADD CONSTRAINT "daily_roster_entry_roster_id_daily_roster_id_fk" FOREIGN KEY ("roster_id") REFERENCES "public"."daily_roster"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_roster_entry" ADD CONSTRAINT "daily_roster_entry_staff_id_compensatory_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."compensatory_staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_extra_activity" ADD CONSTRAINT "staff_extra_activity_staff_id_compensatory_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."compensatory_staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_extra_activity" ADD CONSTRAINT "staff_extra_activity_destination_id_trip_destination_id_fk" FOREIGN KEY ("destination_id") REFERENCES "public"."trip_destination"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_extra_activity" ADD CONSTRAINT "staff_extra_activity_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "daily_roster_audit_entity_idx" ON "daily_roster_audit" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE INDEX "daily_roster_entry_staff_idx" ON "daily_roster_entry" USING btree ("staff_id");--> statement-breakpoint
CREATE INDEX "staff_extra_activity_date_idx" ON "staff_extra_activity" USING btree ("date");--> statement-breakpoint
CREATE INDEX "staff_extra_activity_staff_idx" ON "staff_extra_activity" USING btree ("staff_id");--> statement-breakpoint
CREATE TRIGGER "daily_roster_audit_append_only" BEFORE UPDATE OR DELETE ON "daily_roster_audit" FOR EACH ROW EXECUTE FUNCTION "reject_compensatory_history_mutation"();
