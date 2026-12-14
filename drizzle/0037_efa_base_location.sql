ALTER TABLE "efa_base" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "efa_base" ADD COLUMN "latitude" double precision;--> statement-breakpoint
ALTER TABLE "efa_base" ADD COLUMN "longitude" double precision;--> statement-breakpoint
ALTER TABLE "efa_base" ADD COLUMN "location_published" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "efa_base" ADD COLUMN "location_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "efa_base" ADD CONSTRAINT "efa_base_address_valid" CHECK ("efa_base"."address" is null or char_length(btrim("efa_base"."address")) between 1 and 240);--> statement-breakpoint
ALTER TABLE "efa_base" ADD CONSTRAINT "efa_base_location_coordinates_valid" CHECK (("efa_base"."latitude" is null and "efa_base"."longitude" is null)
          or ("efa_base"."latitude" is not null and "efa_base"."longitude" is not null
              and "efa_base"."latitude" between -90 and 90 and "efa_base"."longitude" between -180 and 180));--> statement-breakpoint
ALTER TABLE "efa_base" ADD CONSTRAINT "efa_base_location_publication_valid" CHECK (not "efa_base"."location_published" or "efa_base"."address" is not null or "efa_base"."latitude" is not null);