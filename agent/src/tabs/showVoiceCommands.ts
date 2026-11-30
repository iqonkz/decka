/** T38.2: the voice command "what can you do" asks for the list; it may not be on screen yet. */
let wanted = false;
const listeners = new Set<() => void>();

export function showVoiceCommands(): void {
  wanted = true;
  for (const listener of listeners) {
    wanted = false;
    listener();
  }
}

/** Calls `show` for a request made now or before the list appeared; returns the way to stop listening. */
export function onShowVoiceCommands(show: () => void): () => void {
  listeners.add(show);
  if (wanted) {
    wanted = false;
    show();
  }
  return () => void listeners.delete(show);
}
