# PROMPT UNTUK AI AGENT PEMBUAT WEBSITE (FRONTEND SAJA)

> **Cara pakai:** tempel seluruh isi file ini ke AI agent pembuat web (Lovable, v0, Bolt, Claude Artifacts, dll.). Generate **satu halaman/bagian per giliran** (urutan ada di bagian 9). Jangan minta semuanya sekaligus.
> Backend (n8n + PostgreSQL) dikerjakan terpisah. Agent ini **hanya membuat tampilan** yang memanggil API sesuai kontrak di bagian 6.

---

## 1. TUGAS

Buatkan **frontend web** untuk sistem antrean dan pendaftaran **klinik gigi mandiri** (2 dokter, 2 ruang: Dental Unit 1 dan Dental Unit 2). Pengguna utamanya adalah **dokter yang sekaligus admin**, dipakai di **HP dan laptop**, di sela merawat pasien. Karena itu tampilannya harus **cepat, bersih, tombol besar, minim klik**.

Bahasa antarmuka: **Bahasa Indonesia**. Zona waktu: **WIB (Asia/Jakarta)**.

## 2. ATURAN TEKNIS (WAJIB)

- Hasil harus berupa **aplikasi frontend statis** (SPA) yang bisa di-build jadi folder HTML/JS/CSS dan dihosting di web server biasa. **Jangan** membuat backend, database, atau auth bawaan platform (jangan pakai Supabase/Firebase/dll.).
- Stack: **React + Vite + TypeScript + Tailwind CSS**. Komponen UI boleh pakai shadcn/ui.
- **Semua data lewat satu file lapisan API** (`src/api/client.ts`) yang punya dua mode:
  - `USE_MOCK = true`: mengembalikan **data palsu** yang realistis (dipakai saat ini).
  - `USE_MOCK = false`: memanggil endpoint nyata di `VITE_API_BASE_URL` dengan header `Authorization: Bearer <token>`.
  - Saya akan mengganti mode ke nyata nanti **tanpa mengubah komponen**.
- Semua endpoint, tipe data, dan status mengikuti **kontrak di bagian 6**. Jangan mengarang nama endpoint atau field baru.
- **Data pasien di mock harus fiktif** (nama dan nomor HP karangan). Jangan pernah memakai data pasien asli.
- Data antrean di-*refresh* dengan **polling tiap 3 detik** (bisa diubah di satu konstanta). Siapkan struktur agar nanti bisa diganti SSE/WebSocket.
- Semua state yang berubah (panggil, selesai, dll.) memakai **optimistic update + penanganan error** (toast bila gagal, data dikembalikan).
- Aksesibilitas dasar: kontras tinggi, tombol minimal 48px, bisa dipakai satu tangan di HP.
- Dukungan **mode terang dan gelap**. Display TV selalu mode gelap.
- Konfigurasi lewat `.env`: `VITE_API_BASE_URL`, `VITE_POLL_MS`.

## 3. GAYA VISUAL

- Bersih, modern, tenang, bernuansa klinik: dominan putih/abu muda, satu warna aksen **teal** (hijau kebiruan).
- Status memakai warna dan label teks (jangan hanya warna): Menunggu = abu, Dipanggil = amber, Dalam Perawatan = teal, Selesai = hijau, Dilewati = oranye, Batal = merah, Darurat = merah tebal.
- Tipografi besar untuk nomor antrean (huruf tabular/monospace agar rapi).
- Hindari tampilan "dashboard penuh grafik". Fokus pada tindakan.

## 4. STRUKTUR APLIKASI (SATU DOMAIN, BEBERAPA SUBDOMAIN)

Satu codebase, tiga "mode" yang dibuka lewat alamat berbeda. Gunakan routing berikut:

| Rute | Subdomain tujuan | Akses |
|---|---|---|
| `/login` | `app.` | publik |
| `/` (Meja Kerja) | `app.` | login |
| `/pendaftaran` | `app.` | login |
| `/pasien` dan `/pasien/:id` | `app.` | login |
| `/pengaturan` | `app.` | login (admin) |
| `/tv?key=KODE` | `tv.` | kode rahasia di URL |
| `/daftar` (form walk-in) | domain utama | publik |

## 5. DESKRIPSI HALAMAN

### 5.1 Login (`/login`)
- Pilih nama dokter/admin lalu masukkan **PIN 6 digit** (keypad besar di HP). Ada opsi email + password untuk akun admin staf.
- Peran: `doctor`, `admin`. Dokter melihat Meja Kerja; admin juga melihat Pendaftaran dan Pengaturan. (Satu orang bisa punya kedua peran.)

### 5.2 Meja Kerja (`/`), halaman utama
Satu layar untuk dokter sekaligus admin. Di HP, tampil sebagai **tab bawah**: *Antrean | Masuk | Pasien*. Di laptop, tampil **tiga kolom**.

**Kolom/tab 1, Unit saya & Antrean**
- Kartu besar **"Dental Unit [n]"** milik dokter yang login, berisi:
  - Pasien yang sedang dipanggil/ditangani: nomor antrean (besar), nama, umur, jenis layanan, dan lama menunggu/perawatan berjalan.
  - Tombol besar: **Panggil Berikutnya**, **Ulangi**, **Lewati**, **Mulai Perawatan**, **Selesai**, dan **Selesai & Panggil Berikutnya** (tombol utama paling menonjol).
  - Pilihan status unit: Kosong / Istirahat / Tutup.
- Kartu kecil **unit lainnya** (hanya lihat: siapa yang sedang ditangani).
- **Daftar antrean sesi berjalan**: urut nomor, tiap baris menampilkan nomor, nama, layanan, durasi, status, penanda Darurat. Filter per sesi (A/B/C). Admin bisa menandai **Darurat** (naik ke depan) dan **membatalkan**.

**Kolom/tab 2, Pendaftaran masuk**
- Daftar pendaftaran berstatus *Menunggu Konfirmasi* (dari WA/walk-in). Tiap kartu: nama, umur, keluhan, tanggal, sesi yang dipilih, sumber (WA/Walk-in), dan **badge "Pasien lama (kunjungan ke-N)"** bila sudah pernah berobat.
- Aksi: **Fix** (konfirmasi, tampilkan nomor antrean + estimasi jam yang terbentuk), **Tawarkan sesi/hari lain** (pilih dari ketersediaan), **Tolak** (dengan alasan).
- Indikator sisa kapasitas per sesi.

**Kolom/tab 3, Riwayat pasien (panel konteks)**
- Muncul **otomatis** untuk pasien yang sedang dipanggil/ditangani: jumlah kunjungan, tanggal kunjungan terakhir, daftar keluhan/tindakan sebelumnya (linimasa singkat).
- Form **Catatan perawatan** (keluhan utama, tindakan, catatan, anjuran kontrol) yang disimpan ke kunjungan ini. Tombol "Simpan & Selesai".

### 5.3 Pendaftaran (`/pendaftaran`)
- Tabel lengkap semua pendaftaran: filter tanggal, sesi, status, sumber. Aksi massal tidak diperlukan.
- Tombol **"+ Tambah pendaftaran manual"** (admin mengetikkan pasien yang daftar lewat telepon/langsung): nama, umur, nomor HP, layanan, tanggal, sesi.

### 5.4 Pasien (`/pasien`, `/pasien/:id`)
- Pencarian cepat (nama atau nomor HP).
- Detail pasien: identitas, jumlah kunjungan, linimasa kunjungan beserta catatan perawatan. Tombol ubah data.
- Akses detail rekam medis hanya untuk `doctor` dan `admin` yang diberi izin; tampilkan peringatan privasi kecil di halaman ini.

### 5.5 Pengaturan (`/pengaturan`, admin)
- **Jadwal sesi** per hari (Senin-Jumat 3 sesi, Sabtu-Minggu 2 sesi) dengan jam mulai/selesai bisa diedit.
- **Jenis layanan dan durasi** (konsultasi 10, kontrol behel 20, tambal/cabut 30, scaling/pemutihan 45 menit), bisa ditambah/diubah.
- Kuota walk-in (%), buffer akhir sesi, toleransi telat (menit).
- **Tutup sesi/hari** (libur) dan jumlah unit aktif per hari.
- Kelola akun dan PIN dokter.

### 5.6 Display TV (`/tv?key=KODE`)
- Layar penuh, mode gelap, tanpa interaksi, font sangat besar, terbaca dari jauh.
- Dua kolom besar: **DENTAL UNIT 1** dan **DENTAL UNIT 2**, masing-masing menampilkan nomor yang sedang dilayani. Kolom kosong menampilkan "Menunggu".
- Bar bawah: **"Berikutnya: B05 · B06 · B07"** (3-5 nomor).
- Saat ada panggilan baru: kartu unit **berkedip/menyorot** dan **suara** dibacakan lewat Web Speech API: *"Nomor antrian B03, silakan menuju Dental Unit 1."* Pasien yang diulang menampilkan penanda "Dipanggil ulang".
- Tombol kecil tersembunyi (muncul saat kursor digerakkan) untuk **"Aktifkan suara"**, karena browser menolak audio otomatis sebelum ada interaksi pertama. Tampilkan juga jam dan tanggal.
- Jika koneksi terputus, tampilkan indikator kecil "Menghubungkan ulang..." tanpa mengosongkan layar.

### 5.7 Form Walk-in (`/daftar`, publik, mobile-first)
- Dibuka pasien lewat QR code. Satu halaman, field: nama, umur, nomor HP (opsional, dianjurkan), jenis layanan (kartu pilihan besar), centang persetujuan data (teks singkat soal penggunaan data kesehatan).
- Setelah kirim: layar sukses yang menampilkan **nomor antrean** dan estimasi dipanggil.
- Validasi sederhana, ramah, tanpa jargon. Pertimbangkan perlindungan spam (honeypot field).

## 6. KONTRAK API (JANGAN DIUBAH)

Semua respons JSON. Waktu dalam ISO 8601 (WIB). Semua endpoint selain `/display`, `/walkin`, dan `/auth/login` butuh header `Authorization: Bearer <token>`.

### Tipe data
```ts
type SessionCode = "A" | "B" | "C";
type VisitStatus =
  | "pending"      // Menunggu Konfirmasi
  | "scheduled"    // Terjadwal (sudah fix, punya nomor antrean)
  | "arrived"      // Hadir
  | "called"       // Dipanggil
  | "in_treatment" // Dalam Perawatan
  | "done"         // Selesai
  | "skipped"      // Dilewati
  | "cancelled";   // Batal

interface Service { id: string; name: string; durationMin: number }

interface QueueItem {
  id: string;                 // id kunjungan
  queueNo: string;            // contoh "B07"
  session: SessionCode;
  patientId: string;
  patientName: string;
  age: number;
  service: Service;
  status: VisitStatus;
  urgent: boolean;
  source: "wa" | "walkin" | "manual";
  estCallAt: string | null;   // estimasi dipanggil
  unitId: 1 | 2 | null;       // unit yang menangani
  calledAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  visitCount: number;         // kunjungan ke-berapa
}

interface Unit {
  id: 1 | 2;
  name: string;               // "Dental Unit 1"
  status: "free" | "busy" | "break" | "closed";
  doctorName: string | null;
  current: QueueItem | null;
}

interface Appointment {       // pendaftaran menunggu konfirmasi
  id: string;
  patientName: string; age: number; phone: string | null;
  service: Service;
  date: string;               // YYYY-MM-DD
  requestedSession: SessionCode;
  source: "wa" | "walkin" | "manual";
  isReturning: boolean; visitCount: number;
  createdAt: string;
}

interface VisitNote {
  visitId: string; chiefComplaint: string; treatment: string;
  notes: string; followUp: string | null; createdAt: string;
}

interface PatientSummary {
  id: string; name: string; age: number; phone: string | null;
  visitCount: number; lastVisitAt: string | null;
}
interface PatientDetail extends PatientSummary {
  visits: { visitId: string; date: string; session: SessionCode; service: Service; note: VisitNote | null }[];
}
```

### Endpoint
| Method | Path | Body / Query | Respons |
|---|---|---|---|
| POST | `/auth/login` | `{ doctorId?, pin?, email?, password? }` | `{ token, user:{id,name,roles:("doctor"\|"admin")[],unitId:1\|2\|null} }` |
| GET | `/queue` | `?date=YYYY-MM-DD&session=A\|B\|C` | `QueueItem[]` |
| GET | `/units` | none | `Unit[]` |
| POST | `/units/:id/call-next` | none | `QueueItem` atau `{ empty: true }` |
| POST | `/units/:id/finish-and-next` | `{ note?: Omit<VisitNote,"visitId"\|"createdAt"> }` | `QueueItem` atau `{ empty: true }` |
| PATCH | `/units/:id/status` | `{ status: "free"\|"break"\|"closed" }` | `Unit` |
| POST | `/visits/:id/recall` | none | `QueueItem` |
| POST | `/visits/:id/skip` | none | `QueueItem` |
| POST | `/visits/:id/start` | none | `QueueItem` |
| POST | `/visits/:id/finish` | `{ note?: ... }` | `QueueItem` |
| POST | `/visits/:id/urgent` | `{ urgent: boolean }` | `QueueItem` |
| POST | `/visits/:id/cancel` | `{ reason?: string }` | `QueueItem` |
| POST | `/visits/:id/note` | `VisitNote` fields | `VisitNote` |
| GET | `/appointments` | `?status=pending` | `Appointment[]` |
| POST | `/appointments` | `{ patientName, age, phone, serviceId, date, session }` | `Appointment` |
| POST | `/appointments/:id/confirm` | `{ session?: SessionCode }` | `QueueItem` |
| POST | `/appointments/:id/offer` | `{ date, session, message? }` | `Appointment` |
| POST | `/appointments/:id/reject` | `{ reason }` | `Appointment` |
| GET | `/availability` | `?date=YYYY-MM-DD` | `{ session, startsAt, endsAt, remainingMin, full }[]` |
| GET | `/patients` | `?q=` | `PatientSummary[]` |
| GET | `/patients/:id` | none | `PatientDetail` |
| GET | `/config` | none | jadwal, layanan, kuota (bentuk bebas, tampilkan apa adanya) |
| PUT | `/config` | objek config | objek config |
| GET | `/display` | `?key=KODE` | `{ units: Unit[], next: QueueItem[], lastCall: { queueNo, unitId, at, recalled } \| null, serverTime }` |
| POST | `/walkin` | `{ patientName, age, phone, serviceId, consent: true, hp_field: "" }` | `{ queueNo, session, estCallAt }` |

Aturan penting yang sudah dijamin backend (frontend tidak perlu menghitung ulang): nomor antrean, estimasi jam, pemilihan pasien berikutnya, dan pencegahan dua dokter memanggil pasien yang sama. Frontend cukup menampilkan hasil. Jika `call-next` mengembalikan `{ empty: true }`, tampilkan "Tidak ada pasien menunggu".

## 7. MOCK DATA

Isi mock dengan: 12-15 pasien fiktif pada sesi B (B01-B14), campuran status (beberapa selesai, 2 sedang ditangani di Unit 1 dan Unit 2, sisanya menunggu), 1 pasien darurat, 3 pendaftaran *pending* (satu pasien lama kunjungan ke-4), jadwal dan layanan sesuai bagian 5.5. Mock harus **stateful di memori** supaya tombol Panggil/Selesai benar-benar mengubah data selama demo.

## 8. ATURAN KERJA UNTUK KAMU

1. Kerjakan **satu langkah per giliran** sesuai urutan bagian 9. Setelah selesai, berhenti dan tunggu saya.
2. Pisahkan kode rapi: `src/api/` (client + mock + types), `src/pages/`, `src/components/`, `src/hooks/`.
3. Semua tipe di bagian 6 dibuat di `src/api/types.ts` persis seperti tertulis.
4. Jangan menambah fitur di luar deskripsi. Bila ada keputusan desain yang ambigu, pilih yang paling sederhana dan catat asumsinya di akhir.
5. Pastikan hasil bisa di-build statis (`npm run build`) dan beri README singkat: cara menjalankan, cara mengganti mock ke API nyata, daftar variabel `.env`.

## 9. URUTAN PENGERJAAN UI

1. **Fondasi**: struktur proyek, tipe, `client.ts` dengan mock stateful, layout, routing, login.
2. **Display TV** (`/tv`) lengkap dengan suara. (Paling kecil dan paling cepat dilihat hasilnya.)
3. **Meja Kerja**: kartu unit, tombol panggil, daftar antrean.
4. **Pendaftaran masuk** + konfirmasi/tawarkan/tolak + halaman Pendaftaran.
5. **Pasien + riwayat + catatan perawatan** (panel konteks di Meja Kerja).
6. **Form walk-in** (`/daftar`).
7. **Pengaturan**.
8. Poles: mode gelap, responsif HP, loading/error state, README.

**Mulai dari langkah 1.**
