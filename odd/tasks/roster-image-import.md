# Roster image import

Objective: load a whole day of the daily roster from a photo of the official roster, read by an outside AI chat into JSON, checked in the app before it reaches the editor.
Branch: `feat/roster-image-import` (from `feat/roster-day-layout`), local only. Delivery: ask-on-risk. Runner: Vitest (`npx vitest run`).

## Specs

- S1. One modal in the day editor: "que desde esa vista se pueda hacer una lectura de un json de una determinada forma, para cargar el parte diario de una sola vez, chequearlo y luego darle el ok."
- S2. Step 1 is a written prompt to copy: "un prompt escrito, para usar en otro lado ( tipo claude.ai o gemini ) para leer la imagen del parte diario, y extraer cada persona con cada movil, debe ser posible distinguir mas de una persona en una posta, tener en cuenta los horarios de cada movil, etc." and "todo puede estar en un mismo modal con las instrucciones, paso 1, carga en un chat de ia esto: "prompt, con todas las instrucciones especificas de cada movil mas como exportar y leer " junto con la imagen, y luego cargar el archivo .json o el que creas conveniente para leer."
- S3. The prompt follows the official sheet: "asi se sube a la operatividad oficial" (one row per day under the units and their "Horario" row) and "en flotantes puede haber mas de uno". Schedules come from the "Horario" row of the image ("8 a 8hs", "7 a 7hs", "6 a 6hs", "6 a 12hs", "6 hs/14hs a 22hs"), not from code. The plan rule "M15: dos personas, 8 h cada una; una sola persona, 16 h" holds. Assumption, to confirm with the user: "(titular)" and "(EFA)" are kept as both people working, with the mark copied into the row's doubt.
- S4. Step 2 reads the AI answer pasted as text or uploaded as a `.json` file. Format `parte-diario/1`: `{ "formato", "dia", "filas": [{ "movil", "agente", "tipo", "entrada", "salida", "texto", "duda" }] }`. A pasted answer with text or a code fence around the JSON is accepted.
- S5. Step 3 checks before the ok: every row is matched to an active agent by the written name (surname, initial or first name, accents and case ignored); an unmatched or ambiguous name, a unit outside the EFA catalog, a doubt from the AI or a day different from the open date is shown so it can be fixed. Nothing is saved: "Pasar al parte" fills the editor, replacing its rows after confirmation, and the usual save button saves.
- S6. No staff names or patient data in the repository; the prompt carries no staff names, only the unit catalog and the date.

## Tasks

- T1 [S4, S5] Parse the JSON and turn it into editor rows with agent and unit matching. Route: inline. Status: done (RED: module missing; GREEN 6/6).
- T2 [S2, S3, S6] Prompt text built from the unit catalog and the open date. Route: inline. Status: done (RED: module missing; GREEN 3/3, its example read by the T1 reader).
- T3 [S1, S2, S4, S5] Modal with the three steps, wired into the editor. Route: inline. Status: done (RED on the editor wiring test; the dialog tests were written after the component and passed at once).

Route evidence: one feature, sequential units sharing the draft type; each under ~400 lines; no Writer trigger reason, so inline.

## Log

- L1 (2026-12-21, user): "ya lo vi. quiero crear dos cosas: la primera: que desde esa vista se pueda hacer una lectura de un json de una determinada forma, para cargar el parte diario de una sola vez, chequearlo y luego darle el ok. y antes que eso, un prompt escrito, para usar en otro lado ( tipo claude.ai o gemini ) para leer la imagen del parte diario, y extraer cada persona con cada movil, debe ser posible distinguir mas de una persona en una posta, tener en cuenta los horarios de cada movil, etc. todo puede estar en un mismo modal con las instrucciones, paso 1, carga en un chat de ia esto: "prompt, con todas las instrucciones especificas de cada movil mas como exportar y leer " junto con la imagen, y luego cargar el archivo .json o el que creas conveniente para leer."
- L2 (2026-12-21, user, with a photo of one day and the monthly PDF): "asi se sube a la operatividad oficial. "C:\Users\Fernando\Downloads\Diciembre por mesa de entradas.pdf" y esta es la planificacion mensual, en flotantes puede haber mas de uno".
- L3 (2026-12-21): sheet conventions read from the PDF: first cell weekday initial + day + guard group (A-D); "C/" two people; "-" several people (flotantes); "Name (lao) Other" or "Name(lao)/Other" leave plus cover; "/" in Móvil 15 split shift, same name on both sides is one person; "Name20hs" own exit time; "(titular)", "(EFA)" marks; "Comuna Monte vera" is not a person. Active staff names are upper case, mostly three words, order varies: the app matches, the AI only transcribes.
- L4 (2026-12-21): checks. Full suite 1490 passed, 1 failed (known email gradient test, also failing on the base); tsc and ESLint clean. Demo DB browser: the dialog shows the prompt for the open date, a pasted chat answer with a code fence is read, 6 rows reviewed, the ambiguous name holds "Pasar al parte" until its row is removed, the day mismatch warns, and the editor receives 5 rows with their agents, units and times, unsaved. Pending: the user's answer on the "(titular)" and "(EFA)" assumption of S3.
