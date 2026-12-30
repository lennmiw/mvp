import { loadEntries, saveEntries } from '../src/storage.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toCents,
  createEntry,
  summarize,
  filterEntries,
  serializeBackup,
  parseBackup,
  entriesToCsv,
} from '../src/ledger.js';

test('toCents parses decimal amounts without floating point drift', () => {
  assert.equal(toCents('12.30'), 1230);
  assert.equal(toCents('0.01'), 1);
  assert.equal(toCents('8'), 800);
});

test('toCents rejects zero, negative, malformed, and over-precision amounts', () => {
  for (const value of ['0', '-1.00', 'abc', '1.001', '']) {
    assert.throws(() => toCents(value));
  }
});

test('createEntry normalizes valid income and expense entries', () => {
  const entry = createEntry({ type: 'expense', amount: '18.50', category: 'Food', date: '2026-12-29', note: 'Lunch' });
  assert.equal(entry.type, 'expense');
  assert.equal(entry.amountCents, 1850);
  assert.equal(entry.category, 'Food');
  assert.equal(entry.date, '2026-12-29');
  assert.equal(entry.note, 'Lunch');
  assert.ok(entry.id);
});

test('summarize totals income, expenses, and balance for a month', () => {
  const entries = [
    { id: 'a', type: 'income', amountCents: 250000, category: 'Salary', date: '2026-12-01', note: '' },
    { id: 'b', type: 'expense', amountCents: 3299, category: 'Food', date: '2026-12-02', note: '' },
    { id: 'c', type: 'expense', amountCents: 1000, category: 'Transit', date: '2026-11-30', note: '' },
  ];
  assert.deepEqual(summarize(entries, '2026-12'), { incomeCents: 250000, expenseCents: 3299, balanceCents: 246701, count: 2 });
});

test('filterEntries filters by month, type, and case-insensitive text', () => {
  const entries = [
    { id: 'a', type: 'income', amountCents: 100, category: 'Salary', date: '2026-12-01', note: 'December pay' },
    { id: 'b', type: 'expense', amountCents: 200, category: 'Food', date: '2026-12-02', note: 'Lunch' },
    { id: 'c', type: 'expense', amountCents: 300, category: 'Food', date: '2026-11-02', note: 'Lunch' },
  ];
  assert.deepEqual(filterEntries(entries, { month: '2026-12', type: 'expense', query: 'lunch' }).map((e) => e.id), ['b']);
});

test('backup serialization round-trips valid entries and rejects invalid data', () => {
  const entries = [createEntry({ type: 'income', amount: '42.10', category: 'Other', date: '2026-12-29' })];
  const decoded = parseBackup(serializeBackup(entries));
  assert.deepEqual(decoded, entries);
  assert.throws(() => parseBackup('{"schemaVersion":99,"entries":[]}'));
  assert.throws(() => parseBackup('{bad json'));
});

test('CSV export quotes commas, quotes, and newlines safely', () => {
  const csv = entriesToCsv([{ id: 'a', type: 'expense', amountCents: 123, category: 'Food, drink', date: '2026-12-29', note: 'He said "hi"\nagain' }]);
  assert.match(csv, /"Food, drink"/);
  assert.match(csv, /"He said ""hi""\nagain"/);
  assert.match(csv, /-1\.23/);
});

test('local storage saves and reloads entries through a versioned backup envelope', () => {
  const memory = new Map();
  const storage = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  const entries = [createEntry({ id: 'stored', type: 'income', amount: '100', category: 'Salary', date: '2026-12-01' })];
  saveEntries(entries, storage);
  assert.deepEqual(loadEntries(storage), entries);
});

test('local storage surfaces corrupted data rather than silently erasing it', () => {
  const storage = { getItem: () => 'not a backup', setItem: () => {} };
  assert.throws(() => loadEntries(storage), /valid JSON/);
});
