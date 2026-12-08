# Agent dashboard in /admin-usuarios
Branch: `feat/agent-dashboard` (stacked on `feat/compensatory-monthly-import`). Delivery: ask-on-risk. Runner: `npm test` (Vitest), `npm run typecheck`.

## Specs

- **S1 Directory.** "En lo que yo estoy pensando es en un dashboard de agentes. poder tener toda la información de los agentes toda junta y poder seguir agregando cosas". All agents are listed in the "usuarios y accesos" view; the staff list is shared: "el staff es el mismo para todo, para casi todo, por lo que lo reutilizaríamos". Reuse `compensatory_staff`; no second person table.
- **S2 Agent panel.** "dentro de cada usuario Podamos ir gestionando cosas que aún no existen, por lo que por ahora podríamos vincular y demostrar todos sus datos y, por ejemplo, historial de compensatorios."
- **S3 Add agent.** "esta nueva vista adaptada tiene que dar la posibilidad de agregar otro agente." Agent data can also be edited from the panel (agreed scope).
- **S4 Link accounts.** "que queden vinculados, por ejemplo, los accesos que ya existen con los agentes que ya existen. Son únicamente tres. Hay una cuarta cuenta que no necesita y no tiene vinculación con agente porque es únicamente un acceso genérico". Linking is confirmed by an administrator, never automatic by name; unlinked accounts stay manageable.
- **S5 Access from the panel.** Link or create the account, roles, activate/disable and password, reusing the existing account actions.
- **S6 Degree badge.** "un badge de licenciado para los que lo tienen, Creo que el número de matrícula aparece con la L". Read it from the registration number; no new field.
- **S7 Screen use.** "mejorar el uso de pantalla tanto en desktop como en mobile esté viendo muchas cosas apiladas y mucho espacio desaprovechado".
- **S8 EFA catalogs.** "Catálogos EFA ... deberíamos moverla a Coordinación EFA ... moverlo directamente allí dentro."
- **S9 Coordination frame.** "el comportamiento de la sidebar cuando cambias ... hay como una especie de salto ... no podés volver hacia atrás ... Dejemos todo coherente". Approved solution ("avanzá con los filtros arriba del listado"):
  - `/coordinacion-efa` uses the same frame as the other coordination views: `PrivateAccountShell` with `compactLayout` and the shared `CoordinationAdminLayout` sidebar, with its EFA entry marked as current.
  - The large desktop title block is gone; the top bar with the account stays.
  - "Guardias" and "Catálogos" are tabs above the content, like the agents page.
  - Guard filters sit in a bar above the list on desktop; on phones they stay in the existing drawer. Filter values keep living in the URL.
- **S10 Operational badge.** "que hagamos el batch de operativo. Más vale que activo. Que se distinga entre operativo y no operativo." The agent list and panel badge the operational condition (SI / NO); blank or other values get no badge. "Inactivo" still shows when the agent is deactivated. "el filtrado debe ser igual, por operativo y no operativo, y ademas distinguir los lic de los no lic": the list filters by operational condition and by degree, replacing the active/inactive filter.
- **S11 Access tab.** "agregar aca, en el campo de correo, el mail que ya esta cargado para el agente, si es que hay cargado" and "sacarle el ai slop a esta seccion que no me gusta". The new account form shows the stored email or says there is none; the tab has no nested boxes, repeated headings or internal jargon. No account action changes.
- **Out of scope.** "Yo no quiero reutilizar y activar ahora ya la vista de compensatorios que guarda directamente el compensatorio dentro de las bases. Todavía no." No agent portal, no email invitations, no Google Forms migration. "El acceso de los agentes todavía lo vamos a ir gestionando manualmente".

## Tasks

- [x] T1 (S1, S2) inline: directory plus read-only agent panel with data and compensatory history. RED: new modules absent; GREEN: focused tests 5 files plus route tests, typecheck clean. Risk: none (guard unchanged, pinned by test).
- [x] T2 (S3) inline: add and edit agent, reusing the staff panel create and profile modes. RED: dialog module absent; GREEN: 20 focused tests, typecheck clean. Risk: none.
- [x] T3 (S4, S5) inline: account link (additive migration 0036, link audit) and access section. RED: service and section modules absent; GREEN: full suite 1318 of 1319 (the one failure is L4), typecheck clean. Risk: item 2 (new admin-only link actions).
- [x] T4 (S6) inline: degree badge. RED: helper absent; GREEN: unit and directory tests. Risk: none.
- [x] T5 (S7) inline: dense directory columns, compact agent header and data, module tabs. Checked with screenshots of fictional data at desktop and mobile widths; layout scan clean; 1334 of 1335 tests (L4). Risk: none.
- [x] T6 (S8) inline: catalogs are a section of Coordinación EFA. GREEN: 1336 of 1337 tests (L4), typecheck clean. Risk: none.
- [x] T7 (S9) delegated (long-session backstop): one coordination frame. RED: 8 failing; GREEN: 1342 of 1343 tests (L4), typecheck and build clean; screenshots with fictional data at 1440 to 390 px. Risk: none.
- [x] T8 (S10) inline: operational badge plus condition and degree filters. RED: 2 then 5 failing; GREEN: full suite with only the L4 failure, typecheck and build clean; screenshots with fictional data at desktop and phone widths. Risk: none.
- [x] T9 (S11) inline: flat access tab and honest email field. RED: 3 failing; GREEN: 1349 of 1350 tests (L4), typecheck clean. Risk: none (account actions unchanged).

## Log

- L1 (2026-12-07, original request): "Quiero que hagamos research sobre la pestaña de coordinación. Actualmente existe la vista de usuarios y accesos. /admin-usuarios ... La cuestión es que también debíamos hacer una especie de merge entre todos los agentes que hay, más el acceso a la plataforma para loguearse. La vista debería ser: puedes ver todos los agentes y, si entras dentro de cada agente, puedes ver un panel dedicado de las gestiones. Quisiera hacer research primero de hacer esta transformación: que se vean todos los agentes en esta vista, más los que tienen el acceso a la plataforma; poder dar acceso directamente desde ahí; los permisos; la gestión de la contraseña directamente. Todo dentro de cada usuario y luego, dentro de cada usuario, por ejemplo, ahora podría ir lo de cada compensatorio."
- L2 (2026-12-07): the user narrowed the scope (quotes in S1-S4 and Out of scope) and approved the three-step plan with "ok vamos".
- L3: `compensatory_staff` has no link to `user` today. `CompensatoryHistoryPanel` already takes a `staff` prop.
- L4: T1 full suite has one failure outside this change (`compensatory-email-template.test.ts`, gradient color). Visual check in a browser pending: it needs a session against a real database.
- L5: the link lives in new tables (`staff_account_link`, `staff_account_link_audit`) instead of a column on the staff row, so no existing table or data changes. Migration 0036 is not applied to any database yet.
- L6: verifier found one blocker (stale access badges after panel changes) and that deleting an agent dropped its account link silently. Corrected in one batch: accounts read from loader data, reloads wait with sync invalidation, link foreign key now restricts deletion (0036 regenerated before ever being applied). Full suite 1321 of 1322 (L4), typecheck clean.
- L7: verifier recheck passed the blocker. Accepted low risk: if the directory loader fails right after a saved account action, the route error view replaces the page; reloading recovers. Pending: browser check and applying migration 0036.
- L8 (2026-12-07): user asked for the badge and the layout pass. Roster files show the degree as a trailing "L" on the registration number (10 rows), next to plain numbers, "VER", "RN" and blanks.
- L9 (2026-12-07): `/coordinacion-efa` has its own sidebar (`EfaCoordinationLayout`) without coordination links, and renders `PrivateAccountShell` without `compactLayout`, so it adds a desktop title block and page padding the other coordination views do not have.
- L10 (2026-12-07): user approved: "Sí, avanzá con los filtros arriba del listado".
- L11 (2026-12-07): "Preferiría, en todo caso, que hagamos el batch de operativo. Más vale que activo. Que se distinga entre operativo y no operativo. Eso me parece mejor, más útil y práctico."
- L12 (2026-12-07): "el filtrado debe ser igual, por operativo y no operativo, y ademas distinguir los lic de los no lic"
- L13 (2026-12-07): "podemos agregar aca, en el campo de correo, el mail que ya esta cargado para el agente, si es que hay cargado? si funciona asi y es porque el aagente no tiene correo, ok. ademas usa /impeccable para sacarle el ai slop a esta seccion que no me gusta". The user also renamed the "No licenciados" filter option to "Enfermeros" by hand; kept.
- L14: the shared button `outline` variant is hardcoded to `bg-indigo-400`; only this tab overrides it. App-wide change is the user's call.
- L15 (2026-12-08): delivery is a single pull request to `main` with a size exception, approved by the user ("si").
