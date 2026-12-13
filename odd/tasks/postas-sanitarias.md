# Health-post directory
Objective: expose approved entrance locations for existing EFA bases, starting from local origin/main (405861a).
Branch: feat/postas-sanitarias. Delivery: single-pr strategy for one coherent feature; no remote delivery. Runner: npm test (Vitest), npm run typecheck, npm run build.

## Specs

- S1. "Okay vamos a hacerlo así." Keep the approved secondary Postas sanitarias row between Tu guardia and Gestiones, plus a signed-in shortcut to the same public directory.
- S2. "si, son Las mismas, ¿qué propones?" Reuse existing EFA base identities. "Y directamente, pongamos unos campos opcionales en la misma tabla para dirección, coordenadas y agregamos en la view pública los botones de "como llegar" de Google maps, armando la URL para usar el mapa de Google para llegar". Add optional address and paired coordinates directly on efa_base. Edit them from Coordinación EFA → Bases.
- S3. "para poder compartir" and "para que queden guardadas": an administrator can save a draft or explicitly publish its location. Public list and shareable detail show only active bases with a published location; they expose only public fields, a derived directions link, and a share action. Show the saved address as visible text; if coordinates are absent, the address remains and the directions button is hidden. Do not populate real locations or touch an external database.
- S4. "Quiero que hagas desde origin/main los cambios" Use the local origin/main reference in a separate worktree, preserving existing work. No remote operation is requested.

## Tasks

- [ ] T1 · S1, S4 · inline · Restore the tested navigation and public shell on the new baseline.
- [ ] T2 · S2–S3 · inline, dependent on directory shell; one independent verifier for the admin/public boundary · Persist and publish locations through the existing catalog and render a shareable public detail. Risk: item 2 (admin write authorization and anonymous publication boundary); item 4 (concurrent location edits).

## Log

- L1: Que hace falta en la implementación? Quiero que hagas desde origin/main los cambios
- L2: Local origin/main resolves to 405861a; the existing working tree has unrelated and previously tested directory shell changes. Created a separate local worktree without fetching.
- L3: Forecast: about 500–650 authored lines excluding generated migration snapshots and router tree, across the navigable shell and the persistence/publication behavior. Single feature branch; split commits by work unit, not by file type.
- L4: The earlier request was clarified as read-only and paused. The user later selected same-table optional fields and added verbatim: Sí además vamos a dejar por las dudas la demostrar la dirección la dirección cargada para tener las dos cosas la dirección y el botón de cómo llegar
- L5: In response to explicit confirmation to implement on feat/postas-sanitarias, the user authorized with: Ok
