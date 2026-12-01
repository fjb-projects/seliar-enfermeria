# Compensatory monthly period import (UI)
Objective: import one monthly period per agent (Jan–Jul 2026 first) from a JSON file in /coordinacion/compensatorios > Herramientas, reusing `recordCompensatoryPeriod`. Branch `feat/compensatory-monthly-import` (from `codex/efa-service-selector` HEAD). Delivery: ask-on-risk. Runner: vitest (`npm test`), `npm run typecheck`, `npm run lint`.

## Specs
- S1 Import in the UI, not a script: "preferiria hacer una importacion en la ui, ya existe un apartado de /coordinacion/compensatorios El CTA: herramientas para vincular un JSON o crear un nuevo agente. Podríamos crear una herramienta más ahí o reutilizar la de vincular el JSON y ampliarla." Chosen: a new tool "Importar períodos mensuales" (the JSON-link tool handles requests, not balances). File → preview by DNI → register selected rows one by one with the existing operation; no schema or server change.
- S2 One movement per agent per month with the breakdown in a description: "un movimiento por agente ... poder anotarlo en un campo tipo descripción algo así como un Jason". Stored in the period `reason` (≤1000 chars).
- S3 Detail must be visible: "si va a tener algún tipo de descripción para que figuren ahí las horas tomadas con detalle, viaje tomada con fecha, etcétera". The period history (and ledger) render the JSON detail as readable lines: worked, excess, holiday, trips with date, taken compensatorios with date, net, status.
- S4 Month by month, Jan–Jul now: "yo lo que quiero hacer es ir cargando mes a mes: enero, febrero, marzo, abril, mayo, junio, julio. Cuando tenga bien los datos de agosto, septiembre, octubre y noviembre ... sigo con eso." One JSON file per month, Jan–Jul 2026. Aug–Oct not generated.
- S5 Standing constraint: "no ejecutar cargas ni modificar la base hasta que el usuario lo pida expresamente." Nothing is loaded by the agent; the user loads in the local copy through the UI.
- S6 Zero floor per agent (decided rule): externalTakenMinutes = min(taken, generated); real taken hours stay in the detail.

## Tasks
- T1 S1,S2,S6 — lib `compensatory-period-import.ts`: parse/validate file, match rows to staff by DNI, build payload + reason; tests. Route: inline. Status: pending.
- T2 S3 — detail parser/renderer used in period history and ledger rows; tests. Route: inline. Status: pending.
- T3 S1 — panel `CompensatoryPeriodImportPanel` + Herramientas entry; tests. Route: inline. Status: pending.
- T4 S4 — generate Jan–Jul JSON files from the closed workbooks/pipeline (DNI from padrón), outside the repo. Route: inline. Status: pending.

## Log
- L1 (2026-12-01) User, verbatim: "preferiria hacer una importacion en la ui, ya existe un apartado de /coordinacion/compensatorios El CTA: herramientas para vincular un JSON o crear un nuevo agente. Podríamos crear una herramienta más ahí o reutilizar la de vincular el JSON y ampliarla. Evalúalo antes de ejecutar nada."
- L2 (2026-12-01) User, verbatim: "Sí quiero saber si va a tener algún tipo de descripción para que figuren ahí las horas tomadas con detalle, viaje tomada con fecha, etcétera. ¿Eso existe para poder agregarlo o no? Y lo otro que te quiero preguntar es si el script de Python para hacer la carga masiva de 2024 y 2025 Está vigente y se podría utilizar. como para agregar esas horas que ya fueron publicadas"
- L3 (2026-12-01) User, verbatim: "Realmente yo lo que quiero hacer es ir cargando mes a mes: enero, febrero, marzo, abril, mayo, junio, julio. Cuando tenga bien los datos de agosto, septiembre, octubre y noviembre, cuando tenga los chats para cotejarlo, sigo con eso. Pero por lo menos ahora podríamos cargar de enero a julio. Es que tenés ubicados todos los chats."
- L4 Evidence: `recordCompensatoryPeriod` (src/lib/compensatory-bank.server.ts:429) records year/month/generated/externalTaken/reason, one active period per staff+month, current year only, delta = generated − externalTaken into the ledger (kind credit/debit, periodEffect record), reversible. Max detail length measured on Mar–Oct data: 338 chars. The 2024/2025 Python script only produced review CSVs; annual loading deferred (not requested now).
