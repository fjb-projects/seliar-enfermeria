CREATE TABLE "replacement_hours_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_operation_id" uuid NOT NULL,
	"staff_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"date" text NOT NULL,
	"detail" text NOT NULL,
	"minutes" integer NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_by_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by_user_id" text,
	"voided_by_name" text,
	"void_reason" text,
	CONSTRAINT "replacement_hours_entry_operation_unique" UNIQUE("client_operation_id"),
	CONSTRAINT "replacement_hours_entry_date_valid" CHECK ("replacement_hours_entry"."date" ~ '^\d{4}-\d{2}-\d{2}$'),
	CONSTRAINT "replacement_hours_entry_detail_valid" CHECK (char_length(btrim("replacement_hours_entry"."detail")) between 1 and 500),
	CONSTRAINT "replacement_hours_entry_minutes_valid" CHECK (("replacement_hours_entry"."kind" = 'causal' and "replacement_hours_entry"."minutes" between 1 and 600000) or ("replacement_hours_entry"."kind" = 'adjustment' and "replacement_hours_entry"."minutes" <> 0 and "replacement_hours_entry"."minutes" between -600000 and 600000)),
	CONSTRAINT "replacement_hours_entry_void_shape" CHECK (("replacement_hours_entry"."voided_at" is null and "replacement_hours_entry"."voided_by_user_id" is null and "replacement_hours_entry"."voided_by_name" is null and "replacement_hours_entry"."void_reason" is null) or ("replacement_hours_entry"."voided_at" is not null and "replacement_hours_entry"."voided_by_user_id" is not null and "replacement_hours_entry"."voided_by_name" is not null and "replacement_hours_entry"."void_reason" is not null and char_length(btrim("replacement_hours_entry"."void_reason")) between 1 and 500))
);
--> statement-breakpoint
ALTER TABLE "replacement_hours_entry" ADD CONSTRAINT "replacement_hours_entry_staff_id_compensatory_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."compensatory_staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "replacement_hours_entry" ADD CONSTRAINT "replacement_hours_entry_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "replacement_hours_entry" ADD CONSTRAINT "replacement_hours_entry_voided_by_user_id_user_id_fk" FOREIGN KEY ("voided_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "replacement_hours_entry_staff_idx" ON "replacement_hours_entry" USING btree ("staff_id");