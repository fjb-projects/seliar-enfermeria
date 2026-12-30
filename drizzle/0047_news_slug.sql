ALTER TABLE "news_post" ADD COLUMN "slug" text;--> statement-breakpoint
-- Stories published before the column existed get their link from the title,
-- with the same rules as newsSlug() in src/lib/news.ts.
DO $$
DECLARE
	story record;
	base text;
	candidate text;
	n integer;
BEGIN
	FOR story IN SELECT id, title FROM news_post WHERE published_at IS NOT NULL AND slug IS NULL ORDER BY published_at, id LOOP
		-- Decompose first, so accents typed either way are dropped the same as in the app.
		base := lower(regexp_replace(normalize(story.title, NFD), '[\u0300-\u036f´`^¨]', '', 'g'));
		base := trim(both '-' from regexp_replace(base, '[^a-z0-9]+', '-', 'g'));
		IF length(base) > 80 THEN
			base := left(regexp_replace(left(base, 81), '-[^-]*$', ''), 80);
		END IF;
		IF base = '' THEN
			base := 'noticia';
		END IF;
		candidate := base;
		n := 2;
		WHILE candidate = 'fotos' OR EXISTS (SELECT 1 FROM news_post WHERE slug = candidate) LOOP
			candidate := base || '-' || n;
			n := n + 1;
		END LOOP;
		UPDATE news_post SET slug = candidate WHERE id = story.id;
	END LOOP;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX "news_post_slug_unique" ON "news_post" USING btree ("slug");