// Logika murni Kasku — tanpa DOM, sehingga bisa diuji dengan `node --test`.

export const CATEGORIES = {
  expense: ['Makan & Minum', 'Transportasi', 'Belanja', 'Tagihan', 'Hiburan', 'Kesehatan', 'Pendidikan', 'Lainnya'],
  income: ['Gaji', 'Freelance', 'Uang Saku', 'Hadiah', 'Lainnya'],
};

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

export function formatRupiah(n) {
  return rupiah.format(Math.round(n)).replace(/ /g, ' ');
}

/** Ringkas: 1.250.000 -> "1,3 jt", 45.000 -> "45 rb". Untuk label sumbu. */
export function formatShort(n) {
  const a = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (a >= 1e9) return sign + trim(a / 1e9) + ' M';
  if (a >= 1e6) return sign + trim(a / 1e6) + ' jt';
  if (a >= 1e3) return sign + trim(a / 1e3) + ' rb';
  return sign + String(Math.round(a));
}
const trim = (x) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toString().replace('.', ',');

/**
 * Mengubah input pengguna menjadi angka rupiah.
 * Menerima "50000", "50.000", "Rp 50.000", "25rb", "25 ribu", "1,5jt", "2 juta".
 * Mengembalikan NaN bila tidak valid.
 */
export function parseAmount(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? input : NaN;
  if (typeof input !== 'string') return NaN;
  const s = input.trim().toLowerCase().replace(/^rp\.?\s*/, '');
  const m = s.match(/^([\d.,]+)\s*(rb|ribu|k|jt|juta|m|miliar)?$/);
  if (!m) return NaN;
  let [, num, unit] = m;
  let value;
  if (unit) {
    // Dengan satuan, koma/titik terakhir dianggap desimal: "1,5jt" / "1.5jt".
    value = Number(num.replace(',', '.'));
  } else {
    // Tanpa satuan, titik & koma adalah pemisah ribuan gaya Indonesia.
    value = Number(num.replace(/[.,]/g, ''));
  }
  if (!Number.isFinite(value)) return NaN;
  const mult = { rb: 1e3, ribu: 1e3, k: 1e3, jt: 1e6, juta: 1e6, m: 1e9, miliar: 1e9 }[unit] ?? 1;
  return Math.round(value * mult);
}

export function monthKey(date) {
  return String(date).slice(0, 7);
}

export function todayISO(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
}

export function daysInMonth(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function validateTransaction(t) {
  const errors = {};
  if (t.type !== 'income' && t.type !== 'expense') errors.type = 'Pilih pemasukan atau pengeluaran.';
  if (!(Number.isFinite(t.amount) && t.amount > 0)) errors.amount = 'Masukkan jumlah lebih dari 0, mis. 25000 atau 25rb.';
  else if (t.amount > 1e12) errors.amount = 'Jumlahnya terlalu besar.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date || '') || Number.isNaN(Date.parse(t.date))) errors.date = 'Tanggal tidak valid.';
  if (t.type && CATEGORIES[t.type] && !CATEGORIES[t.type].includes(t.category)) errors.category = 'Pilih kategori.';
  if ((t.note || '').length > 120) errors.note = 'Catatan maksimal 120 karakter.';
  return errors;
}

export function createId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function filterTransactions(txs, { month, type, category, query } = {}) {
  const q = (query || '').trim().toLowerCase();
  return txs
    .filter((t) => !month || monthKey(t.date) === month)
    .filter((t) => !type || t.type === type)
    .filter((t) => !category || t.category === category)
    .filter((t) => !q || (t.note || '').toLowerCase().includes(q) || t.category.toLowerCase().includes(q))
    .sort((a, b) => (a.date === b.date ? (b.createdAt || 0) - (a.createdAt || 0) : a.date < b.date ? 1 : -1));
}

export function summarize(txs) {
  let income = 0;
  let expense = 0;
  for (const t of txs) {
    if (t.type === 'income') income += t.amount;
    else expense += t.amount;
  }
  return { income, expense, balance: income - expense };
}

/** Pengeluaran per kategori, terbesar dulu. */
export function byCategory(txs, type = 'expense') {
  const map = new Map();
  for (const t of txs) if (t.type === type) map.set(t.category, (map.get(t.category) || 0) + t.amount);
  const total = [...map.values()].reduce((a, b) => a + b, 0);
  return [...map.entries()]
    .map(([category, amount]) => ({ category, amount, share: total ? amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

/** Total harian dalam satu bulan: [{ day, income, expense }] sepanjang jumlah hari. */
export function dailyTotals(txs, month) {
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => ({ day: i + 1, income: 0, expense: 0 }));
  for (const t of txs) {
    if (monthKey(t.date) !== month) continue;
    const d = days[Number(t.date.slice(8, 10)) - 1];
    if (d) d[t.type] += t.amount;
  }
  return days;
}

/** Status anggaran per kategori untuk bulan tertentu. */
export function budgetStatus(txs, budgets, month) {
  const spent = new Map(byCategory(filterTransactions(txs, { month }), 'expense').map((c) => [c.category, c.amount]));
  return Object.entries(budgets)
    .filter(([, limit]) => limit > 0)
    .map(([category, limit]) => {
      const used = spent.get(category) || 0;
      const ratio = used / limit;
      const level = ratio > 1 ? 'over' : ratio >= 0.8 ? 'near' : 'ok';
      return { category, limit, used, ratio, level, remaining: limit - used };
    })
    .sort((a, b) => b.ratio - a.ratio);
}

/** Perbandingan pengeluaran dengan bulan sebelumnya, dalam rasio (0.12 = naik 12%). */
export function monthOverMonth(txs, month) {
  const now = summarize(filterTransactions(txs, { month })).expense;
  const prev = summarize(filterTransactions(txs, { month: shiftMonth(month, -1) })).expense;
  if (!prev) return null;
  return (now - prev) / prev;
}

// ---------- CSV ----------

const CSV_HEADER = ['tanggal', 'jenis', 'kategori', 'jumlah', 'catatan'];

function csvCell(v) {
  const s = String(v ?? '');
  // Cegah CSV/formula injection saat dibuka di Excel/Sheets.
  const safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCSV(txs) {
  const rows = [...txs]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((t) => [t.date, t.type === 'income' ? 'pemasukan' : 'pengeluaran', t.category, t.amount, t.note || '']);
  return [CSV_HEADER, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
}

function parseCSVRows(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Mengembalikan { transactions, skipped } — baris yang tidak valid dilewati, bukan menggagalkan semuanya. */
export function fromCSV(text) {
  const rows = parseCSVRows(text.replace(/^﻿/, ''));
  if (!rows.length) return { transactions: [], skipped: 0 };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = Object.fromEntries(CSV_HEADER.map((h) => [h, header.indexOf(h)]));
  if (idx.tanggal < 0 || idx.jumlah < 0 || idx.jenis < 0) throw new Error('Header CSV harus memuat: tanggal, jenis, kategori, jumlah, catatan.');
  const transactions = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const jenis = (r[idx.jenis] || '').trim().toLowerCase();
    const type = jenis.startsWith('pemasukan') || jenis === 'income' ? 'income' : jenis.startsWith('pengeluaran') || jenis === 'expense' ? 'expense' : null;
    let note = idx.catatan >= 0 ? (r[idx.catatan] || '').trim() : '';
    if (note.startsWith("'")) note = note.slice(1);
    let category = idx.kategori >= 0 ? (r[idx.kategori] || '').trim() : '';
    if (type && !CATEGORIES[type].includes(category)) category = 'Lainnya';
    const t = { type, category, amount: parseAmount(r[idx.jumlah] || ''), date: (r[idx.tanggal] || '').trim(), note };
    if (Object.keys(validateTransaction(t)).length) { skipped++; continue; }
    transactions.push({ ...t, id: createId(), createdAt: Date.now() });
  }
  return { transactions, skipped };
}

// ---------- Data contoh ----------

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Data contoh tiga bulan terakhir — deterministik agar tampilan demo selalu sama. */
export function demoData(today = new Date()) {
  const rand = mulberry32(20261128);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const between = (a, b, step = 500) => Math.round((a + rand() * (b - a)) / step) * step;
  const thisMonth = monthKey(todayISO(today));
  const txs = [];
  const add = (date, type, category, amount, note) =>
    txs.push({ id: createId() + txs.length, createdAt: txs.length, date, type, category, amount, note });

  for (let back = 2; back >= 0; back--) {
    const mk = shiftMonth(thisMonth, -back);
    const lastDay = back === 0 ? today.getDate() : daysInMonth(mk);
    const d = (n) => `${mk}-${String(n).padStart(2, '0')}`;
    add(d(1), 'income', 'Uang Saku', 2500000, 'Kiriman bulanan');
    if (lastDay >= 5) add(d(5), 'expense', 'Tagihan', 750000, 'Sewa kos');
    if (lastDay >= 7) add(d(7), 'expense', 'Tagihan', 120000, 'Paket data');
    if (lastDay >= 12) add(d(12), 'income', 'Freelance', between(600000, 1500000, 50000), pick(['Desain poster UKM', 'Input data survei', 'Landing page UMKM']));
    if (back === 1 && lastDay >= 20) add(d(20), 'expense', 'Pendidikan', 185000, 'Kursus online');
    for (let day = 1; day <= lastDay; day++) {
      if (rand() < 0.85) add(d(day), 'expense', 'Makan & Minum', between(15000, 45000), pick(['Makan siang', 'Nasi padang', 'Kopi', 'Warteg', 'Bakso']));
      if (rand() < 0.45) add(d(day), 'expense', 'Transportasi', between(8000, 30000), pick(['Ojol ke kampus', 'Bensin', 'KRL']));
      if (rand() < 0.08) add(d(day), 'expense', 'Belanja', between(50000, 250000, 5000), pick(['Kebutuhan kos', 'Sabun & sampo', 'Kaos']));
      if (rand() < 0.06) add(d(day), 'expense', 'Hiburan', between(35000, 90000, 5000), pick(['Nonton', 'Langganan musik', 'Main bareng']));
      if (rand() < 0.03) add(d(day), 'expense', 'Kesehatan', between(20000, 80000, 5000), 'Obat');
    }
  }
  const budgets = { 'Makan & Minum': 900000, Transportasi: 350000, Belanja: 500000, Hiburan: 200000, Tagihan: 900000 };
  return { transactions: txs, budgets };
}
