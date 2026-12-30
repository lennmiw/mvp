const BACKUP_SCHEMA_VERSION = 1;
const VALID_TYPES = new Set(['income', 'expense']);

export function toCents(value) {
  const text = String(value ?? '').trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new Error('Enter a positive amount with up to two decimal places.');
  const whole = Number(match[1]);
  const fractional = Number((match[2] ?? '').padEnd(2, '0'));
  const cents = whole * 100 + fractional;
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new Error('Amount must be greater than zero and within the supported range.');
  return cents;
}

function isValidDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `entry-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createEntry({ type, amount, category, date, note = '', id = makeId() }) {
  if (!VALID_TYPES.has(type)) throw new Error('Type must be income or expense.');
  const cleanCategory = String(category ?? '').trim();
  if (!cleanCategory || cleanCategory.length > 40) throw new Error('Category is required and must be at most 40 characters.');
  if (!isValidDate(date)) throw new Error('Date must be a valid calendar date.');
  const cleanNote = String(note ?? '').trim();
  if (cleanNote.length > 300) throw new Error('Note must be at most 300 characters.');
  const cleanId = String(id ?? '').trim();
  if (!cleanId) throw new Error('Entry id is required.');
  return {
    id: cleanId,
    type,
    amountCents: toCents(amount),
    category: cleanCategory,
    date,
    note: cleanNote,
  };
}

function validateStoredEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('Backup contains an invalid entry.');
  if (!VALID_TYPES.has(entry.type)) throw new Error('Backup contains an invalid entry type.');
  if (!Number.isSafeInteger(entry.amountCents) || entry.amountCents <= 0) throw new Error('Backup contains an invalid amount.');
  if (!isValidDate(entry.date)) throw new Error('Backup contains an invalid date.');
  const category = String(entry.category ?? '').trim();
  if (!category || category.length > 40) throw new Error('Backup contains an invalid category.');
  const note = String(entry.note ?? '').trim();
  const id = String(entry.id ?? '').trim();
  if (!id || note.length > 300) throw new Error('Backup contains invalid entry details.');
  return { id, type: entry.type, amountCents: entry.amountCents, category, date: entry.date, note };
}

export function summarize(entries, month) {
  const result = { incomeCents: 0, expenseCents: 0, balanceCents: 0, count: 0 };
  for (const entry of entries) {
    if (!entry.date.startsWith(month)) continue;
    result.count += 1;
    if (entry.type === 'income') result.incomeCents += entry.amountCents;
    else if (entry.type === 'expense') result.expenseCents += entry.amountCents;
  }
  result.balanceCents = result.incomeCents - result.expenseCents;
  return result;
}

export function filterEntries(entries, { month = '', type = 'all', query = '' } = {}) {
  const needle = String(query).trim().toLocaleLowerCase();
  return entries
    .filter((entry) => !month || entry.date.startsWith(month))
    .filter((entry) => type === 'all' || entry.type === type)
    .filter((entry) => !needle || `${entry.category} ${entry.note}`.toLocaleLowerCase().includes(needle))
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

export function serializeBackup(entries, exportedAt = new Date().toISOString()) {
  const normalized = entries.map(validateStoredEntry);
  const ids = new Set(normalized.map((entry) => entry.id));
  if (ids.size !== normalized.length) throw new Error('Backup entries must have unique ids.');
  return JSON.stringify({ schemaVersion: BACKUP_SCHEMA_VERSION, exportedAt, entries: normalized }, null, 2);
}

export function parseBackup(serialized) {
  let data;
  try {
    data = JSON.parse(serialized);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  if (!data || data.schemaVersion !== BACKUP_SCHEMA_VERSION || !Array.isArray(data.entries)) {
    throw new Error('Unsupported backup format.');
  }
  const entries = data.entries.map(validateStoredEntry);
  const ids = new Set(entries.map((entry) => entry.id));
  if (ids.size !== entries.length) throw new Error('Backup contains duplicate entry ids.');
  return entries;
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function entriesToCsv(entries) {
  const rows = [['date', 'type', 'category', 'amount', 'note']];
  for (const entry of entries) {
    const signedAmount = (entry.amountCents / 100 * (entry.type === 'expense' ? -1 : 1)).toFixed(2);
    rows.push([entry.date, entry.type, entry.category, signedAmount, entry.note]);
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}
