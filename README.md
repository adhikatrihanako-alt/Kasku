# Kasku — Pencatat Keuangan Pribadi

**[Coba demo langsung →](https://adhikatrihanako-alt.github.io/Kasku/)** (klik menu ⋯ → *Muat data contoh* untuk melihat tiga bulan data contoh)

Aplikasi web untuk mencatat pemasukan dan pengeluaran harian, memantau anggaran per kategori, dan melihat ke mana uang pergi setiap bulan. Semua data disimpan di browser pengguna (localStorage), jadi tidak butuh server, akun, maupun database.

Dibuat dengan **HTML, CSS, dan JavaScript murni** (ES modules). Tidak memakai framework, library grafik, atau proses build.

## Fitur

- **Input jumlah yang luwes**: bisa ketik `25rb`, `1,5jt`, `150.000`, atau `Rp 2 juta`. Nominal hasil bacaannya langsung tampil di bawah kolom input.
- **Ringkasan bulanan**: total pemasukan, pengeluaran, sisa uang, dan perbandingan dengan bulan lalu.
- **Grafik arus kas harian** (SVG buatan sendiri): pemasukan digambar di atas garis nol, pengeluaran di bawahnya. Arahkan kursor ke satu hari untuk melihat rinciannya.
- **Pengeluaran per kategori** lengkap dengan persentasenya.
- **Anggaran** per kategori dengan tiga status (aman, hampir habis, terlampaui). Setiap status punya warna dan teks label, jadi tidak bergantung pada warna saja.
- **Riwayat** yang dikelompokkan per hari, bisa dicari, disaring per jenis atau kategori, diubah, dan dihapus. Penghapusan bisa diurungkan.
- **Ekspor & impor CSV**: berkas bisa dibuka di Excel atau Google Sheets. Baris yang rusak dilewati tanpa menggagalkan impor, dan isi sel diamankan dari *CSV formula injection*.
- **Data contoh** berisi tiga bulan transaksi, berguna untuk demo.
- Mendukung **mode gelap otomatis**, tampilan **responsif** sampai layar HP, dan navigasi bulan dengan tombol panah ← →.

## Menjalankan

Aplikasi memakai ES modules, jadi harus dibuka lewat server lokal (dibuka langsung sebagai `file://` tidak akan jalan):

```bash
python -m http.server 5173
# lalu buka http://localhost:5173
```

atau `npm start` (menjalankan perintah yang sama).

## Pengujian

Semua logika bisnis ada di `src/logic.js` sebagai fungsi murni tanpa DOM, sehingga bisa diuji dengan test runner bawaan Node.js (≥ 18) tanpa dependensi tambahan:

```bash
npm test
```

Ada 11 test yang mencakup parsing nominal, aritmetika bulan (termasuk tahun kabisat dan pergantian tahun), validasi, ringkasan, status anggaran, CSV bolak-balik (koma dan tanda kutip), perlindungan formula injection, dan data contoh yang deterministik.

## Struktur

```
kasku/
├── index.html          # markup & struktur halaman
├── styles.css          # tema terang/gelap, layout responsif
├── src/
│   ├── logic.js        # logika murni: parsing, agregasi, CSV, data contoh
│   ├── charts.js       # grafik SVG/HTML + tooltip
│   └── app.js          # state, penyimpanan, event, render
└── tests/
    └── logic.test.js   # unit test (node:test)
```

## Keputusan teknis

- **Logika dipisah dari tampilan.** `logic.js` tidak menyentuh DOM, jadi gampang diuji dan dipakai ulang, misalnya kalau nanti dipindah ke React atau ditambah backend.
- **Grafik tanpa library.** Menggambar SVG sendiri membuat ukuran aplikasi tetap kecil dan memberi kendali penuh atas detailnya, seperti celah 2px antar-bar, ujung bar membulat, dan tooltip.
- **Skala grafik dibatasi.** Uang saku bulanan bisa puluhan kali lebih besar dari jajan harian, sehingga bar pengeluaran nyaris tak terlihat. Karena itu sumbu atas dibatasi 3× pengeluaran harian terbesar, dan bar yang terpotong diberi tanda.
- **Warna diuji untuk buta warna.** Pasangan biru (pemasukan) dan merah (pengeluaran) sudah dicek jarak warnanya dalam simulasi buta warna, untuk mode terang maupun gelap.
- **Aman terhadap XSS.** Semua teks dari pengguna di-*escape* sebelum dimasukkan ke HTML.

## Ide pengembangan

- Sinkronisasi antarperangkat (misalnya Supabase atau Firebase)
- Transaksi berulang (tagihan bulanan otomatis)
- PWA agar bisa dipasang dan dipakai offline
- Laporan tahunan

## Deploy

Versi live di-deploy ke **GitHub Pages** dari branch `main` (folder root): https://adhikatrihanako-alt.github.io/Kasku/

Karena berupa situs statis, folder ini juga bisa langsung di-deploy ke **Netlify** atau **Vercel** tanpa konfigurasi apa pun.
