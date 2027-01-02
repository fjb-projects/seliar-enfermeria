ALTER TABLE "hr_novelty" ADD COLUMN "present_from" text;--> statement-breakpoint
ALTER TABLE "hr_novelty" ADD COLUMN "in_report" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "hr_novelty" ADD CONSTRAINT "hr_novelty_present_from_valid" CHECK ("hr_novelty"."present_from" is null or "hr_novelty"."present_from" ~ '^\d{4}-\d{2}-\d{2}$');