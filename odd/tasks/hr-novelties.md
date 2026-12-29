# Novedades para RRHH

Daily absence report for Human Resources, plus a per-agent record of those absences and a mixed activity summary.
Branch: `feat/hr-novelties` (from `main`). Delivery: ask-on-risk. Runner: `npm test` (Vitest), `npm run typecheck`.
Approved mockup (private): claude.ai artifact `7d936bec-4e1c-4155-bdd1-6455b9aae3b6`.

## Specs

- **S1 Load.** "podemos cargar directamente seleccionando el agente, porque la db lo tiene". Agent, motive, one day or a range, optional note. The DNI comes from the agent record.
- **S2 Motives.** "un buscador para escribir y matchear terminos e ir seleccionando con lo mas apropiado"; "agregar articulo e inciso por separado, o simplemente escribir que se pide el agente y guardar esa opcion para utilizarla con otro"; "mostrar un popup con lo que dice". Curated catalog of Decreto 1919/89 in code, custom motives in the database.
- **S3 Report content.** "Lo pendiente de informar": everything not yet informed with a start date up to the report date ("a día vencido"). A range is "una sola fila por dia al inicio". An unsent day rolls into the next report.
- **S4 Tracking.** "quede ahí documentado o mostrar de cuántas veces descargado: si fue descargado, no fue descargado, sigue marcado como pendiente, marcado como enviado". The coordinator sends the file from the official mailbox.
- **S5 Stored copy.** "cada envio que hacemos, tendria que quedar guardado, no en xlsx, sino en json como para poder reconstruirlo, o minimamente consultarlo".
- **S6 Excel.** Same layout as the sheet HR receives: FECHA, AREA/SECTOR, RESPONSABLE DEL AREA, PARTE DIARIO, then name, DNI, date, article, observations.
- **S7 Agent summary.** "mostrar una pestaña 'resumen' que mostraria por ejemplo los ultimos 10 eventos cualesquiera, con la posibilidad de ir cargando de 10 mas yendo hacia atras en el tiempo, pedido de compensatorio, pedido de cambio de gfuardia , horas cargadas, etc".
- **S8 Agent novelties.** A tab with the year totals and the history of each agent.
- **S9 Name.** "novedades para RRHH"; "Parte diario" stays as the roster.
- **S10 Design.** "mobile first, tener en cuenta la carga cognitiva de un coordinador", as in the approved mockup. Administrators only: this is health data.

## Tasks

- [x] T1 (S2, S3) inline: catalog, search and report rules. 41b791d
- [x] T2 (S1-S5) inline: tables, migration 0046, service and server functions. 72161af
- [x] T3 (S6) inline: Excel file. 126a572
- [x] T4 (S1-S5, S9, S10) inline: coordination screen and navigation. 61b4e9a
- [x] T5 (S7, S8) inline: agent tabs. da7197a

## Log

- L1 (2026-12-29, original request, trimmed to the requirement text): "diariamente debemos enviar por correo electronico oficial una planilla que detalla, a día vencido, los articulos de distinta indole que fueron tomandose los agentes a cargo [...] podemos ir guardando dentro de cada agente, esos articulos que se toma para tenerlos en su historial y poder consultarlos y a su vez poder cumplir con rhh en la carga diaria de datos [...] cada envio que hacemos, tendria que quedar guardado, no en xlsx, sino en json [...] no quiero que armes en automatico".
- L2 (2026-12-29): the user approved the mockup: "Lo apruebo".
- L3 Decision: "Marcar como enviado" refers to the last downloaded file, also for earlier days. Rows edited or added after that download stay open for the next report. Without this, a sent but unmarked report would be informed twice.
- L4 Decision: the last sent report can be reopened, to recover from an accidental tap.
- L5 Decision: year totals count calendar days, because the decree mixes working and calendar days.
- L6 Open, for HR: whether LAO and compensatorios belong in this sheet, and which regime covers each agent.
- L7 Evidence (2026-12-29): the 47 migrations and the whole circuit (load, retry, double and simultaneous download, send, reopen, void) ran on a disposable local PostgreSQL 15 with fictional data. Screens checked at 390 and 1366 px. Tests, typecheck and build pass. RDD is off for this clone, so no native review ran.
- L8 Pending, for the user: push and pull request, migration 0046 in production before deploying, and the questions of L6.
- L9 Risk: item 6 (the SQL of the store and the timeline has no automated test; it was checked by hand on the local PostgreSQL). Migration 0046 only adds tables.
- L10 (2026-12-29, answers to L6, from the user): LAO and compensatorios "no van en esa planilla"; "el decreto 1919 alcanza a todos los agentes". The compensatory hours article (68 b) left the catalog. LAO was never in it.
- L11 (2026-12-29, separate request on the same branch): the agent list shows the phone with call, WhatsApp and copy actions; on phones only the icons, under the name, with "Ver agente" at the other end.
