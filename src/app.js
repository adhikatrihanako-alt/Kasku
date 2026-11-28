import {
  CATEGORIES, formatRupiah, parseAmount, monthKey, todayISO, shiftMonth, monthLabel,
  validateTransaction, createId, filterTransactions, summarize, byCategory, dailyTotals,
  budgetStatus, monthOverMonth, toCSV, fromCSV, demoData,
} from './logic.js';
import { renderCategoryBars, renderCashflow, attachTooltip } from './charts.js';

const STORAGE_KEY = 'kasku:v1';
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- State ----------
function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (raw && Array.isArray(raw.transactions)) return { transactions: raw.transactions, budgets: raw.budgets || {} };
  } catch { /* data rusak → mulai bersih */ }
  return { transactions: [], budgets: {} };
}
const data = load();
const PAGE = 25;
const ui = { month: monthKey(todayISO()), editingId: null, limit: PAGE, filters: { query: '', type: '', category: '' } };

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    toast('Gagal menyimpan — penyimpanan browser penuh atau diblokir.');
  }
}

// ---------- Form ----------
const form = $('#txForm');
const amountInput = $('#amount');
const categorySelect = $('#category');

function currentType() {
  return form.elements.type.value;
}

function fillCategories(type, selected) {
  categorySelect.innerHTML = CATEGORIES[type].map((c) => `<option${c === selected ? ' selected' : ''}>${esc(c)}</option>`).join('');
}

function resetForm() {
  ui.editingId = null;
  form.reset();
  fillCategories('expense');
  form.elements.date.value = defaultDate();
  $('#formTitle').textContent = 'Catat transaksi';
  $('#submitBtn').textContent = 'Simpan';
  $('#cancelEdit').hidden = true;
  form.closest('.card').classList.remove('editing');
  clearErrors();
  updateAmountPreview();
}

/** Tanggal default: hari ini bila sedang melihat bulan ini, selain itu tanggal 1 bulan yang dilihat. */
function defaultDate() {
  const today = todayISO();
  return monthKey(today) === ui.month ? today : `${ui.month}-01`;
}

function clearErrors() {
  form.querySelectorAll('[data-error]').forEach((el) => (el.textContent = ''));
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
}

function updateAmountPreview() {
  const v = parseAmount(amountInput.value);
  $('#amountPreview').textContent = amountInput.value && Number.isFinite(v) && v > 0
    ? `= ${formatRupiah(v)}`
    : 'Bisa ditulis 25rb, 1,5jt, atau 150.000';
}

form.addEventListener('change', (e) => {
  if (e.target.name === 'type') fillCategories(e.target.value);
});
amountInput.addEventListener('input', updateAmountPreview);

form.addEventListener('submit', (e) => {
  e.preventDefault();
  clearErrors();
  const t = {
    type: currentType(),
    amount: parseAmount(amountInput.value),
    category: categorySelect.value,
    date: form.elements.date.value,
    note: form.elements.note.value.trim(),
  };
  const errors = validateTransaction(t);
  if (Object.keys(errors).length) {
    for (const [k, msg] of Object.entries(errors)) {
      const slot = form.querySelector(`[data-error="${k}"]`);
      if (slot) slot.textContent = msg;
      form.elements[k]?.setAttribute?.('aria-invalid', 'true');
    }
    form.querySelector('[aria-invalid=true]')?.focus();
    return;
  }

  if (ui.editingId) {
    const i = data.transactions.findIndex((x) => x.id === ui.editingId);
    if (i >= 0) data.transactions[i] = { ...data.transactions[i], ...t };
    toast('Perubahan disimpan.');
  } else {
    data.transactions.push({ ...t, id: createId(), createdAt: Date.now() });
    toast(`${t.type === 'income' ? 'Pemasukan' : 'Pengeluaran'} ${formatRupiah(t.amount)} dicatat.`);
  }
  save();
  // Pindah ke bulan transaksi agar hasilnya langsung terlihat.
  ui.month = monthKey(t.date);
  const keepType = t.type;
  resetForm();
  form.elements.type.value = keepType;
  fillCategories(keepType);
  render();
  amountInput.focus();
});

$('#cancelEdit').addEventListener('click', resetForm);

function startEdit(id) {
  const t = data.transactions.find((x) => x.id === id);
  if (!t) return;
  ui.editingId = id;
  form.elements.type.value = t.type;
  fillCategories(t.type, t.category);
  amountInput.value = new Intl.NumberFormat('id-ID').format(t.amount);
  form.elements.date.value = t.date;
  form.elements.note.value = t.note || '';
  $('#formTitle').textContent = 'Ubah transaksi';
  $('#submitBtn').textContent = 'Simpan perubahan';
  $('#cancelEdit').hidden = false;
  form.closest('.card').classList.add('editing');
  updateAmountPreview();
  form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  amountInput.focus();
}

function remove(id) {
  const i = data.transactions.findIndex((x) => x.id === id);
  if (i < 0) return;
  const [removed] = data.transactions.splice(i, 1);
  if (ui.editingId === id) resetForm();
  save();
  render();
  toast(`${removed.category} ${formatRupiah(removed.amount)} dihapus.`, 'Urungkan', () => {
    data.transactions.push(removed);
    save();
    render();
  });
}

// ---------- Render ----------
function render() {
  const monthTx = filterTransactions(data.transactions, { month: ui.month });
  const s = summarize(monthTx);

  $('#monthTitle').textContent = monthLabel(ui.month);
  $('#sumIncome').textContent = formatRupiah(s.income);
  $('#sumExpense').textContent = formatRupiah(s.expense);
  $('#sumBalance').textContent = formatRupiah(s.balance);

  const mom = monthOverMonth(data.transactions, ui.month);
  $('#momNote').innerHTML = mom === null
    ? 'Belum ada data bulan lalu'
    : `<strong>${mom >= 0 ? 'Naik' : 'Turun'} ${Math.abs(Math.round(mom * 100))}%</strong> dari bulan lalu`;

  const note = $('#balanceNote');
  if (!s.income && !s.expense) note.textContent = '';
  else if (s.balance < 0) note.innerHTML = '<strong>Pengeluaran melebihi pemasukan</strong>';
  else if (s.income) note.innerHTML = `<strong>${Math.round((s.balance / s.income) * 100)}%</strong> pemasukan masih tersisa`;
  else note.textContent = '';

  renderCashflow($('#flowChart'), dailyTotals(data.transactions, ui.month), ui.month);
  renderCategoryBars($('#catChart'), byCategory(monthTx));
  renderBudgets();
  renderHistory(monthTx);
}

function renderBudgets() {
  const list = budgetStatus(data.transactions, data.budgets, ui.month);
  const el = $('#budgetList');
  if (!list.length) {
    el.innerHTML = '<p class="empty">Belum ada anggaran. Atur batas per kategori supaya tahu kapan harus mengerem.</p>';
    return;
  }
  const label = { ok: 'Aman', near: 'Hampir habis', over: 'Terlampaui' };
  el.innerHTML = list.map((b) => `
    <div class="budget" data-level="${b.level}">
      <div class="budget-top"><span>${esc(b.category)}</span><span>${formatRupiah(b.used)} / ${formatRupiah(b.limit)}</span></div>
      <div class="meter" role="meter" aria-valuemin="0" aria-valuemax="${b.limit}" aria-valuenow="${Math.min(b.used, b.limit)}" aria-label="${esc(b.category)}">
        <i style="width:${Math.min(100, b.ratio * 100)}%"></i>
      </div>
      <div class="budget-status"><i class="dot"></i>${label[b.level]} · ${b.remaining >= 0 ? `sisa ${formatRupiah(b.remaining)}` : `lewat ${formatRupiah(-b.remaining)}`}</div>
    </div>`).join('');
}

function renderHistory(monthTx) {
  const f = ui.filters;
  const list = filterTransactions(monthTx, f);
  const el = $('#history');
  const filtering = f.query || f.type || f.category;
  $('#historyCount').textContent = monthTx.length ? `${list.length}${filtering ? ` dari ${monthTx.length}` : ''} transaksi` : '';

  const cats = [...new Set(monthTx.map((t) => t.category))].sort();
  $('#filterCategory').innerHTML = '<option value="">Semua kategori</option>' +
    cats.map((c) => `<option${c === f.category ? ' selected' : ''}>${esc(c)}</option>`).join('');

  if (!data.transactions.length) {
    el.innerHTML = `<div class="onboard">
      <p>Belum ada catatan. Mulai dari form di samping, atau lihat dulu contohnya.</p>
      <button class="btn" data-action="demo">Muat data contoh</button></div>`;
    return;
  }
  if (!monthTx.length) { el.innerHTML = `<p class="empty">Tidak ada transaksi di ${esc(monthLabel(ui.month))}.</p>`; return; }
  if (!list.length) { el.innerHTML = '<p class="empty">Tidak ada yang cocok dengan saringan.</p>'; return; }

  const shown = list.slice(0, ui.limit);
  const groups = new Map();
  for (const t of shown) (groups.get(t.date) || groups.set(t.date, []).get(t.date)).push(t);
  const dayFmt = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });

  el.innerHTML = [...groups.entries()].map(([date, items]) => {
    const net = summarize(items).balance;
    const [y, m, d] = date.split('-').map(Number);
    return `<div class="day-group">
      <h3><span>${esc(dayFmt.format(new Date(y, m - 1, d)))}</span><span>${net >= 0 ? '+' : '−'}${formatRupiah(Math.abs(net))}</span></h3>
      ${items.map((t) => `
        <div class="tx" data-type="${t.type}">
          <div class="tx-main">
            <div class="tx-cat">${esc(t.category)}</div>
            ${t.note ? `<div class="tx-note">${esc(t.note)}</div>` : ''}
          </div>
          <div class="tx-amt">${t.type === 'income' ? '+' : '−'}${formatRupiah(t.amount)}</div>
          <div class="tx-actions">
            <button data-action="edit" data-id="${t.id}" aria-label="Ubah ${esc(t.category)} ${formatRupiah(t.amount)}">Ubah</button>
            <button class="del" data-action="delete" data-id="${t.id}" aria-label="Hapus ${esc(t.category)} ${formatRupiah(t.amount)}">Hapus</button>
          </div>
        </div>`).join('')}
    </div>`;
  }).join('') + (list.length > shown.length
    ? `<button class="btn ghost more" data-action="more">Tampilkan ${Math.min(PAGE, list.length - shown.length)} lagi</button>`
    : '');
}

$('#history').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  if (btn.dataset.action === 'edit') startEdit(btn.dataset.id);
  if (btn.dataset.action === 'delete') remove(btn.dataset.id);
  if (btn.dataset.action === 'demo') loadDemo();
  if (btn.dataset.action === 'more') { ui.limit += PAGE; render(); }
});

$('#search').addEventListener('input', (e) => { ui.filters.query = e.target.value; ui.limit = PAGE; render(); });
$('#filterType').addEventListener('change', (e) => { ui.filters.type = e.target.value; ui.limit = PAGE; render(); });
$('#filterCategory').addEventListener('change', (e) => { ui.filters.category = e.target.value; ui.limit = PAGE; render(); });

function goMonth(delta) {
  ui.month = shiftMonth(ui.month, delta);
  ui.filters.category = '';
  ui.limit = PAGE;
  if (!ui.editingId) form.elements.date.value = defaultDate();
  render();
}
$('#prevMonth').addEventListener('click', () => goMonth(-1));
$('#nextMonth').addEventListener('click', () => goMonth(1));
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea, dialog')) return;
  if (e.key === 'ArrowLeft') goMonth(-1);
  if (e.key === 'ArrowRight') goMonth(1);
});

// ---------- Anggaran ----------
const budgetDialog = $('#budgetDialog');
$('#editBudgets').addEventListener('click', () => {
  $('#budgetFields').innerHTML = CATEGORIES.expense.map((c) => `
    <label>${esc(c)}
      <input name="${esc(c)}" inputmode="decimal" placeholder="—" value="${data.budgets[c] ? new Intl.NumberFormat('id-ID').format(data.budgets[c]) : ''}">
    </label>`).join('');
  budgetDialog.showModal();
});
budgetDialog.addEventListener('close', () => {
  if (budgetDialog.returnValue !== 'save') return;
  const next = {};
  for (const input of $('#budgetFields').querySelectorAll('input')) {
    const v = parseAmount(input.value);
    if (Number.isFinite(v) && v > 0) next[input.name] = v;
  }
  data.budgets = next;
  save();
  render();
  toast('Anggaran disimpan.');
});

// ---------- Impor / ekspor ----------
function download(name, text) {
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCSV() {
  if (!data.transactions.length) return toast('Belum ada transaksi untuk diekspor.');
  download(`kasku-${todayISO()}.csv`, toCSV(data.transactions));
  toast(`${data.transactions.length} transaksi diekspor.`);
}
$('#exportBtn').addEventListener('click', exportCSV);
$('#exportBtnMenu').addEventListener('click', () => { closeMenu(); exportCSV(); });
$('#importBtnMenu').addEventListener('click', () => { closeMenu(); $('#importInput').click(); });

$('#importInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) return toast('Berkas terlalu besar (maks. 5 MB).');
  try {
    const { transactions, skipped } = fromCSV(await file.text());
    if (!transactions.length) return toast('Tidak ada baris valid di berkas itu.');
    data.transactions.push(...transactions);
    save();
    ui.month = monthKey(transactions.map((t) => t.date).sort().at(-1));
    render();
    toast(`${transactions.length} transaksi diimpor${skipped ? `, ${skipped} baris dilewati` : ''}.`);
  } catch (err) {
    toast(err.message || 'Berkas CSV tidak bisa dibaca.');
  }
});

// ---------- Menu ----------
function closeMenu() { document.querySelector('.menu').open = false; }
function loadDemo() {
  const doIt = () => {
    const demo = demoData();
    data.transactions = demo.transactions;
    data.budgets = demo.budgets;
    ui.month = monthKey(todayISO());
    save();
    resetForm();
    render();
    toast('Data contoh dimuat. Hapus kapan saja lewat menu ⋯');
  };
  if (data.transactions.length && !confirm('Data contoh akan menggantikan semua catatanmu saat ini. Lanjutkan?')) return;
  doIt();
}
$('#demoBtn').addEventListener('click', () => { closeMenu(); loadDemo(); });
$('#clearBtn').addEventListener('click', () => {
  closeMenu();
  if (!data.transactions.length) return toast('Tidak ada data untuk dihapus.');
  if (!confirm(`Hapus ${data.transactions.length} transaksi dan semua anggaran? Ekspor CSV dulu bila ingin menyimpan cadangan.`)) return;
  const backup = structuredClone(data);
  data.transactions = [];
  data.budgets = {};
  save();
  resetForm();
  render();
  toast('Semua data dihapus.', 'Urungkan', () => {
    Object.assign(data, backup);
    save();
    render();
  });
});
document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) closeMenu(); });

// ---------- Toast ----------
let toastTimer;
function toast(msg, actionLabel, onAction) {
  const el = $('#toast');
  const btn = $('#toastAction');
  $('#toastMsg').textContent = msg;
  btn.hidden = !actionLabel;
  btn.textContent = actionLabel || '';
  btn.onclick = () => { el.hidden = true; onAction?.(); };
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), actionLabel ? 6000 : 3000);
}

// ---------- Mulai ----------
attachTooltip($('.content'), $('#tooltip'));
resetForm();
render();
