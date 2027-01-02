# Daily roster on phones

Branch `feat/roster-confirm-availability` · delivery `ask-on-risk` · tests: `npx vitest run`. Route: inline.

## Specs

- S1 Header on phones: title and notices share a row; date, arrows and "Mañana" share a row; the four tabs fit one row (`Día`, `Mes`, `Cierre`, `Feriados`).
- S2 On narrow widths each complete agent row is folded to name, unit, schedule and hours, and opens to edit. New or incomplete rows, and the row named by a save error, are open. The approved compensatory warning stays visible.
- S3 The day's actions sit two per row; on phones the add and save buttons stay fixed above the bottom navigation.
- S4 Wide layouts look and behave as before.

- S5 On phones the compensatory workspace sits on a solid card, the pending title carries its count and the request button ("Cargar") on one row, and export and tools share a row. Wide layouts keep their labels and helper text.

- S6 Agents directory: on narrow containers the filters fold behind a "Filtrar" button with a count, applied filters show as removable chips, and the list sits on a solid card. Wide layouts keep the filters in the row.
- S7 Agents directory, all widths: "situación de revista" replaces the compensatory balance; hours stay only while filtering replacements, labelled "para cubrir". The row chevron replaces "Ver agente".

Out of scope: the "Navegación" button.

## Tasks

- T1 (S1, S4) header and tabs — done, 7dadff1
- T2 (S2, S4) folded rows — done, 7dadff1
- T3 (S3, S4) actions and fixed footer — done, 7dadff1
- T4 (S5) compensatory view — done, 70c9e05
- T5 (S6, S7) agents directory — done, 248254b

## Log

- L1 2027-01-02: "Estoy mirando la vista de Mobile de parte diaria además de mirar la vista de compensatorio en Mobile Te paso las dos capturas podés analizarlo con /impeccable y sugerir margen de mejora pero como que tiene un poco de slope como que está todo apilado no sé si todo pero muchas cosas apiladas y a la izquierda y siento que se desaprovecha espacio reordenando las cosas"
- L2 2027-01-02: "Parte diario" (answer to the proposed wireframes: which view first).
- L3 2027-01-02: RED 2 failed (folded rows, notices markup); GREEN 1780 passed, tsc and eslint clean. Checked at 375 px and desktop on a temporary harness with invented data; not with a signed-in session. Next: push and pull request on the user's word.
- L4 2027-01-02: "Procedí con compensatorios aplican a una serie de cambios similares a parte de diario"
- L5 2027-01-02: RED 1 failed (title row); GREEN 1781 passed, tsc clean; eslint adds no errors to the formatting ones the compensatory files already had. Checked at 375 px and desktop on a temporary harness with invented data.
- L6 2027-01-02: "Esa cantidad de horas o esas horas no me interesaría mostrarlas en agentes [...]"
- L7 2027-01-02: "sí, implementalo así con la situación de revista"
- L8 2027-01-02: RED 3 failed; GREEN 1784 passed, tsc clean, eslint 0 errors. Checked at 375 px and desktop on a temporary harness with invented data.
