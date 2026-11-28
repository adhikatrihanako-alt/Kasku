// Grafik ringan tanpa library: SVG dan HTML biasa, warna dari CSS variable.
import { formatRupiah, formatShort } from './logic.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function niceStep(range, targetTicks = 4) {
  if (range <= 0) return 1;
  const raw = range / targetTicks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return nice * mag;
}

/** Bar horizontal pengeluaran per kategori. Satu seri → satu warna; nama kategori jadi label. */
export function renderCategoryBars(el, rows) {
  if (!rows.length) {
    el.innerHTML = '<p class="empty">Belum ada pengeluaran bulan ini.</p>';
    return;
  }
  const max = rows[0].amount;
  el.innerHTML = rows
    .map(
      (r) => `
    <div class="cat-row" data-tip="${esc(r.category)}|${esc(formatRupiah(r.amount))}|${Math.round(r.share * 100)}% dari pengeluaran">
      <span class="cat-name">${esc(r.category)}</span>
      <span class="cat-track"><span class="cat-bar" style="width:${Math.max(1.5, (r.amount / max) * 100)}%"></span></span>
      <span class="cat-val">${esc(formatShort(r.amount))}<small>${Math.round(r.share * 100)}%</small></span>
    </div>`,
    )
    .join('');
}

/**
 * Arus kas harian: pemasukan naik di atas garis nol, pengeluaran turun di bawahnya.
 * `days` = [{ day, income, expense }].
 */
export function renderCashflow(el, days, monthKeyStr) {
  const W = 720;
  const H = 240;
  const pad = { top: 12, right: 8, bottom: 26, left: 52 };
  const iw = W - pad.left - pad.right;
  const ih = H - pad.top - pad.bottom;

  const maxUp = Math.max(0, ...days.map((d) => d.income));
  const maxDown = Math.max(0, ...days.map((d) => d.expense));
  if (!maxUp && !maxDown) {
    el.innerHTML = '<p class="empty">Belum ada transaksi bulan ini.</p>';
    return;
  }
  // Pemasukan besar (mis. gaji) bisa mengecilkan pengeluaran harian; batasi skala atas
  // pada 3× pengeluaran harian terbesar dan tandai bar yang terpotong.
  const capUp = maxDown ? Math.min(maxUp, maxDown * 3) : maxUp;
  const step = niceStep(capUp + maxDown, 4);
  const top = Math.ceil(capUp / step) * step;
  const bottom = Math.ceil(maxDown / step) * step;
  const span = top + bottom || 1;
  const y = (v) => pad.top + ((top - v) / span) * ih;
  const zero = y(0);

  const n = days.length;
  const slot = iw / n;
  const bw = Math.max(2, Math.min(14, slot - 2)); // celah 2px antar-bar
  const [yr, mo] = monthKeyStr.split('-').map(Number);
  const dateFmt = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });

  let grid = '';
  for (let v = -bottom; v <= top + 1e-9; v += step) {
    const yy = y(v).toFixed(1);
    grid += `<line class="grid${v === 0 ? ' zero' : ''}" x1="${pad.left}" x2="${W - pad.right}" y1="${yy}" y2="${yy}"/>`;
    grid += `<text class="tick" x="${pad.left - 8}" y="${yy}" dy="0.32em" text-anchor="end">${formatShort(v)}</text>`;
  }

  let bars = '';
  let hits = '';
  let xlabels = '';
  days.forEach((d, i) => {
    const cx = pad.left + slot * i + slot / 2;
    const x = (cx - bw / 2).toFixed(1);
    const r = Math.min(4, bw / 2);
    if (d.income) {
      const clipped = d.income > top;
      const h = Math.max(1, zero - y(Math.min(d.income, top)));
      bars += roundedBar(x, zero - h, bw, h, r, 'up', 'bar income');
      if (clipped) bars += `<path class="clip-mark" d="M${cx - bw / 2 - 1} ${pad.top + 4} l${bw + 2} -4 M${cx - bw / 2 - 1} ${pad.top + 8} l${bw + 2} -4"/>`;
    }
    if (d.expense) {
      const h = Math.max(1, y(-d.expense) - zero);
      bars += roundedBar(x, zero, bw, h, r, 'down', 'bar expense');
    }
    const label = dateFmt.format(new Date(yr, mo - 1, d.day));
    const net = d.income - d.expense;
    hits += `<rect class="hit" x="${(pad.left + slot * i).toFixed(1)}" y="${pad.top}" width="${slot.toFixed(1)}" height="${ih}"
      data-tip="${esc(label)}|Masuk ${esc(formatRupiah(d.income))}|Keluar ${esc(formatRupiah(d.expense))}|Selisih ${esc((net >= 0 ? '+' : '') + formatRupiah(net))}"/>`;
    if (d.day === 1 || d.day % 5 === 0) xlabels += `<text class="tick" x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle">${d.day}</text>`;
  });

  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik arus kas harian: pemasukan di atas garis nol, pengeluaran di bawahnya">
      ${grid}${bars}${xlabels}${hits}
    </svg>`;
}

function roundedBar(x, y0, w, h, r, dir, cls) {
  x = Number(x);
  r = Math.min(r, h);
  // Ujung data membulat 4px; sisi yang menempel garis nol tetap rata.
  const d =
    dir === 'up'
      ? `M${x} ${y0 + h} V${y0 + r} Q${x} ${y0} ${x + r} ${y0} H${x + w - r} Q${x + w} ${y0} ${x + w} ${y0 + r} V${y0 + h} Z`
      : `M${x} ${y0} V${y0 + h - r} Q${x} ${y0 + h} ${x + r} ${y0 + h} H${x + w - r} Q${x + w} ${y0 + h} ${x + w} ${y0 + h - r} V${y0} Z`;
  return `<path class="${cls}" d="${d}"/>`;
}

/** Tooltip bersama: elemen apa pun dengan data-tip="judul|baris|baris". */
export function attachTooltip(root, tipEl) {
  const show = (target, x, yPos) => {
    const [title, ...lines] = target.dataset.tip.split('|');
    tipEl.innerHTML = `<strong>${esc(title)}</strong>${lines.map((l) => `<span>${esc(l)}</span>`).join('')}`;
    tipEl.hidden = false;
    const r = tipEl.getBoundingClientRect();
    let left = x + 14;
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
    tipEl.style.left = `${Math.max(8, left)}px`;
    tipEl.style.top = `${Math.max(8, yPos - r.height - 10)}px`;
  };
  let active = null;
  root.addEventListener('pointermove', (e) => {
    const t = e.target.closest('[data-tip]');
    if (active && active !== t) active.classList.remove('is-hover');
    if (!t) { tipEl.hidden = true; active = null; return; }
    active = t;
    t.classList.add('is-hover');
    show(t, e.clientX, e.clientY);
  });
  const hide = () => {
    tipEl.hidden = true;
    active?.classList.remove('is-hover');
    active = null;
  };
  root.addEventListener('pointerleave', hide);
  window.addEventListener('scroll', hide, { passive: true });
}
