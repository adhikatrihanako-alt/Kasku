import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseAmount, formatRupiah, formatShort, shiftMonth, daysInMonth, validateTransaction,
  filterTransactions, summarize, byCategory, dailyTotals, budgetStatus, monthOverMonth,
  toCSV, fromCSV, demoData,
} from '../src/logic.js';

const tx = (date, type, category, amount, note = '') => ({ id: date + amount + category, date, type, category, amount, note });

test('parseAmount memahami format rupiah sehari-hari', () => {
  assert.equal(parseAmount('50000'), 50000);
  assert.equal(parseAmount('50.000'), 50000);
  assert.equal(parseAmount('Rp 1.250.000'), 1250000);
  assert.equal(parseAmount('25rb'), 25000);
  assert.equal(parseAmount('25 ribu'), 25000);
  assert.equal(parseAmount('1,5jt'), 1500000);
  assert.equal(parseAmount('2 juta'), 2000000);
  assert.equal(parseAmount('12k'), 12000);
  assert.ok(Number.isNaN(parseAmount('')));
  assert.ok(Number.isNaN(parseAmount('abc')));
  assert.ok(Number.isNaN(parseAmount('-5000')));
});

test('formatRupiah dan formatShort', () => {
  assert.equal(formatRupiah(1250000), 'Rp 1.250.000');
  assert.equal(formatShort(1250000), '1,3 jt');
  assert.equal(formatShort(45000), '45 rb');
  assert.equal(formatShort(-200000), '−200 rb');
  assert.equal(formatShort(0), '0');
});

test('aritmetika bulan melewati pergantian tahun', () => {
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(daysInMonth('2028-02'), 29);
  assert.equal(daysInMonth('2026-02'), 28);
});

test('validateTransaction menolak input yang salah', () => {
  assert.deepEqual(validateTransaction({ type: 'expense', amount: 10000, category: 'Transportasi', date: '2026-11-02' }), {});
  const e = validateTransaction({ type: 'expense', amount: 0, category: 'Gaji', date: 'kemarin' });
  assert.ok(e.amount && e.category && e.date);
});

const sample = [
  tx('2026-10-28', 'expense', 'Makan & Minum', 100000),
  tx('2026-11-01', 'income', 'Uang Saku', 2000000, 'Kiriman'),
  tx('2026-11-01', 'expense', 'Makan & Minum', 30000, 'Nasi padang'),
  tx('2026-11-03', 'expense', 'Transportasi', 20000, 'Ojol'),
  tx('2026-11-03', 'expense', 'Makan & Minum', 50000, 'Kopi'),
];

test('filter, ringkasan, dan pengelompokan per kategori', () => {
  const nov = filterTransactions(sample, { month: '2026-11' });
  assert.equal(nov.length, 4);
  assert.equal(nov[0].date, '2026-11-03', 'terbaru dulu');
  assert.deepEqual(summarize(nov), { income: 2000000, expense: 100000, balance: 1900000 });
  assert.equal(filterTransactions(nov, { query: 'padang' }).length, 1);
  assert.equal(filterTransactions(nov, { type: 'income' }).length, 1);

  const cats = byCategory(nov);
  assert.equal(cats[0].category, 'Makan & Minum');
  assert.equal(cats[0].amount, 80000);
  assert.equal(cats[0].share, 0.8);
});

test('dailyTotals mengisi setiap hari dalam bulan', () => {
  const days = dailyTotals(sample, '2026-11');
  assert.equal(days.length, 30);
  assert.deepEqual(days[0], { day: 1, income: 2000000, expense: 30000 });
  assert.deepEqual(days[2], { day: 3, income: 0, expense: 70000 });
  assert.equal(days[1].expense, 0);
});

test('budgetStatus menandai aman / hampir / lewat', () => {
  const status = budgetStatus(sample, { 'Makan & Minum': 90000, Transportasi: 100000, Hiburan: 50000, Belanja: 0 }, '2026-11');
  const by = Object.fromEntries(status.map((s) => [s.category, s]));
  assert.equal(by['Makan & Minum'].level, 'near'); // 80rb dari 90rb
  assert.equal(by.Transportasi.level, 'ok');
  assert.equal(by.Hiburan.used, 0);
  assert.equal(by.Belanja, undefined, 'anggaran 0 diabaikan');
  assert.equal(budgetStatus(sample, { Transportasi: 10000 }, '2026-11')[0].level, 'over');
});

test('monthOverMonth', () => {
  assert.equal(monthOverMonth(sample, '2026-11'), 0); // 100rb vs 100rb
  assert.equal(monthOverMonth(sample, '2026-10'), null);
});

test('CSV bolak-balik tetap utuh, termasuk koma dan kutip', () => {
  const tricky = [...sample, tx('2026-11-04', 'expense', 'Belanja', 75000, 'Sabun, sampo "wangi"')];
  const { transactions, skipped } = fromCSV(toCSV(tricky));
  assert.equal(skipped, 0);
  assert.equal(transactions.length, tricky.length);
  const strip = ({ date, type, category, amount, note }) => ({ date, type, category, amount, note });
  const sort = (a) => a.map(strip).sort((x, y) => (x.date + x.amount).localeCompare(y.date + y.amount));
  assert.deepEqual(sort(transactions), sort(tricky));
});

test('CSV menetralkan formula injection dan melewati baris rusak', () => {
  const csv = toCSV([tx('2026-11-05', 'expense', 'Lainnya', 1000, '=HYPERLINK("x")')]);
  assert.match(csv, /'=HYPERLINK/);
  const parsed = fromCSV(csv + '\n2026-13-99,pengeluaran,Lainnya,abc,rusak');
  assert.equal(parsed.transactions[0].note, '=HYPERLINK("x")');
  assert.equal(parsed.skipped, 1);
  assert.throws(() => fromCSV('a,b\n1,2'), /Header CSV/);
});

test('demoData deterministik dan valid', () => {
  const today = new Date(2026, 10, 28);
  const a = demoData(today);
  const b = demoData(today);
  assert.equal(a.transactions.length, b.transactions.length);
  assert.ok(a.transactions.length > 100);
  for (const t of a.transactions) assert.deepEqual(validateTransaction(t), {}, JSON.stringify(t));
  assert.ok(a.transactions.every((t) => t.date <= '2026-11-28'));
});
