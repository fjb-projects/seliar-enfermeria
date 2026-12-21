ALTER TABLE "staff_extra_activity" DROP CONSTRAINT "staff_extra_activity_shape";--> statement-breakpoint
ALTER TABLE "staff_extra_activity" DROP CONSTRAINT "staff_extra_activity_destination_id_trip_destination_id_fk";--> statement-breakpoint
ALTER TABLE "staff_extra_activity" DROP COLUMN "destination_id";--> statement-breakpoint
DROP TABLE "trip_destination";--> statement-breakpoint
ALTER TABLE "staff_extra_activity" ADD CONSTRAINT "staff_extra_activity_shape" CHECK ("staff_extra_activity"."kind" in ('trip', 'event') and "staff_extra_activity"."description" is not null);
