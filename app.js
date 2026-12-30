import { createEntry, entriesToCsv, filterEntries, parseBackup, serializeBackup, summarize } from './src/ledger.js';
import { loadEntries, saveEntries } from './src/storage.js';

const incomeCategories = ['工资', '奖金', '兼职', '礼金', '投资', '其他'];
const expenseCategories = ['餐饮', '交通', '购物', '居住', '医疗', '娱乐', '教育', '其他'];
const $ = (selector) => document.querySelector(selector);
const ui = {
  form: $('#entryForm'), type: $('#entryType'), typeButtons: [...document.querySelectorAll('.type-option')],
  amount: $('#amount'), category: $('#category'), date: $('#date'), note: $('#note'), error: $('#formError'),
  save: $('#saveButton'), cancel: $('#cancelEdit'), month: $('#monthFilter'), search: $('#search'),
  typeFilter: $('#typeFilter'), list: $('#entriesList'), empty: $('#emptyState'), noResults: $('#noResults'),
  income: $('#incomeTotal'), expense: $('#expenseTotal'), balance: $('#balanceTotal'), count: $('#entryCount'),
  exportJson: $('#exportJson'), importJson: $('#importJson'), exportCsv: $('#exportCsv'), file: $('#backupFile'), toast: $('#toast'),
};

let entries = [];
let editingId = null;
let toastTimer;

function todayISO() {
  const date = new Date();
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}
function monthNow() { return todayISO().slice(0, 7); }
function money(cents) {
  return new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY', minimumFractionDigits: 2 }).format(cents / 100);
}
function friendlyDate(isoDate) {
  const date = new Date(`${isoDate}T12:00:00`);
  return new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' }).format(date);
}
function notify(message) {
  ui.toast.textContent = message;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 2600);
}
function setError(message = '') {
  ui.error.textContent = message;
  ui.error.hidden = !message;
}
function setCategories(type, selected = '') {
  const options = type === 'income' ? incomeCategories : expenseCategories;
  const names = selected && !options.includes(selected) ? [...options, selected] : options;
  ui.category.replaceChildren(...names.map((name) => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    return option;
  }));
  if (names.includes(selected)) ui.category.value = selected;
}
function setType(type, selectedCategory = '') {
  ui.type.value = type;
  for (const button of ui.typeButtons) {
    const active = button.dataset.type === type;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  setCategories(type, selectedCategory);
}
function persist(nextEntries) {
  try {
    saveEntries(nextEntries);
    entries = nextEntries;
    render();
    return true;
  } catch (error) {
    notify(`保存失败：${error.message || '浏览器存储不可用'}`);
    return false;
  }
}
function makeEntryRow(entry) {
  const row = document.createElement('article');
  row.className = 'entry-row';
  row.dataset.id = entry.id;

  const symbol = document.createElement('span');
  symbol.className = `entry-symbol ${entry.type}`;
  symbol.setAttribute('aria-hidden', 'true');
  symbol.textContent = entry.type === 'income' ? '↙' : '↗';

  const main = document.createElement('div');
  main.className = 'entry-main';
  const category = document.createElement('div');
  category.className = 'entry-category';
  category.textContent = entry.category;
  const meta = document.createElement('div');
  meta.className = 'entry-meta';
  meta.textContent = `${friendlyDate(entry.date)}${entry.note ? ` · ${entry.note}` : ''}`;
  main.append(category, meta);

  const amount = document.createElement('strong');
  amount.className = `entry-amount ${entry.type}`;
  amount.textContent = `${entry.type === 'income' ? '+' : '−'}${money(entry.amountCents)}`;

  const menu = document.createElement('div');
  menu.className = 'entry-menu';
  menu.setAttribute('aria-label', '记录操作');
  for (const [action, label] of [['edit', '编辑'], ['delete', '删除']]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'entry-action';
    button.dataset.action = action;
    button.setAttribute('aria-label', `${label}${entry.category}记录`);
    button.textContent = label;
    menu.append(button);
  }
  row.append(symbol, main, amount, menu);
  return row;
}
function render() {
  const month = ui.month.value || monthNow();
  const summary = summarize(entries, month);
  ui.income.textContent = money(summary.incomeCents);
  ui.expense.textContent = money(summary.expenseCents);
  ui.balance.textContent = money(summary.balanceCents);
  ui.count.textContent = `${summary.count} 笔记录`;

  const shown = filterEntries(entries, { month, type: ui.typeFilter.value, query: ui.search.value });
  ui.list.replaceChildren(...shown.map(makeEntryRow));
  const noEntriesThisMonth = !entries.some((entry) => entry.date.startsWith(month));
  ui.empty.hidden = !noEntriesThisMonth;
  ui.noResults.hidden = noEntriesThisMonth || shown.length > 0;
}
function resetForm() {
  editingId = null;
  ui.form.reset();
  ui.date.value = todayISO();
  ui.save.innerHTML = '保存记录 <span aria-hidden="true">→</span>';
  ui.cancel.hidden = true;
  setError();
  setType('expense');
}
function beginEdit(entry) {
  editingId = entry.id;
  setType(entry.type, entry.category);
  ui.amount.value = (entry.amountCents / 100).toFixed(2);
  ui.date.value = entry.date;
  ui.note.value = entry.note;
  ui.save.textContent = '保存修改';
  ui.cancel.hidden = false;
  setError();
  ui.amount.focus();
  $('#formTitle').textContent = '编辑记录';
  $('#formTitle').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function finishEditingTitle() { $('#formTitle').textContent = '记一笔'; }
function downloadFile(name, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function initialize() {
  ui.month.value = monthNow();
  ui.date.value = todayISO();
  try {
    entries = loadEntries();
  } catch (error) {
    entries = [];
    notify(`本地数据读取失败：${error.message}`);
  }
  setCategories('expense');
  render();

  ui.typeButtons.forEach((button) => button.addEventListener('click', () => setType(button.dataset.type)));
  ui.form.addEventListener('submit', (event) => {
    event.preventDefault();
    setError();
    try {
      const entry = createEntry({
        id: editingId ?? undefined,
        type: ui.type.value,
        amount: ui.amount.value,
        category: ui.category.value,
        date: ui.date.value,
        note: ui.note.value,
      });
      const next = editingId ? entries.map((item) => item.id === editingId ? entry : item) : [entry, ...entries];
      if (persist(next)) {
        resetForm();
        finishEditingTitle();
        notify(editingId ? '记录已更新' : '已保存这笔记录');
      }
    } catch (error) {
      setError(error.message || '请检查输入内容。');
    }
  });
  ui.cancel.addEventListener('click', () => { resetForm(); finishEditingTitle(); });
  ui.month.addEventListener('change', render);
  ui.search.addEventListener('input', render);
  ui.typeFilter.addEventListener('change', render);

  ui.list.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const row = button.closest('.entry-row');
    const entry = entries.find((item) => item.id === row?.dataset.id);
    if (!entry) return;
    if (button.dataset.action === 'edit') beginEdit(entry);
    if (button.dataset.action === 'delete' && confirm(`删除这笔「${entry.category}」记录？`)) {
      if (persist(entries.filter((item) => item.id !== entry.id))) notify('记录已删除');
    }
  });

  ui.exportJson.addEventListener('click', () => {
    downloadFile(`pocket-ledger-${todayISO()}.json`, serializeBackup(entries), 'application/json;charset=utf-8');
    notify('备份文件已导出');
  });
  ui.exportCsv.addEventListener('click', () => {
    downloadFile(`pocket-ledger-${todayISO()}.csv`, `\uFEFF${entriesToCsv(entries)}`, 'text/csv;charset=utf-8');
    notify('CSV 已导出');
  });
  ui.importJson.addEventListener('click', () => ui.file.click());
  ui.file.addEventListener('change', async () => {
    const file = ui.file.files?.[0];
    if (!file) return;
    try {
      const imported = parseBackup(await file.text());
      if (!confirm(`备份中有 ${imported.length} 笔记录。导入会替换当前设备的全部记录，继续吗？`)) return;
      if (persist(imported)) notify(`已导入 ${imported.length} 笔记录`);
    } catch (error) {
      notify(`导入失败：${error.message}`);
    } finally {
      ui.file.value = '';
    }
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(() => {}));
  }
}

initialize();
