# News home

Objective: a personnel portal home with news published by administrators, the same on `/` and on `/panel`.
Branch: `feat/news-home`, on top of `feat/replacement-hours` (both add a migration). Delivery: single pull request, together with the replacement hours.
Test runner: `npx vitest run`, `npx tsc --noEmit`, `npx eslint`, `npx vite build`.

## Specs

- S1. "Tu guardia" is a centered title and two slim, fully clickable cards, without container or inner buttons; the text of each card alternates between its name and its hint ("vaya girando"). Mobile and desktop.
- S2. Postas sanitarias: same style as the other two, another color, lower height, no subtitle, above the news.
- S3. Mobile bottom bar: peach background, "cuando no está activo me gusta que el texto sea oscuro"; active item in strong orange, "blanco, bold, con text shadow negro. Que tenga también shadow, un buen shadow".
- S4. Mobile headers: "en el home que diga enfermería SeLIAR con más peso. Y en el login únicamente iniciar sesión con el mismo peso. El resto borrarlo." Accepted for every screen that uses the shared header. The logo loses its landscape white wrapper.
- S5. The title typeface loads (Google Fonts serves `Archivo` at width 87.5, not `Archivo SemiCondensed`).
- S6. Administrators manage news in Coordinación: title, subtitle, short description, text, draft/publish/archive, fix as main story.
- S7. "Las mismas noticias para el / público y también para la primera vista logueada": lead and feed, newest first; "Ver todas". Without news the section is hidden and Gestiones takes its place.
- S8. "debemos poder agregar badges de categorías y también el de "importante" los badges son editables".
- S9. No photos yet: they come later with Cloudflare R2 (the user creates the bucket and sets the keys).

Assumptions: one category per story plus "Importante"; news are public, so no author name is sent to readers; the news body is plain text.

## Tasks

- [x] T1 (S1-S5) home actions, bottom bar, headers, typeface. Inline. Checks: tsc 0; full suite 1606 passed and 2 pins, corrected and passing; seen in the browser on phone and desktop widths.
- [x] T2 (S6, S8) news tables, service and server functions. Inline. Risk item 1 (migration) and 2 (permissions). Checks: 13 service tests; migrations 0000-0044 and the real store passed on a throwaway PostgreSQL 18.
- [x] T3 (S6, S8) news administration in Coordinación. Inline. Checks: component tests; a story written and published in the browser as administrator.
- [x] T4 (S7, S8) news on `/`, `/panel`, `/noticias` and the story page. Inline. Checks: component tests; home, panel, list, story and unpublished story seen in the browser, no horizontal overflow.

## Log

- L1 (2026-12-24, user): "Me gustaría también implementar una especie de home con noticias, cómo funcionaría desde los admin a abrir una sección para publicar noticias tipo Feed que se llenaría con las noticias más recientes primero [...] un portal de gestión de personal con diferentes accesos con los que hay ahora y además el blog por así decirlo".
- L2 (2026-12-24, user), approving mockup v4: "Si, y una cosa más, respecto de noticias, debemos poder agregar badges de categorías y también el de "importante" los badges son editables y aparecen no se si encima del título o donde. Podemos investigar la estructura de algún diario digital para ello,".
- L3 research: La Nación puts one kicker before the headline; Infobae shows zero or one label above it (text conversion only, positions not seen). GOV.UK Tag: few tags, not interactive, never color alone. Clarín, BBC and The Guardian refused the fetch. Decision: badges above the title, "Importante" first, then one category.
- L4 independent read-only check (2026-12-24): migration and permissions without defects. Two minor concurrency notes: simultaneous fixing of the main story showed a raw database error (fixed with a transaction lock; 80 simultaneous saves passed on a throwaway PostgreSQL); category edits are last-write-wins (left as is).
- L5 (2026-12-24): migration 0044 applied to the local trial database.
- L6 (2026-12-24, user): "En la parte de vista previa agrega un bg transparente blurreados para hacer un efecto vidrio [...] Respecto a los bg color de los cta, que el principal sea violeta y que el resto sea verde." Done in 174ec11, news administration only.
- L7 (2026-12-25, user): "crea el pr". Full suite 1629 passed; tsc and build pass.
- Pending: photos (S9), migrations 0043 and 0044 in production before the code.
