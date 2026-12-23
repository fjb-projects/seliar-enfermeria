# Shift change requests in the database
Move `/cambio-guardia` from Google Forms to the database, following the compensatory circuit. Branch: `feat/shift-change-db`; delivery: ask-on-risk; runner: Vitest and TypeScript.
Local implementation only: no migration applied, no real email, no push, no deploy.

## Specs
- S1: «quiero que la migracion ocurra como ocurrio con compensatorios»; «/cambio-guardia debe seguir el circuito igual, desde la vista publica y la gestión». Requests are stored in the database with tracking (audit), and Coordination approves, rejects or cancels them in `/coordinacion/cambios-guardia`.
- S2: «notificacion por correo de la decision». Same reviewed Resend flow. Both agents may be notified. A failed email never undoes the decision.
- S3: «no tiene que ser obligatorio poner [...] el correo de la contraparte, porque si no estaríamos bloqueando una solicitud»; «Tiene que ser opcional poder agregar el correo de la contraparte si es que no existe en la base de datos»; «por método de seguridad, no mostrarlo y [...] en cambio de guardia, no pedirlo, porque, sobre todo, en contraparte, para no cargar un correo [erróneo]». The public form never shows a stored address and never asks for the counterpart's. Coordination may add it optionally when resolving.
- S4: «la pantalla final. Luego de cargado recibirás una respuesta por correo a la brevedad. Lo mismo debe pasar en compensatorio»; «agregar el remitente de quien les enviara el correo y algún tipo de notificación de que puede llegar a estar en la bandeja de spam». Same final screen in both forms.
- Assumptions: the requester email is required only when the profile has none (as in compensatory); a partial change needs both times; the two agents must differ; approving does not edit the daily roster; old Google answers are not imported; the Google form stays paused and recoverable.

## Tasks
- T1 [S1,S3] inline — schema, migration 0042, public intake service. Done.
- T2 [S1,S2] inline — decision, cancellation and notification services. Done.
- T3 [S3,S4] inline — public form and shared final screen. Done.
- T4 [S1,S2,S3] inline — Coordination workspace and navigation. Done.
- T5 [S1–S4] independent verification — item 2 (public endpoint and admin guards). Done.

## Log
- L1 User (2026-12-22): «investigar para migrar el cambio de guardias para que quede guardado dentro de la db, para seguimiento, notificacion por correo de la decision, y que sea dentro de la db, quiero que la migracion ocurra como ocurrio con compensatorios, investigar el recorrido migrado de compensatorio, la vista publica, como se gestiona dentro de coordinacion, como se envian las confirmaciones y rechazos etc. y lo mismo para /cambio-guardia debe seguir el circuito igual, desde la vista publica y la gestión.»
- L2 User (2026-12-22), after the proposed plan: «El problema que tenemos es que no tiene que ser obligatorio poner la contraparte, el correo de la contraparte, porque si no estaríamos bloqueando una solicitud. Tiene que ser opcional poder agregar el correo de la contraparte si es que no existe en la base de datos. Pero me parece que, si el correo existe en ambas partes, está bien pedirlo. En todo caso por método de seguridad, no mostrarlo y, en todo caso, en cambio de guardia, no pedirlo, porque, sobre todo, en contraparte, para no cargar un correo de roño. Otra cosa a tener en cuenta es la pantalla final. Luego de cargado recibirás una respuesta por correo a la brevedad. Lo mismo debe pasar en compensatorio. No estoy seguro de si tiene una pantalla final avisando que recibirán una respuesta de resolución por correo. Desde agregar el remitente de quien les enviara el correo y algún tipo de notificación de que puede llegar a estar en la bandeja de spam, esa notificación de resolución»
- L3 Baseline on origin/main 5bf9c64: 1492/1492 tests, typecheck clean.
- L4 T1–T4 implemented inline. Checks: full suite in two shards, typecheck, build; all 43 migrations and the whole circuit on a disposable in-memory PostgreSQL; browser walkthrough of both public forms and Coordination with email disabled. No real database or email used.
- L5 T5 independent verifier: S1–S4 met; one blocker (dragging the agent list scrollbar closed the list, also in compensatory) fixed and rechecked in the real app. Also fixed: an unverified typed address that differs from the profile is flagged, email validation matches the send rule, and a cancelled change no longer offers to send its approval.
- L6 Open by choice, same as compensatory: no rate limit on the public endpoint; a past return date is accepted; pending requests are not cancellable from the UI. RDD is off for this clone.
- Risk: item 2 (new unauthenticated write endpoint and administrator-only resolutions).
