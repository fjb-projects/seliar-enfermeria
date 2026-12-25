# Replacement hours
Hours each reemplazante can cover, apart from the compensatory balance. Branch: `feat/replacement-hours` (from main). Delivery: ask-on-risk. Runner: `npx vitest run`, `npx tsc --noEmit`.

## Specs

- **S1 Causales.** "Poder anotar qué causal tiene, por quién está cubriendo, por cuántos días. Eso podría ser un único Espacio de texto para agregar y la cantidad de horas". For every reemplazante: "los reemplazantes todos van firmando causales".
- **S2 Discount.** "lo único que descuenta es cuando se confirma el parte diario". Only guards discount; trips and events never do. Guards count from 2027-01-01 (approved).
- **S3 Balance.** "se tiene que poder el saldo negativo". One balance per agent; manual adjustments in both directions ("los vamos acomodando a medida a cada uno"). Nothing blocks the roster.
- **S4 Directory.** "poder filtrar por reemplazantes y poder ver la cantidad de horas que tiene para cubrir a otra persona". Those with E. come first: "los que tienen E tienen más prioridad".
- **S5 Agent detail.** "ver la cantidad de horas que tuvo y cuándo fue la última vez que trabajó", "cuándo trabajan, qué cantidad de horas, en qué móvil".
- **S6 Compensatory untouched.** "calcular el compensatorias a todos con el mismo criterio". The current calculation stays as it is.
- **S7 Public lists.** "tienen que estar operativos y además deben ser del móvil ... En vez del OR tiene que ser AND".
- Assumptions: administrators only; a wrong entry is voided with a reason and loaded again; the E. number is shown but not used to rank.

## Tasks

- [x] T1 (S7) inline: commit 54ec328. RED 6 failing; GREEN full suite. Risk: none.
- [x] T2 (S1-S3) inline: table `replacement_hours_entry` (additive migration 0043) and service. Worked hours are read from the confirmed rosters, never stored. Risk: none.
- [x] T3 (S4, S5) inline: directory filter and "Reemplazos" tab. Risk: none.

## Log

- L1 (2026-12-23, original request, abridged to its rules): "Es la carga de cantidad de horas a los reemplazantes ... si esas personas se van agregando a la parte diaria, se les tendría que ir descontando esa cantidad de horas ... tener historial de los reemplazantes: de la cantidad de horas que van haciendo, si tienen horas a favor u horas en contra, cuándo trabajan, qué cantidad de horas, en qué móvil".
- L2 (2026-12-23): the user approved the plan ("Ok"), local only, nothing published.
- L3 (2026-12-23): 1604 tests, typecheck and build pass. Migrations 0000-0043 and the store ran on a throwaway PostgreSQL. RED was not observed for T2 and T3: their tests were written together with the modules. Pending: a look in the browser and applying 0043 to the real databases.
