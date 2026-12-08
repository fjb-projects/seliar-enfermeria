CREATE TABLE "staff_account_link" (
	"staff_id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"linked_by_user_id" text NOT NULL,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_account_link_user_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "staff_account_link_audit" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"staff_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"actor_user_id" text NOT NULL,
	"action" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_account_link_audit_action_allowed" CHECK ("staff_account_link_audit"."action" in ('linked', 'unlinked'))
);
--> statement-breakpoint
ALTER TABLE "staff_account_link" ADD CONSTRAINT "staff_account_link_staff_id_compensatory_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."compensatory_staff"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_account_link" ADD CONSTRAINT "staff_account_link_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_account_link" ADD CONSTRAINT "staff_account_link_linked_by_user_id_user_id_fk" FOREIGN KEY ("linked_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_account_link_audit" ADD CONSTRAINT "staff_account_link_audit_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_account_link_audit" ADD CONSTRAINT "staff_account_link_audit_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;