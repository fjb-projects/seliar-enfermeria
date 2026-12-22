# Daily roster day layout

Objective: rework the layout of the Día tab of `/coordinacion/parte-diario` after the impeccable critique (25/40), without changing any calculation or stored data.
Branch: `feat/roster-day-layout` (from `feat/roster-manual-trips`). Delivery: ask-on-risk. Runner: Vitest (`npx vitest run`), node environment, static markup tests.

## Specs

- S1. The user's request: "veo un monton de espacio desaprovechado, en la parte inferior veo un CTA importante (el de viaje) y todo lo veo con mucho slop". Chosen direction: "La alternativa completa". Scope: "Solo parte diario (Recomendado)": the shared shell, sidebar, logo and button variants stay as they are for every other page.
- S2. Compact header: one row with the title, the notices ("Para revisar") as a compact toggle instead of an open card, and the tabs. The intro paragraph goes; the day status line stays.
- S3. Date navigation and the day title share one row (‹ date › · title · status · actions), instead of separate blocks.
- S4. Trips always in view: when the content area is at least 70rem wide, a side panel "Viajes y eventos" next to the roster; narrower (laptops at 1366 and phones), a "Parte | Viajes y eventos (n)" switch above the panes so neither is far down.
- S5. Trip from the row: each worked row of a confirmed day offers a trip action that opens the trip form with that agent already chosen. The trip form's agent list shows the day's agents first.
- S6. Roster grouped by Móvil with an "Horas" column, and day totals (agents, guard hours, trip hours) visible to compare against the paper count.
- S7. Compact editor: the Nota field collapses behind a toggle (open when it has text), the hours line shows only when it adds a warning or the next-day checkbox, rows target ~56 px on wide screens, and a sticky footer holds "Agregar agente", the save feedback and the single primary button.
- S8. Less noise on this page only: no SIES watermark behind the roster, quiet secondary buttons (one filled primary per step).
- S9. Focus: opening the trip form moves focus to its first field; saving or cancelling returns focus to the control that opened it.
- S11. Times from a list: "Respecto al tema de horarios no podemos tener lo más usado por default. en un select Tipo 06 am, 07, 08, 14 para el ingreso Y para la salida, agregar 22hs. La posibilidad de poner manual y ahí se escribe el horario o se selecciona con el reloj para hacerlo un poco más dinámico".
- S12. Units from the EFA catalog: "que sea el catalogo de moviles efa, dado a que ya tambien se usa para los moviles de /postas y mostrar la ubicaion, digamos, centralizo los moviles en una sola cosa". The Móvil field is a list of the active units of `efa_base` (managed in Coordinación EFA), plus "Flotantes" for floating agents; a value outside the catalog that a row already has stays selectable.
- S10. No change to calculations, server functions, schema or stored data. Existing behavior (plan, confirm, correct, copy cycle, void with reason, unsaved-change guards) keeps working.

## Tasks

- T1 [S2, S3, S8, S10] Compact header, date row, notices toggle, quiet buttons, watermark hidden. Route: inline. Status: done, commit 93e2768.
- T2 [S4, S5, S6, S9, S10] Trips side panel / switch, per-row trip action with prefilled agent, day's agents first, totals, focus handling. Route: inline. Status: done, commits a37deda (helpers, RED 3 failing then GREEN) and 93e2768.
- T3 [S6, S7, S10] Editor grouped by Móvil with Horas column, Nota toggle, sticky footer. Route: inline. Status: done, commit 93e2768.
- T4 [S1-S10] Browser check at 1440, 1366 and 390 on the synthetic demo DB. Route: inline. Status: done by the parent; the full dual-agent critique was not re-run. Pending: the user's look on real data.
- T5 [S11] Entry and exit time lists with "Otro horario…". Route: inline. Status: done, commit 807a4e3 (RED observed, then GREEN).
- T6 [S12] Móvil list from the EFA unit catalog. Route: inline. Status: done (RED 2 failing, then GREEN).

Route evidence: one behavior area (one page) edited by the parent; no parallel independent units, so no writer trigger. Risk: none of items 1-5 (UI only, no data, no shared contract: shared button and shell are not changed).

## Log

- L1 (2026-12-21, user): "voy cargando manualmente pero quiero que usemos /impeccable critique para la vista de /parte-diario porque la verdad veo un monton de espacio desaprovechado, en la parte inferior veo un CTA importante (el de viaje) y todo lo veo con mucho slop. analizalo primero, y ofreceme una alternativa ?"
- L2 (2026-12-21): critique 25/40 saved in `.impeccable/critique/`. Measured at 1440x900: ~330-400 px of chrome before data; trip CTA at y=892 (confirmed day), y=1340 (planned, 7 rows), y=3351 on phone; `outline` button variant is filled indigo (`src/components/ui/button.tsx:14`); watermark from `CalmBackdrop` in `src/components/WorkflowShell.tsx`.
- L3 (2026-12-21, user answers): "La alternativa completa"; "Solo parte diario (Recomendado)". Then: "si, creá la rama y arrancá".
- L4 (2026-12-21): decisions while building. S4: the side panel needs ~70rem of content width, so 1366 laptops get the switch instead of a strip above the roster (simpler, one pane at a time). S5: the trip action is on the confirmed table only; in the editor the "Agregar" button plus the day's agents first cover it, and an extra icon would push the row past one line. Changing "Tipo" in the trip form now keeps the typed place and only clears the hours. Floating agents sort after the numbered units. Watermark: opt-in `data-hide-calm-backdrop` on the page plus `data-calm-backdrop` on the shell layer and one CSS rule; no other page changes.
- L5 (2026-12-21): checks. Focused tests 24/24; full suite 1474 passed, 1 failed (`src/lib/compensatory-email-template.test.ts`, gradient, already failing on the base); `tsc --noEmit` and ESLint clean; `vite build` exit 0. Browser (headless, en-US locale so times show AM/PM): 1440 trips panel at y=137 (plan) and y=185 (confirmed) versus y=1340 and y=892 before; row trip action prefills the agent and focuses "Lugar"; cancel returns focus to "Agregar"; watermark `display: none`; no console errors; 1366 and 390 show the switch, sticky save bar at the bottom on 1366. Risk: none (UI only; the shared shell got an additive attribute and the CSS rule only matches pages that opt in).

- L6 (2026-12-21, user): "Respecto al tema de horarios no podemos tener lo más usado por default. en un select Tipo 06 am, 07, 08, 14 para el ingreso Y para la salida, agregar 22hs. La posibilidad de poner manual y ahí se escribe el horario o se selecciona con el reloj para hacerlo un poco más dinámico Y otra cosa: el tema de los móviles, ¿se van guardando o cada vez que pongo un nuevo agente tengo que escribir el móvil?"
- L7 (2026-12-21): the local copies localenf1912 and localenf1211 missed efa_base and staff_account_link because Neon dumps carry `SET (pg_attver=...)` that vanilla PostgreSQL rejects during restore (PostgreSQL log 2026-12-19 23:08:16); no migration touched them. The user restored a clean copy, localenf2112; backed up and migrated to 0041, 76 tables, none missing.
- L8 (2026-12-21, user): "la lista fija tampoco se veia, pero que sea el catalogo de moviles efa, dado a que ya tambien se usa para los moviles de /postas y mostrar la ubicaion, digamos, centralizo los moviles en una sola cosa, me explico ?". Decision: keep storing the unit name as text (like `efa_mobile_arrival.base_name_snapshot`), so no schema change.
- L9 (2026-12-21): T6 checks. Focused 65/65; full suite 1477 passed, 1 failed (known email gradient test); tsc and ESLint clean. Demo DB browser: the Móvil list shows the catalog in number order plus "Flotantes", keeps an old "M2"; a new row takes "Móvil 15". In localenf2112 the catalog has "Móvil Flotante" and "Otro Movil no Nomenclado" inactive, so the fixed "Flotantes" option stays.
