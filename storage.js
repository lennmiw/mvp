import { parseBackup, serializeBackup } from './ledger.js';

export const STORAGE_KEY = 'pocket-ledger.backup.v1';

export function loadEntries(storage = globalThis.localStorage) {
  const serialized = storage.getItem(STORAGE_KEY);
  if (serialized === null) return [];
  return parseBackup(serialized);
}

export function saveEntries(entries, storage = globalThis.localStorage) {
  storage.setItem(STORAGE_KEY, serializeBackup(entries));
}
