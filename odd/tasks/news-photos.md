# News photos

Objective: administrators attach one photo to a news story and readers see it.
Branch: `feat/news-photos` from `main`. Delivery: ask-on-risk; nothing is pushed without the user's decision.
Test runner: `npx vitest run`, `npx tsc --noEmit`, `npx eslint`, `npx vite build`.

## Specs

- S1. One optional photo per story, chosen, previewed, replaced or removed in Coordinación → Noticias.
- S2. Storage is the user's Cloudflare R2 bucket: "no vamos a usar el .dev, quiero usar esa que cargue". The app reads and writes with the credentials and serves the photo itself; the bucket stays private.
- S3. Variable names as the user set them: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_ACCESS_KEY_SECRET`, `R2_BUCKET`, optional `S3_API_URL`. Never read or print their values.
- S4. The photo shows on the main story, the list and the story page, on `/`, `/panel` and `/noticias`.
- S5. Only administrators upload. A photo of an unpublished story is visible to administrators only.
- S6. The browser shrinks the photo before uploading, which also drops camera metadata (location). The server accepts only WebP or JPEG up to 2 MB.

Assumptions: one cover photo, no gallery or caption; replaced photos stay in the bucket (never served again), so local tests cannot delete production objects.

## Tasks

- [x] T1 (S2, S3, S5, S6) storage, upload, serving route, migration 0045. Inline. Risk items 1 (migration) and 2 (permissions).
- [x] T2 (S1, S4) editor and public views. Inline.

## Log

- L1 (2026-12-28, user): "si, arranca", after the plan: a button in the editor, upload to the bucket, a migration, and show it on the home, list and story; tried locally first.
- L2 (2026-12-28): a put, signed get and delete on the user's bucket succeeded; an unsigned get of the API URL returned 400.
- L3 (2026-12-28): RED seen first for the service, storage, serving and view tests. Full suite 1644 passed, tsc and build pass; only the known lint error in schema.ts. On a temporary PostgreSQL 18 and the real bucket: a 3000x2000 picture was published as 1600x1067 WebP, seen on panel, list and home; visitor gets 200 when published and 404 when archived; test object deleted. Migration 0045 applied to the local database.
- L4 independent read-only check (2026-12-28): no permission, secret or injection defect; unreachable-bucket messages fixed. Accepted and told to the user: an archived photo can stay cached for about an hour (S5).
- Pending: push and pull request, the four variables in Vercel and migration 0045 in production before the code.
