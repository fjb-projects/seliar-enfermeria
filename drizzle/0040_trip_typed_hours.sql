ALTER TABLE "staff_extra_activity" ADD COLUMN "minutes" integer;--> statement-breakpoint
-- Trips saved with a listed destination take its name as their place, as the page showed it,
-- and the hours of its distance band; trips typed without a listed destination stay without
-- hours (pending).
UPDATE "staff_extra_activity" AS "activity"
SET
	"description" = coalesce("destination"."name", "activity"."description"),
	"minutes" = CASE
		WHEN "destination"."distance_km" <= 100 THEN 360
		WHEN "destination"."distance_km" <= 250 THEN 720
		ELSE 1080
	END
FROM "trip_destination" AS "destination"
WHERE "activity"."destination_id" = "destination"."id";--> statement-breakpoint
ALTER TABLE "staff_extra_activity" ADD CONSTRAINT "staff_extra_activity_minutes_valid" CHECK ("staff_extra_activity"."minutes" is null or ("staff_extra_activity"."kind" = 'trip' and "staff_extra_activity"."minutes" between 0 and 4320));
