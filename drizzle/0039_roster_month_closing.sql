ALTER TABLE "compensatory_ledger" DROP CONSTRAINT "compensatory_ledger_balance_nonnegative";--> statement-breakpoint
ALTER TABLE "compensatory_staff" DROP CONSTRAINT "compensatory_staff_balance_nonnegative";--> statement-breakpoint
ALTER TABLE "compensatory_period" ADD COLUMN "origin" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "compensatory_period" ADD CONSTRAINT "compensatory_period_origin_allowed" CHECK ("compensatory_period"."origin" = 'manual' or ("compensatory_period"."origin" = 'daily_roster' and "compensatory_period"."month" is not null));