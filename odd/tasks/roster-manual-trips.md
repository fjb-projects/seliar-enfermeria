# Trips with a typed place and hours (daily roster)
Objective: a trip records the place and the hours typed by an administrator, both editable; the destination list with distances goes away. Branch `feat/roster-manual-trips` (stacked on `feat/roster-month-closing`). Delivery: ask-on-risk; nothing is pushed without the user's request.
Runner: vitest (`npx vitest run`), `npx tsc --noEmit`, `npx eslint <files>`, `npx vite build`.

## Specs
- S1 Scope: "el tema de los destinos no quiero seguir en ello, podemos unicamente poner el lugar y las horas, de manera editable? lo vamos seleccionando y apuntando manualmente." A trip has a place (free text, required) and hours (required for a new trip), and both can be corrected later. The destination list with kilometres and its distance bands are removed from the app and from "Feriados y destinos".
- S2 Typed hours are final: "si, no importa, habitualmente no coinciden los viajes con la guardia". A trip credits exactly its hours, also when it overlaps the agent's guard. Departure and return times stay optional, only as reference and to place the trip in its month. Events keep their current rule.
- S3 Accepted proposal: when the administrator types a place already used, the app suggests that name with the last hours given to it; the administrator can change them.
- S4 Assumption: trips already saved keep their place (the destination's name) and receive the hours of their former distance band; a trip without hours stays pending and counts 0 until hours are typed.
- S5 Closed months stay protected: changing the place or hours of a trip in a registered month is refused, as with any other change.

## Tasks
- T1 S2, S4 — engine `src/lib/compensatory-daily-ledger.ts`: a trip credits its typed minutes; no hours means pending. Route: inline. Status: done (RED: 4 trip tests failed on the old engine; GREEN 16).
- T2 S1, S4, S5 — migration 0040 (trip minutes, backfill, destination list removed), schema, service, database adapter and server functions, with tests. Route: inline. Risk: item 1 (migration that drops a table and a column). Status: done; drizzle-kit could not generate one migration without an interactive rename prompt, so 0040 adds the column and fills it and 0041 drops the list. 0041 was reordered by hand (the generated DROP TABLE CASCADE removed the foreign key before its own DROP CONSTRAINT). Checked on a throwaway PostgreSQL 18: 100, 250 and 251 km became 6, 12 and 18 h, a typed trip stayed pending, the event and the void trip kept their data, and the checks refuse an event with hours, more than 72 h, negative hours and a trip without place.
- T3 S1, S3 — activity form (place with suggestions and hours), settings without destinations, closing text, plan document. Route: inline. Status: code done; the place helper `withPlace` was tested after it was written (no RED), because the page tests only render static HTML. Plan document updated (sections 3.2, 5, 6 and decisions 4-5).
- T4 S1-S5 — back up the local trial database, apply 0040 and check the data. Route: inline. Status: done (L3).

Route reason: each task depends on the previous one, so there are no parallel units and no writer is delegated. Independent verification once at the end, for the migration (item 1).

## Log
- L1 (2026-12-21) User, verbatim: "el tema de los destinos no quiero seguir en ello, podemos unicamente poner el lugar y las horas, de manera editable? lo vamos seleccionando y apuntando manualmente."
- L2 (2026-12-21) Asked whether typed hours are final even when the trip overlaps the guard. User, verbatim: "si, no importa, habitualmente no coinciden los viajes con la guardia". This replaces decisions 4 (bands by distance) and 5 (only the part outside the guard) of the plan for trips.
- L3 (2026-12-21) Local trial database: a second backup (`localenf1912-antes-viajes-manuales-20261221.dump`, outside the repository) was taken and listed, then `npm run db:migrate` applied 0040 and 0041 (42 migrations). It had no rosters, trips, destinations or holidays yet, so nothing was converted; staff, ledger, periods and operations are identical before and after. The month view reads with `tripPlaces` empty.
