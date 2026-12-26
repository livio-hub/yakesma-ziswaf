# YAKESMA ZISWAF — Bangka Belitung

Aplikasi web responsif (*mobile-first* & PWA) untuk pencatatan, verifikasi, dan monitoring target penghimpunan Zakat, Infak, Sedekah, Wakaf, dan DSKL/Fidyah bagi **YAKESMA Wilayah Kepulauan Bangka Belitung**.

## Fitur Utama

1. **Portal Relawan Amil (7 Kab/Kota Babel + Prowil)**
   - Login dengan Google (akun & wilayah tugas Proda terkunci).
   - Input laporan **Transfer Bank** maupun **Cash (Tunai)** dalam 4 langkah: Profil Donatur (dengan pilihan donatur tersimpan), Rincian Multi-Akad dalam 1 transaksi, Detail Pembayaran + foto struk/kuitansi terkompresi otomatis, dan Ringkasan.
   - Revisi & unggah ulang untuk laporan yang ditolak menggunakan **nomor registrasi yang sama**.
   - Progres target bulanan minimal **Rp 6.000.000** (dihitung dari dana berstatus **SAH**).

2. **Portal Verifikasi Operator / Admin Keuangan**
   - Antrean transaksi **PENDING** dengan filter **Transfer / Tunai** dan **Wilayah Proda**.
   - **Impor Mutasi Rekening Koran (CSV)** untuk pencocokan otomatis berdasarkan bank & nominal, dengan 2 pilihan mode:
     - **Simpan Baris Kredit ke Database** (sinkron antar HP & laptop, file CSV mentah tidak disimpan, anti-duplikat).
     - **Mode Sesi Browser Saja** (diproses di memori browser sementara, tidak disimpan ke server).
   - Verifikasi **SAH** (mengunci data transaksi & menerbitkan **BSZ PDF** + tautan kirim ke WhatsApp donatur) atau **TOLAK** (wajib catatan alasan).

3. **Dashboard Target, Laporan & Admin**
   - Evaluasi capaian relawan: **Belum On Target (< Rp 6 jt)**, **Capai Target (= Rp 6 jt)**, dan **Melewati Target (> Rp 6 jt)**.
   - Rekap perolehan **7 Kab/Kota Babel + Prowil**, **Segmen Akad**, dan **Program**.
   - Manajemen pengguna (penetapan peran Relawan / Operator Keuangan, ID Amil, dan wilayah Proda).
   - Ekspor laporan CSV (kompatibel Excel) & **Audit Log** permanen.
   - Master Data (target bulanan, periode, zakat fitrah, nisab, rekening, katalog akad).

4. **Portal Publik & Riwayat Donatur**
   - Kalkulator Zakat cepat (Profesi, Maal, Fitrah) dan daftar rekening resmi YAKESMA.
   - Donatur yang masuk dengan email yang tercatat pada donasi dapat melihat status donasi pribadi dan mengunduh BSZ PDF.

## Menjalankan Secara Lokal

```bash
bun install
bun run build
npm start
```

Buka `http://localhost:8080`.
