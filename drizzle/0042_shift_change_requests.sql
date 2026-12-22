CREATE TABLE "shift_change_notification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"decision_version" integer NOT NULL,
	"decision" text NOT NULL,
	"recipient_kind" text NOT NULL,
	"recipient" text,
	"status" text NOT NULL,
	"reason" text NOT NULL,
	"subject" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_by_user_id" text,
	"reviewed_at" timestamp with time zone,
	"idempotency_key" text,
	"provider_id" text,
	"last_attempt_at" timestamp with time zone,
	CONSTRAINT "shift_change_notification_request_decision_recipient_unique" UNIQUE("request_id","decision_version","recipient_kind"),
	CONSTRAINT "shift_change_notification_version_positive" CHECK ("shift_change_notification"."decision_version" > 1),
	CONSTRAINT "shift_change_notification_decision_allowed" CHECK ("shift_change_notification"."decision" in ('approved','rejected')),
	CONSTRAINT "shift_change_notification_recipient_kind_allowed" CHECK ("shift_change_notification"."recipient_kind" in ('requester','counterpart','admin')),
	CONSTRAINT "shift_change_notification_status_allowed" CHECK ("shift_change_notification"."status" in ('pending_review','pending_recipient','pending_configuration','sending','uncertain','failed','accepted','delivered')),
	CONSTRAINT "shift_change_notification_recipient_state_consistent" CHECK (("shift_change_notification"."recipient" is null and "shift_change_notification"."status" = 'pending_recipient') or ("shift_change_notification"."recipient" is not null and "shift_change_notification"."status" <> 'pending_recipient')),
	CONSTRAINT "shift_change_notification_reason_valid" CHECK (char_length(btrim("shift_change_notification"."reason")) between 1 and 1000)
);
--> statement-breakpoint
CREATE TABLE "shift_change_notification_attempt" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notification_id" uuid NOT NULL,
	"actor_user_id" text NOT NULL,
	"client_operation_id" uuid NOT NULL,
	"payload_hash" text NOT NULL,
	"recipient" text NOT NULL,
	"status" text NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"provider_id" text,
	CONSTRAINT "shift_change_notification_attempt_actor_operation_unique" UNIQUE("actor_user_id","client_operation_id"),
	CONSTRAINT "shift_change_notification_attempt_hash_valid" CHECK ("shift_change_notification_attempt"."payload_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "shift_change_notification_attempt_status_allowed" CHECK ("shift_change_notification_attempt"."status" in ('sending','pending_configuration','failed','uncertain','accepted','delivered'))
);
--> statement-breakpoint
CREATE TABLE "shift_change_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_operation_id" uuid NOT NULL,
	"client_payload_hash" text NOT NULL,
	"requester_staff_id" uuid NOT NULL,
	"requester_name" text NOT NULL,
	"requester_mobile" text NOT NULL,
	"requester_email" text NOT NULL,
	"counterpart_staff_id" uuid NOT NULL,
	"counterpart_name" text NOT NULL,
	"counterpart_mobile" text NOT NULL,
	"coverage" text NOT NULL,
	"guard_date" text NOT NULL,
	"return_date" text NOT NULL,
	"partial_start" text,
	"partial_end" text,
	"note" text,
	"phase" text DEFAULT 'pending' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"decision_at" timestamp with time zone,
	"decision_by_user_id" text,
	"decision_reason" text,
	"cancelled_at" timestamp with time zone,
	"cancellation_by_user_id" text,
	"cancellation_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shift_change_request_operation_unique" UNIQUE("client_operation_id"),
	CONSTRAINT "shift_change_request_hash_valid" CHECK ("shift_change_request"."client_payload_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "shift_change_request_agents_differ" CHECK ("shift_change_request"."requester_staff_id" <> "shift_change_request"."counterpart_staff_id"),
	CONSTRAINT "shift_change_request_dates_valid" CHECK ("shift_change_request"."guard_date" ~ '^\d{4}-\d{2}-\d{2}$' and "shift_change_request"."return_date" ~ '^\d{4}-\d{2}-\d{2}$'),
	CONSTRAINT "shift_change_request_coverage_shape" CHECK (("shift_change_request"."coverage" = 'complete' and "shift_change_request"."partial_start" is null and "shift_change_request"."partial_end" is null) or ("shift_change_request"."coverage" = 'partial' and "shift_change_request"."partial_start" is not null and "shift_change_request"."partial_end" is not null and "shift_change_request"."partial_start" ~ '^([01]\d|2[0-3]):[0-5]\d$' and "shift_change_request"."partial_end" ~ '^([01]\d|2[0-3]):[0-5]\d$' and "shift_change_request"."partial_start" <> "shift_change_request"."partial_end")),
	CONSTRAINT "shift_change_request_note_valid" CHECK ("shift_change_request"."note" is null or char_length(btrim("shift_change_request"."note")) between 1 and 1000),
	CONSTRAINT "shift_change_request_phase_allowed" CHECK ("shift_change_request"."phase" in ('pending','approved','rejected','cancelled')),
	CONSTRAINT "shift_change_request_version_positive" CHECK ("shift_change_request"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "shift_change_request_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"actor_user_id" text NOT NULL,
	"actor_name" text NOT NULL,
	"action" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reason" text NOT NULL,
	"version_before" integer NOT NULL,
	"version_after" integer NOT NULL,
	CONSTRAINT "shift_change_request_audit_version_unique" UNIQUE("request_id","version_after"),
	CONSTRAINT "shift_change_request_audit_action_allowed" CHECK ("shift_change_request_audit"."action" in ('approved','rejected','cancelled')),
	CONSTRAINT "shift_change_request_audit_transition" CHECK ("shift_change_request_audit"."version_after" = "shift_change_request_audit"."version_before" + 1),
	CONSTRAINT "shift_change_request_audit_reason_valid" CHECK (char_length(btrim("shift_change_request_audit"."reason")) between 1 and 1000)
);
--> statement-breakpoint
ALTER TABLE "shift_change_notification" ADD CONSTRAINT "shift_change_notification_request_id_shift_change_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."shift_change_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_change_notification" ADD CONSTRAINT "shift_change_notification_reviewed_by_user_id_user_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_change_notification_attempt" ADD CONSTRAINT "shift_change_notification_attempt_notification_id_shift_change_notification_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."shift_change_notification"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_change_notification_attempt" ADD CONSTRAINT "shift_change_notification_attempt_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_change_request" ADD CONSTRAINT "shift_change_request_requester_staff_id_compensatory_staff_id_fk" FOREIGN KEY ("requester_staff_id") REFERENCES "public"."compensatory_staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_change_request" ADD CONSTRAINT "shift_change_request_counterpart_staff_id_compensatory_staff_id_fk" FOREIGN KEY ("counterpart_staff_id") REFERENCES "public"."compensatory_staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_change_request" ADD CONSTRAINT "shift_change_request_decision_by_user_id_user_id_fk" FOREIGN KEY ("decision_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_change_request" ADD CONSTRAINT "shift_change_request_cancellation_by_user_id_user_id_fk" FOREIGN KEY ("cancellation_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_change_request_audit" ADD CONSTRAINT "shift_change_request_audit_request_id_shift_change_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."shift_change_request"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_change_request_audit" ADD CONSTRAINT "shift_change_request_audit_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shift_change_notification_review_idx" ON "shift_change_notification" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "shift_change_notification_attempt_notification_idx" ON "shift_change_notification_attempt" USING btree ("notification_id","requested_at");--> statement-breakpoint
CREATE INDEX "shift_change_request_phase_date_idx" ON "shift_change_request" USING btree ("phase","guard_date");--> statement-breakpoint
CREATE TRIGGER "shift_change_request_audit_append_only" BEFORE UPDATE OR DELETE ON "shift_change_request_audit" FOR EACH ROW EXECUTE FUNCTION "reject_compensatory_history_mutation"();