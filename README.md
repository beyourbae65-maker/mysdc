# Praktek Mandiri Dokter Gigi MYDSC (v1.1)

Frontend Web Sistem Antrean, Rekam Medis Ringkas, Odontogram Interaktif, dan Pendaftaran Pasien (Walk-in & Online) untuk klinik gigi mandiri dengan 2 Dental Unit.

---

## Fitur Utama Sistem

### 1. Multi-Peran & Kontrol Akses Berjenjang (RBAC)
Sistem mendukung 3 peran pengguna dengan route guard dan pembatasan data sensitif:
- **Dokter (`doctor`)**: Kontrol panggilan antrean dental unit, penulisan rekam medis klinis, inspeksi odontogram interaktif 5-permukaan, dan riwayat alergi.
- **Admin (`admin`)**: Kontrol penuh pengaturan sesi & kuota klinik, kustomisasi Display TV, kelola akun pengguna (tambah staf, reset PIN 6-digit, aktif/nonaktif), ekspor data CSV, dan audit log rekam medis.
- **Staf Front Office (`staff`)**: Pemantauan antrean, penandaan kedatangan pasien (`Hadir di Ruang Tunggu`), konfirmasi pendaftaran WhatsApp / Walk-in, dan pencarian pasien. Sesuai etika medis, **catatan klinis, diagnosa, riwayat alergi, dan odontogram tidak dirender sama sekali untuk staf**.

### 2. Meja Kerja Dokter & Admin (`/`)
- Tiga Kolom Terpadu (Desktop / Laptop):
  - **Kolom 1 (Unit Saya & Antrean)**: Pemantauan Dental Unit 1 & Dental Unit 2, tombol kontrol antrean (Panggil Berikutnya, Panggil Ulang Suara, Lewati, Mulai Perawatan, Selesai & Panggil Berikutnya), dan tombol tanda kedatangan pasien.
  - **Kolom 2 (Pendaftaran Masuk)**: Verifikasi janji temu dari WhatsApp & Walk-in, tawarkan sesi/tanggal alternatif, penolakan dengan alasan, serta simulasi pesan WhatsApp masuk.
  - **Kolom 3 (Rekam Medis & Odontogram)**: Panel otomatis saat pasien ditangani, menampilkan riwayat kunjungan lampau, formulir diagnosa & resep, serta **Odontogram Interaktif FDI** terintegrasi.
- Tampilan responsif dengan tab bawah (Antrean | Masuk | Pasien) di perangkat mobile / smartphone.

### 3. Odontogram Interaktif Klinis Notasi FDI (ISO 3950)
- Mendukung pemetaan lengkap:
  - **Gigi Dewasa (Permanen 32 gigi)**: Kuadran 1 (18–11), Kuadran 2 (21–28), Kuadran 3 (31–38), Kuadran 4 (48–41).
  - **Gigi Susu (Pediatrik 20 gigi)**: Kuadran 5 (55–51), Kuadran 6 (61–65), Kuadran 7 (71–75), Kuadran 8 (85–81).
- **5 Bidang Permukaan Gigi (SVG Interaktif)**: O/I (Oklusal/Insisal), M (Mesial), D (Distal), B (Bukal/Labial), L (Lingual/Palatal).
- **Status Klinis dengan Kode Warna**:
  - Sehat / Utuh (Putih)
  - Karies / Berlubang (Merah `#ef4444`)
  - Tambalan Komposit / Restorasi (Teal `#0d9488`)
  - Gigi Hilang / Dicabut (Tanda silang `X` merah/abu-abu)
  - Mahkota Tiruan / Crown (Emas/Amber `#f59e0b`)
  - Gigi Tiruan Jembatan (Ungu `#8b5cf6`)
  - Impaksi / Terpendam (Oranye diagonal `#ea580c`)
  - Perawatan Saluran Akar / PSA (Hijau `#10b981`)
- **Modal Inspektor Gigi**: Memilih kondisi, menandai permukaan karies/tambalan, input catatan diagnosa, dan otomatis menambahkan tag nomor gigi ke tindakan klinis dokter.

### 4. Display TV Ruang Tunggu (`/tv` & `/pengaturan/tampilan`)
- **Privasi Pasien Terjaga**: Tampilan antrean publik pada TV **tidak pernah menampilkan nama pasien** (hanya nomor antrean seperti `B03` atau inisial opsional jika diaktifkan).
- **Pengaturan Tampilan Fleksibel**:
  - Pilihan **Mode Standar** (tampilan polos bawaan klinik) atau **Mode Kustom**.
  - Saklar elemen individual: Logo klinik, nama klinik, jam real-time WIB, nama dokter, daftar nomor berikutnya.
  - Pilihan tema warna: `teal`, `navy`, `forest`, `warm`, `mono`, serta opsi Dark / Light mode.
  - Running Text (Ticker) pengumuman dan edukasi pasien.
  - Pemutar Video Edukasi Gigi YouTube (tata letak samping atau bawah) dengan opsi jeda otomatis saat pemanggilan suara.
  - Panggilan suara antrean otomatis berbahasa Indonesia via **Web Speech API** dengan pengaturan nada (pitch), kecepatan (rate), volume, pengulangan (1x/2x), dan template pesan.
  - Layar Pratinjau Langsung (`/tv/preview`) untuk menguji tampilan sebelum dipasang di TV ruang tunggu.

### 5. Pasien, Rekam Medis & Pencetakan Resmi (`/pasien`)
- Linimasa seluruh riwayat kunjungan dan tindakan klinis pasien.
- **Odontogram Kumulatif**: Peta seluruh elemen gigi yang pernah dirawat sepanjang sejarah kunjungan pasien.
- **Peringatan Medis**: Kartu khusus riwayat alergi obat (misal: *Alergi Penisilin*) dan kondisi sistemik (misal: *Maag kronis, Hipertensi*) dengan modal pembaruan data (`PUT /patients/:id/medical`).
- **Cetak Lembar Resume Medis (A4)**: Menghasilkan resume medis resmi ber-kop klinik lengkap dengan nomor rekam medis, ringkasan odontogram, histori tindakan, resep obat, anjuran kontrol, dan tanda tangan DPJP siap cetak atau disimpan PDF.
- **Log Akses Rekam Medis**: Setiap kali rekam medis dibuka atau diperbarui oleh dokter/admin, jejak audit otomatis tercatat di sistem demi kepatuhan regulasi privasi kesehatan.

### 6. Pendaftaran & Antrean (`/pendaftaran` & `/daftar`)
- Tab ganda: **Pendaftaran Masuk** (verifikasi & konfirmasi) dan **Antrean Hari Ini** (pemantauan & tombol tanda hadir di ruang tunggu).
- Pendaftaran walk-in mandiri pasien (`/daftar`) dengan tiket antrean instan, proteksi spam honeypot, dan perkiraan waktu tunggu.
- Fitur **Cetak Struk Tiket Antrean Fisik**: Mendukung printer kasir/termal 58mm / 80mm dengan nomor antrean ekstra besar.

### 6. Kasir & Billing Pembayaran (`/kasir`)
- **Manajemen Tagihan Dental**: Pembuatan draf invoice otomatis saat dokter menyelesaikan tindakan di Meja Kerja.
- **Rincian Tindakan & Obat**: Tambah item obat/tindakan fleksibel, penyesuaian diskon (Rp), dan kalkulasi subtotal.
- **Multi-Metode Pembayaran**: Tunai (dengan kalkulator kembalian otomatis), QRIS (BCA, Mandiri, BRI), Debit / Transfer.
- **Cetak Kwitansi Resmi**: Format cetak kwitansi pembayaran resmi klinik lengkap dengan nomor kuitansi, tanggal, kop klinik, status cap LUNAS, dan tanda tangan petugas kasir.
- **E-Prescription & WhatsApp Pasien**:
  - **Cetak Lembar Resep Dokter Gigi (R/)**: Format resmi standar resep (SIP dokter, nama obat, jumlah, dosis, dan signa).
  - **1-Klik WhatsApp Recall / Follow-up**: Kirim evaluasi pasca perawatan atau pengingat jadwal kontrol berkala langsung ke WhatsApp pasien.

### 7. Statistik Kinerja, Ekspor Data & PWA (`/pengaturan/laporan`)
- **Dashboard Analitik Visual**:
  - Grafik volume kunjungan pasien per sesi (Sesi A: Pagi, Sesi B: Siang/Sore, Sesi C: Malam).
  - 5 Prosedur tindakan medis terpopuler (Scaling, Tambalan, PSA, Behel, Cabut Gigi, Bleaching).
  - Utilisasi dan efisiensi Dental Unit 1 (drg. Miftah) vs Dental Unit 2 (drg. Sarah).
  - Preferensi metode pembayaran kasir (QRIS vs Tunai vs EDC).
- **Pusat Ekspor Berkas Data (5 Pilihan Format CSV UTF-8 BOM)**:
  - Ekspor Master Data Pasien ke CSV.
  - Ekspor Riwayat Seluruh Tindakan Medis & Odontogram ke CSV.
  - Ekspor Antrean Sesi Hari Ini ke CSV.
  - Ekspor Log Audit Akses Rekam Medis ke CSV.
  - Ekspor Laporan Transaksi Kasir & Billing ke CSV.
- **Diagnostik Koneksi Server**:
  - Indikator status live mode: Stateful Mock vs REST API Nyata.
  - Alat uji latensi ping real-time ke backend n8n/PostgreSQL.
- **PWA (Progressive Web App)**:
  - Dilengkapi `manifest.json` dan Service Worker (`sw.js`) untuk caching offline dan pengalaman layar penuh (standalone) di tablet dokter dan Smart TV ruang tunggu.

---

## Akun Pengguna Bawaan (Demo)

| Pengguna | Peran | PIN 6-Digit | Keterangan |
|---|---|---|---|
| **drg. Miftah Nuralamsyah** | `admin`, `doctor` | `123456` | Dokter Gigi Unit 1 & Admin Utama |
| **drg. Sarah Farida** | `doctor` | `234567` | Dokter Gigi Unit 2 |
| **Siti Rahmawati** | `staff` | `345678` | Staf Pendaftaran (Akses Klinis Terbatas) |

---

## Cara Menjalankan

```bash
# 1. Install dependensi
npm install

# 2. Jalankan server dev lokal
npm run dev

# 3. Build aplikasi frontend statis
npm run build
```

---

## Cara Menghubungkan ke Backend Nyata (n8n + PostgreSQL)

Seluruh komunikasi data terpusat di `src/api/client.ts`.

Untuk beralih dari mode demo/mock ke backend nyata tanpa mengubah antarmuka pengguna:
1. Buka file `src/api/client.ts`.
2. Ubah konfigurasi:
   ```typescript
   export const USE_MOCK = false;
   ```
3. Set variabel `VITE_API_BASE_URL` di file `.env` dengan URL gateway backend Anda.
4. Setiap request otomatis menyertakan header otentikasi `Authorization: Bearer <token>`.
