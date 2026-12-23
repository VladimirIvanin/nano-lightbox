export const shared = globalThis[Symbol.for('nano-lightbox.core')] ||= { sessions: new Map() };

export function isTopDialog(dialog) {
  for (const candidate of [...shared.sessions.keys()].reverse()) {
    if (candidate.open) return candidate === dialog;
  }
  return false;
}
