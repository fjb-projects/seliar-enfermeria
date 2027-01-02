# HR novelties: presentation date and optional report inclusion

Branch `feat/hr-novelty-scheduling` from `main` (e700231). Delivery: ask-on-risk. Tests: `npx vitest run`.

## Specs

- S1: A novelty can carry an optional "Presentar desde" date ("ir eligiendo la fecha que será presentado"). Until that day it waits, even when other reports are sent; empty means the next report. Example from the user: "hoy, 31 de diciembre, hubo un pedido médico que yo presentaré recién el 4 de enero".
- S2: When loading from the agent, "lo de cargar en el informe para recursos humanos sea opcional": checkbox "Incluir en el parte para RRHH", checked by default. Unchecked, the novelty stays in the agent history and never goes to a report.
- S3: When loading from the agent, warn if that agent already has the same motive on nearby dates, naming who loaded it. The warning does not block saving. Assumption: "nearby" means periods no more than 7 days apart.
- S4: Existing novelties and the RRHH screen keep their behaviour.

## Tasks

- T1 (S1, S2, S4): columns, domain rules and service. Inline. Done, e2281ab.
- T2 (S1-S3): dialog, RRHH screen and agent history. Inline. Done, e2281ab.

## Log

- L1 (2026-12-31): "Quiero saber si la generación de novedades para recursos humanos tiene la posibilidad de, por ejemplo, seleccionar cuándo será presentado el informe.Además de tener varios informes pendientes sin enviar, el caso de uso concreto es que hoy, 31 de diciembre, hubo un pedido médico que yo presentaré recién el 4 de enero.Por lo que tal vez ir eligiendo la fecha que será presentado es interesante.Además, en cada usuario dentro de la pestaña novedades veo está relacionado poder cargar una novedad a un agente que luego también generará un informe. Creo que me gustaría que si se carga desde el agente, lo de cargar en el informe para recursos humanos sea opcional. Es como para no duplicar el circuito y la novedad esté presente.Por ejemplo, ayer mi compañero cargó un pedido médico y yo fui al agente y lo cargué y se generó el pedido médico también. Ya estaba generado, no había necesidad de hacerlo de nuevo. ¿Me explico lo que digo?"
- L2 (2027-01-01): user approved the proposal (S1-S3): "Sí, implementalas".
- L3 (2027-01-01): T1 and T2 implemented. RED: 10 new tests failing; GREEN: 1772 tests, tsc and eslint clean. Screens checked at 375 and 1280 px on a temporary page with invented data (removed); no check against a real session. Pending: independent verifier (migration, high-risk item 1), commits.
- L4 (2027-01-01): verifier on PostgreSQL: S1-S3 met, migration 0048 safe on existing rows. One blocker: a 5-digit year crashed the warning (`nearbyNovelties`). Fixed; the verifier's test failed before and passes after (1775 tests, tsc and eslint clean).
- L5: advisories kept as is: apply 0048 before deploying; a revert would show unchecked novelties to HR; a held day can read "No enviado" in Partes; an unchecked novelty still blocks the same load on the RRHH screen.
