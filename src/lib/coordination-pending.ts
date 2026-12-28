/** Requests waiting for a coordination decision, keyed by sidebar section. */
export type PendingDecisions = { compensatorios: number; "cambios-guardia": number };

const listeners = new Set<() => void>();

/** Workspaces call this after reloading, so the sidebar counts follow each decision. */
export function announcePendingDecisionsChanged() {
  for (const listener of listeners) listener();
}

export function onPendingDecisionsChanged(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const pendingCountLabel = (count: number) =>
  `${count} ${count === 1 ? "pendiente" : "pendientes"}`;
