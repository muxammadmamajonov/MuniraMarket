/**
 * Whether the server can be reached, learnt from the app's own requests: one that gets no answer at
 * all means offline, any answer (an error too) means online.
 */
let online = true;
const listeners = new Set<() => void>();

export function isOnline(): boolean {
  return online;
}

export function reportConnection(reached: boolean): void {
  if (reached === online) return;
  online = reached;
  for (const listener of listeners) listener();
}

export function subscribeConnection(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
