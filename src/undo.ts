import { deleteTransaction, restoreTransaction, snapshotTransaction, type TxSnapshot } from './db';

// Holds one pending delete for a few seconds so it can be undone. Pure logic; the UI lives in undo-ui.tsx.
const UNDO_WINDOW_MS = 5000;

export type PendingUndo = { id: string; label: string; snapshot: TxSnapshot };

let current: PendingUndo | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const getPendingUndo = () => current;

export function subscribeUndo(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissUndo() {
  if (timer) clearTimeout(timer);
  timer = null;
  current = null;
  emit();
}

// Deletes a transaction and keeps enough state to put it back. A newer delete replaces the pending undo.
export function deleteWithUndo(id: string, label: string) {
  const snapshot = snapshotTransaction(id);
  deleteTransaction(id);
  current = { id, label, snapshot };
  if (timer) clearTimeout(timer);
  timer = setTimeout(dismissUndo, UNDO_WINDOW_MS);
  emit();
}

export function undoDelete() {
  if (!current) return;
  const { snapshot } = current;
  dismissUndo();
  restoreTransaction(snapshot);
}
