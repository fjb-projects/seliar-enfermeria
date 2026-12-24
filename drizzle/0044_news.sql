CREATE TABLE "news_category" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_category_name_valid" CHECK (char_length(btrim("news_category"."name")) between 1 and 30),
	CONSTRAINT "news_category_color_valid" CHECK ("news_category"."color" in ('teal', 'orange', 'blue', 'green', 'violet', 'gray'))
);
--> statement-breakpoint
CREATE TABLE "news_post" (
	"id" uuid PRIMARY KEY NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"title" text NOT NULL,
	"subtitle" text NOT NULL,
	"summary" text NOT NULL,
	"body" text NOT NULL,
	"category_id" uuid,
	"important" boolean DEFAULT false NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"status" text NOT NULL,
	"published_at" timestamp with time zone,
	"created_by_user_id" text NOT NULL,
	"created_by_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by_user_id" text NOT NULL,
	"updated_by_name" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_post_title_valid" CHECK (char_length(btrim("news_post"."title")) between 1 and 140),
	CONSTRAINT "news_post_text_valid" CHECK (char_length("news_post"."subtitle") <= 200 and char_length("news_post"."summary") <= 300 and char_length("news_post"."body") <= 20000),
	CONSTRAINT "news_post_status_valid" CHECK ("news_post"."status" in ('draft', 'published', 'archived')),
	CONSTRAINT "news_post_published_shape" CHECK ("news_post"."status" <> 'published' or "news_post"."published_at" is not null),
	CONSTRAINT "news_post_pinned_shape" CHECK (not "news_post"."pinned" or "news_post"."status" = 'published')
);
--> statement-breakpoint
ALTER TABLE "news_post" ADD CONSTRAINT "news_post_category_id_news_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."news_category"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_post" ADD CONSTRAINT "news_post_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_post" ADD CONSTRAINT "news_post_updated_by_user_id_user_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "news_category_name_unique" ON "news_category" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "news_post_published_idx" ON "news_post" USING btree ("status","published_at");--> statement-breakpoint
CREATE UNIQUE INDEX "news_post_one_pinned_unique" ON "news_post" USING btree ("pinned") WHERE "news_post"."pinned";--> statement-breakpoint
INSERT INTO "news_category" ("id", "name", "color") VALUES
	('5e0d2a52-6a0b-4b0e-9d5c-1c8c1f0a7a01', 'Aviso', 'orange'),
	('5e0d2a52-6a0b-4b0e-9d5c-1c8c1f0a7a02', 'Capacitación', 'blue'),
	('5e0d2a52-6a0b-4b0e-9d5c-1c8c1f0a7a03', 'Institucional', 'teal');
