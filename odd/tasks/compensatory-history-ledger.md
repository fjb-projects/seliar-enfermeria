# Compensatory history as a ledger

Objective: turn the Historial tab (/coordinacion/compensatorios) into a ledger with a running balance and apply the 5 critique fixes. Branch: feat/compensatory-monthly-import. Delivery: ask-on-risk. Runner: vitest.

## Specs

- S1 (P0, harden): an action error must not hide the history. Critique: "Un error al revertir oculta todo el historial, incluido el botón de reintento" — split load error from action error, show the action error inside the row form next to "Reintentar"; hide "Revertir" when the agent is inactive.
- S2 (P1, clarify): the period reason must not show as raw JSON. Critique: "El motivo del período se muestra como JSON crudo" — render it with `CompensatoryReasonText` on screen, readable detail in the CSV and in the profile audit.
- S3 (P1, layout): the history must explain the balance. Critique: "Una columna «Saldo resultante», alineada a la derecha, con signo" and "Una línea arriba de la lista: «Suma del filtro: +8 h · coincide con el saldo»"; colour impact by credit/debit. User decision: "Libro mayor" — "Tabla densa: fecha, concepto, impacto con signo y saldo corrido. El detalle se abre por fila."
- S4 (P2, clarify): no repeated figures or mixed units. Critique: remove the minute figures, hours everywhere, "Snapshot neto" -> "Neto del período", dates as 31/01/2026; "Actor" -> "Registrado por"; own empty state when no filters; "Descargar CSV filtrado" only when filtered.
- S5 (P2, polish): "Revertir" with a quiet destructive style (ghost, red, undo icon), "Revertido" label on reversed rows, focus moves to the reason when the form opens, CSV button 44 px.

## Tasks

- [x] T1 S1-S5 view model: separate reason, period reversals as their own ledger rows, balance after, hours/dates formatting, readable CSV — inline
- [x] T2 S1-S5 panel: ledger table, filter total, inline action errors, reload, destructive style, readable audit — inline

## Log

- L1 (2026-12-02) User: "correlos vos o no podes ?" — after choosing scope "Todo" and form "Libro mayor" for the critique of the Historial tab (`.impeccable/critique/2026-12-02T14-30-48Z__src-components-compensatoryhistorypanel-tsx.md`).
- L2 Route: inline (one panel + its view model; no writer trigger). Shared `ui/button.tsx` outline indigo left untouched: it styles every outline button in the app.
- L3 RED: view 6 failing (period+reversal one row, no formatters); panel 7 failing (no ledger, raw JSON, action error hid list). GREEN: 16/16 in compensatory-history-view.test.ts + CompensatoryHistoryPanel.test.tsx. Lint: 2 pre-existing (csvCell control regex, refreshParentAfterConfirmedWrite export). Behaviour change by design: a reversed period now shows as two ledger rows (record + reversal) instead of one row with impact 0; CSV columns are now readable hours, not minutes.
- L4 Not verified visually: the page needs an admin login and no browser automation is available in this session.
- L5 Full suite: 1278 passed, 1 failed (compensatory-email-template, pre-existing on the base). Typecheck clean. Risk: none.
- L6 (2026-12-02) User: "me gustaría reducir un poco el Height Veo mucho padding desperdiciando espacio ... una row completa únicamente para el CTA de gestionar horas ... el historial con el select abierto más el tipo abierto ... compactado". Done: balance card in one row with Gestionar horas, Disponible emphasised; header holds title+summary, filters, CSV in one band; expand-all in the table header; rows h-9 aligned middle; Exportar/Herramientas in the top toolbar on desktop (bottom row kept on mobile ≤620px).
