# Month closing from the daily roster and negative balance (phase 2, local)
Objective: register each agent's compensatory month from the confirmed daily rosters, let the balance go negative where the user approved it and protect closed months. Rules: `docs/compensatory-daily-roster-automation-plan.md`, sections 3.4, 3.5 and 4.5.
Branch `feat/roster-month-closing`, stacked on `feat/daily-roster`. Delivery: ask-on-risk; nothing is pushed without the user's request. Runner: vitest (`npx vitest run`), `npx tsc --noEmit`, `npx eslint <files>`.

## Specs
- S1 Negative balance, user: "que no rechace la reversión, que quede un saldo negativo en el caso de que llegase a ocurrir". Recording or reversing a monthly period, and settling an already approved request, may leave the balance below zero.
- S2 Still need available balance: approving a new request, a manual debit and reversing a manual credit. A credit on a negative balance is accepted even when the result is still negative.
- S3 The screens show the real negative balance and availability, and Coordination sees which agents are in that situation.
- S4 "Sería como una especie de importador mejorado, únicamente para cargar lo diario." Net = generated − taken outside the app. A negative net is debited from the accumulated balance; nothing is cut to zero. From January 2027; 2026 is not recalculated, so 2026 months cannot be closed from the roster.
- S5 A month can be closed once it has ended, every date is confirmed (including the last guard of the previous month, whose hours run into this one) and no trip or event is pending.
- S6 A preview shows each concept per agent. The generated hours are computed by the server when registering, never taken from the browser.
- S7 One active period per agent and month. A retry never duplicates; agents already registered are skipped.
- S8 Requests made in the app are already debited by their own circuit and are not debited again. `externalTakenMinutes` is only for what was taken outside the app, entered by Coordination.
- S9 The period keeps its breakdown within the 1,000 characters of the reason.
- S10 After closing, a change that alters a registered agent's month is refused (rosters, trips, events, destinations and holidays). To correct it: revert that agent's period with a reason, correct the roster and register again. Any administrator can do it.

## Tasks
- T1 S1-S3 — negative balance in the bank, the settlement and the screens; migration 0039. Route: inline. Status: done (RED 4 failing, then GREEN; full suite only fails in the known email template test).
- T2 S4-S10 — closing service, adapter and server functions, with tests. Route: inline. Status: done (tests written after the code for this task, so there is no RED; every rule of S5-S10 has one).
- T3 S3, S6-S8, S10 — "Cierre de mes" tab with preview, registration and reversal. Route: inline. Status: done (row helpers and table tested; browser walkthrough on desktop and phone widths).

Route reason: each task depends on the previous one. Risk: item 1 (migration that drops constraints on existing tables, stored balances) and item 4 (locking); independent verification once at the end.

## Log
- L1 (2026-12-19) User, verbatim: "Seguí con la fase 2."
- L2 Design: `compensatory_period.origin` (`manual` by default, `daily_roster` for the closing) marks which periods protect the roster, so months imported from JSON do not lock it. The closing reuses `recordCompensatoryPeriod` inside the same transaction that reads the rosters. A single advisory lock serializes roster changes and closings. Protection compares the ledger of the registered agents before and after each change, instead of locking whole dates: correcting one agent does not force reverting the rest.
- L3 T2: the dates loaded as compensatory of a registered agent are protected too, because Coordination enters those hours by hand from them.
- L4 Walkthrough with a synthetic database (PostgreSQL 18, server clock moved to 2027-03-05): preview, invalid hours, registering 4 agents, negative balances, refused holiday removal on a closed month, reversal and second registration (revision 2), negative balance notice. No console errors. The history of the agent did not list the 2027 period there only because the browser clock was still in 2026.
- L5 Full suite before the last text changes: 1460 passed, 1 failed (`compensatory-email-template.test.ts`, already failing on the base). Type check and lint clean.
- L6 Independent verification of bc68527 on PostgreSQL: no wrong balances, duplicates or deadlocks; migration and replay of older operations correct. Findings: D1 (a repeated key answered with a period reverted meanwhile), D2 (the date or destination of a trip could change in a closed month without changing its hours), A1 (a trip leaving after midnight of the last day blocked the closing), A2 (activities worth 0 h were refused), A3 (wrong count after a lost answer).
- L7 All five corrected with regression tests (RED 3 failing, then GREEN) and confirmed by one recheck limited to them. Full suite: 1463 passed, 1 known failure. Walkthrough repeated without errors.
- L8 Known limits: an inactive agent has to be reactivated to register the month; somebody without any row in the month is not listed, so hours taken outside the app are recorded from Compensatorios; every distance change recalculates all closed months.
