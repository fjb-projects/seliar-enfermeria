# Daily roster and compensatory ledger (phase 1, local)
Objective: load the next day's guard plan, confirm what was actually worked and accumulate hours per agent in `/coordinacion/parte-diario`. Full plan and rules: `docs/compensatory-daily-roster-automation-plan.md`.
Branch `feat/daily-roster` (stacked on `fix/compensatory-previous-year-periods`). Delivery: ask-on-risk; nothing is pushed without the user's request. Runner: vitest (`npx vitest run`), `npx tsc --noEmit`, `npx eslint <files>`.

## Specs
- S1 Scope: "podemos dejar únicamente la cuestión del parte diario para ir \"sumando día a día\" directamente en la app, y evitamos algo innecesario y cumplimos con la idea de computar diariamente, viajes y guardias para cada agente". No assistant, Telegram, image reading or automatic email.
- S2 Planned then confirmed: "se sube la planificación del día siguiente, no \"cuando termina la guardia\"". A date is `planned` (shown as a projection) until an admin confirms it; only confirmed dates count as worked. A date cannot be confirmed before its last guard ends. The plan is kept after confirming. Correcting a confirmed date requires a reason.
- S3 Any administrator loads and confirms. Every change is audited with its user, idempotent by operation id and guarded by `expectedVersion`.
- S4 "Copiar de 4 días antes" takes the planned version of that date.
- S5 Guard hours: from loaded entry to exit, split by calendar day and month; the same stretch never counts twice for an agent. Leave (LAO) and taken compensatory count 0 for the absent agent. A floating guard does not count when the agent has a guard in a unit on the same date.
- S6 Excess over a fixed 160 h per month. Holiday: 1 h per guard hour inside the holiday date, non-working days included. Both accumulate: 168 h with 8 h on a holiday generate 16 h.
- S7 Trips: "hasta 100 km, 6 horas, de 100 a 250 12h y más de 250, 18" (one-way road distance; 100 and 250 belong to the lower band). Fully inside the own guard: 0. Partly outside: only the real outside minutes, never more than the destination's value. Not enough data to tell: 0 and pending. Unknown destination: 0 and pending. Void: nothing.
- S8 Events: only the stretch outside the own guard; without a schedule, 6 h.
- S9 "El viaje que cae en feriado suma como viaje, no duplica." Trips and events never add holiday hours nor count towards the 160 h.
- S10 Monthly view per agent: guard, excess, holiday, trips, events and generated, confirmed and projected; always computed from the rosters, never stored as a balance.
- S11 Panel notices: date without plan or unconfirmed, agent over 160 h, holiday hours, pending trip or event, agent on duty with an approved compensatory, overlapping units.
- S12 Trial: "podría ir probando desde el 16 o desde enero no hay problema en una copia local de la BD". Only the local copy, with a previous backup. No production access.

## Tasks
- T1 S5-S9 — pure engine `src/lib/compensatory-daily-ledger.ts` with one test per rule. Route: inline. Status: done, commit 10c3e64 (RED: module missing; GREEN 18 tests).
- T2 S2-S4, S10, S11 — tables, migration 0038, service, database adapter and server functions, with tests. Route: inline. Status: done, commit 802179f (service tests written after the code: 16 passing; adapter and the 39 migrations exercised on a throwaway local PostgreSQL 18, including a concurrent save, idempotent retry, append-only audit and blocked agent deletion).
- T3 S1-S4, S10, S11 — `/coordinacion/parte-diario` page and navigation entry, with tests. Route: inline. Status: done, commits 1ec829a and 8dc3d43 plus the follow-up in L8 (full suite 1432 passed, 1 known failure in `compensatory-email-template.test.ts` that also fails on the base; `tsc` clean; walked through in a headless Chrome on desktop and phone widths against a synthetic database).
- T4 S12 — verify the local target, back up, migrate and exercise a week in the local copy. Route: inline. Status: in progress; target verified, backup taken and migrations 0038-0039 applied (L9). Pending: holidays, destinations and the first guards, loaded by the user.

Route reason: each task depends on the previous one, so there are no parallel units and no writer is delegated. Risk: item 1 (new migration); independent verification once at the end.

## Log
- L1 (2026-12-19) User, verbatim: "No, seguí con e la fase 1". Context: declined publishing phase 0 for now.
- L2 (2026-12-19) The seven open decisions were closed with the user; see section 7 of the plan.
- L3 Design choices: guard times are minutes from the midnight of the roster date (Argentina has no DST), so a 7 to 7 guard is 420-1860. Credited trip and event minutes are derived, not stored, so they cannot go stale. `compensatory_operation` is reused for idempotency.
- L4 (2026-12-19) The walkthrough read "07:00 to 08:00" as 1 h when an agent had stayed one hour after a 24 h guard. The row now offers "Sale al día siguiente" (25 h). An entry before 06:00 is a relief in the small hours of the next calendar day, so the `start_minute` limit of migration 0038 (not applied anywhere but throwaway databases) became `>= 0`.
- L5 (2026-12-19) The page was missing from the two lists of private return paths, so an expired session did not come back to it. Fixed with a test.
- L6 (2026-12-19) Independent verification of 1ec829a: rules, service, permissions and migration passed; 11 defects reported (D1-D11). Fixed in one batch with regression tests: small-hours and longer-than-24 h trips, a trip counted as confirmed while the next guard was only planned, the missing holiday notice, notices across months and dates, confirming with a planned guard still running, unsaved rows lost, the month race, the retry of a failed day and the raw database error when deleting an agent who is on a roster.
- L7 Not changed: D6, December 2026 trips in the local trial use the 2027 bands, because 2026 months are not closed from the roster. Editing a trip on a confirmed date is audited but does not ask for a reason. An agent can have a guard and leave on the same date (partial days).
- L8 (2026-12-19) Recheck of 8dc3d43: D1-D5 and D7-D11 fixed. Two follow-ups corrected afterwards and checked with the suite only: a trip now counts in the calendar month in which it leaves (a 04:00 departure on the 1st went to the previous month), and a failed month load returns to the month on screen.
- L9 (2026-12-19) User, verbatim: "es la bd local, ya está conectada. utilizala en DATABASE_URL". Verified before writing: PostgreSQL 18 on localhost with 38 migrations. Backup taken outside the repository and its contents listed. `npm run db:migrate` applied 0038 and 0039; staff, ledger, periods and operations are identical before and after (row counts and hashes). The day, month and closing views read the 82 agents. Holidays and destinations are still empty, so holiday hours and trips count 0 until they are loaded.
