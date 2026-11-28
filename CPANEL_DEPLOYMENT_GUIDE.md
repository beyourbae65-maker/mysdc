# Panduan Lengkap Deploy Aplikasi React MYDSC ke cPanel Hosting

Panduan ini menjelaskan secara mendetail cara men-deploy aplikasi React (Vite) ini ke hosting cPanel, dengan fokus khusus pada:
1. **Fitur "Setup Node.js App" di cPanel**
2. **Cara menangani folder `dist`**
3. **Konfigurasi file `.htaccess` untuk Single Page Application (SPA) routing**

---

## DAFTAR ISI
1. [Struktur Folder & Persiapan File](#1-struktur-folder--persiapan-file)
2. [Langkah 1: Menjalankan Build di Komputer Lokal](#langkah-1-menjalankan-build-di-komputer-lokal)
3. [Langkah 2: Menyiapkan File untuk cPanel](#langkah-2-menyiapkan-file-untuk-cpanel)
4. [Langkah 3: Konfigurasi Fitur 'Setup Node.js App' di cPanel](#langkah-3-konfigurasi-fitur-setup-nodejs-app-di-cpanel)
5. [Langkah 4: Upload File melalui File Manager](#langkah-4-upload-file-melalui-file-manager)
6. [Langkah 5: Konfigurasi File .htaccess untuk Routing SPA](#langkah-5-konfigurasi-file-htaccess-untuk-routing-spa)
7. [Langkah 6: Menjalankan NPM Install & Start Application](#langkah-6-menjalankan-npm-install--start-application)
8. [Langkah 7: Pengujian & Troubleshooting](#langkah-7-pengujian--troubleshooting)

---

## 1. Struktur Folder & Persiapan File

Aplikasi ini memiliki arsitektur:
- **Frontend**: React 19 + TypeScript + Tailwind CSS (dibundel oleh Vite ke dalam folder `dist/`).
- **Server Entry**: `server.js` (Express Server yang melayani file statis dari `dist/` dan fallback SPA).
- **Routing Engine**: LiteSpeed / Apache dengan `.htaccess` atau Phusion Passenger (Node.js).

---

## Langkah 1: Menjalankan Build di Komputer Lokal

Sebelum meng-upload ke cPanel, Anda **wajib** melakukan proses build agar seluruh file TypeScript dan JSX diubah menjadi file HTML, CSS, dan JavaScript statis berkinerja tinggi.

1. Buka terminal (PowerShell / Command Prompt / Terminal VS Code) di folder proyek Anda:
   ```bash
   cd D:\mysdc-ai
   ```
2. Pastikan file `.env` sudah diatur agar frontend membaca server database terpusat (`clinic_db.json`) — **JANGAN gunakan `"true"` pada produksi**:
   ```env
   APP_URL="https://app.dentalmysdc.web.id"
   VITE_USE_MOCK="false"
   VITE_API_BASE_URL="/api"
   ```
3. Jalankan perintah build:
   ```bash
   npm run build
   ```
4. Setelah selesai, folder **`dist/`** akan terbentuk dengan isi:
   - `assets/` (kumpulan file `.js` dan `.css` teroptimasi)
   - `index.html` (entry point HTML utama)
   - `.htaccess` (aturan rewrite routing)
   - `manifest.json`, `icon.svg`, `sw.js` (aset pendukung)

---

## Langkah 2: Menyiapkan File untuk cPanel

Untuk fitur **Node.js App** di cPanel, siapkan file-file berikut dalam satu arsip ZIP:

1. Folder **`dist/`** (beserta seluruh isinya)
2. File **`server.js`**
3. File **`package.json`**
4. File **`.htaccess`**

> 💡 **PENTING:** Jangan sertakan folder `node_modules` ke dalam ZIP! Folder `node_modules` diinstal langsung di cPanel agar modul binary cocok dengan sistem operasi Linux server hosting Anda.

Beri nama file arsip tersebut, misalnya: **`deploy-app.zip`**.

---

## Langkah 3: Konfigurasi Fitur 'Setup Node.js App' di cPanel

Fitur ini menggunakan teknologi **CloudLinux Passenger** untuk menjalankan proses Node.js di latar belakang:

1. Login ke **cPanel** hosting Anda.
2. Cari dan klik menu **Setup Node.js App** (di bawah kategori *Software*).
3. Klik tombol biru **Create Application**.
4. Isi formulir konfigurasi sebagai berikut:
   - **Node.js version**: Pilih versi **20.x** (atau minimal 18.x).
   - **Application mode**: Pilih **Production**.
   - **Application root**: Isi nama folder tempat aplikasi berada, misalnya: `app-dentalmysdc`.
   - **Application URL**: Pilih subdomain utama, yaitu: `app.dentalmysdc.web.id`.
   - **Application startup file**: Ketik `server.js`.
   - **Environment Variables** (di bawah formulir Setup Node.js App):
     - `APP_URL` = `https://app.dentalmysdc.web.id`
     - `SESSION_SECRET` = teks acak minimal 32 karakter (contoh dari `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
     - `CLINIC_ADMIN_PASSCODE` = kata sandi awal klaim pemilik klinik (`Super Admin`)
   - **Subdomain tambahan (`daftar.`, `tv.`, `cek.`)**: Arahkan Document Root subdomain tersebut di menu **Domains** / **Node.js App** ke folder aplikasi yang sama (`app-dentalmysdc`) agar semuanya berbagi satu database `clinic_db.json`.
5. Klik tombol **Create** di pojok kanan atas.
6. Halaman akan memuat status aplikasi. Klik tombol **Stop Application** terlebih dahulu sementara kita meng-upload file.

---

## Langkah 4: Upload File melalui File Manager

1. Kembali ke beranda cPanel, buka menu **File Manager**.
2. Masuk ke folder **Application root** yang Anda tentukan di Langkah 3 (misal: `/app-dentalmysdc` atau `/app.dentalmysdc.web.id`).
3. Klik tombol **Upload** di bilah atas.
4. Pilih file **`deploy-app.zip`**. Tunggu hingga progress bar berubah menjadi hijau (100%).
5. Kembali ke File Manager, klik kanan pada `deploy-app.zip` > pilih **Extract** > **Extract File(s)**.
6. Pastikan struktur di dalam folder tersebut adalah:
   ```text
   / (Application Root)
   ├── dist/
   │   ├── assets/
   │   ├── index.html
   │   └── ...
   ├── server.js
   ├── package.json
   └── .htaccess
   ```
7. Anda dapat menghapus file `deploy-app.zip` untuk menghemat ruang penyimpanan.

---

## Langkah 5: Konfigurasi File .htaccess untuk Routing SPA

File `.htaccess` adalah penentu utama agar:
1. Permintaan browser diarahkan ke aplikasi Node.js (Passenger).
2. Routing client-side React (seperti `/cek`, `/login`, `/workbench`) **tidak menghasilkan Error 404** saat halaman di-refresh oleh pengguna.

Pastikan file **`.htaccess`** di dalam folder root aplikasi Anda memiliki konfigurasi berikut:

```apache
# ==========================================
# KONFIGURASI ROUTING APLIKASI REACT MYDSC
# ==========================================

<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /

  # 1. Paksa koneksi aman HTTPS
  RewriteCond %{HTTPS} off
  RewriteRule ^(.*)$ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

  # 2. Jika file atau folder fisik nyata ada (misal di folder dist/assets), layani langsung
  RewriteCond %{REQUEST_FILENAME} -f [OR]
  RewriteCond %{REQUEST_FILENAME} -d
  RewriteRule ^ - [L]

  # 3. Fallback seluruh URL React Router ke index.html
  RewriteRule ^ index.html [L]
</IfModule>

# Caching aset statis di LiteSpeed / Apache
<IfModule mod_expires.c>
  ExpiresActive On
  ExpiresByType text/html "access plus 0 seconds"
  ExpiresByType text/css "access plus 1 year"
  ExpiresByType application/javascript "access plus 1 year"
  ExpiresByType image/svg+xml "access plus 1 month"
  ExpiresByType image/png "access plus 1 month"
</IfModule>
```

> 💡 **Cara Menampilkan File .htaccess di cPanel File Manager:**  
> Klik tombol **Settings** (ikon gerigi di pojok kanan atas File Manager) > Centang **Show Hidden Files (dotfiles)** > Klik **Save**.

---

## Langkah 6: Menjalankan NPM Install & Start Application

1. Buka kembali menu **Setup Node.js App** di cPanel.
2. Klik ikon pensil (Edit) pada aplikasi `app.dentalmysdc.web.id` yang tadi dibuat.
3. Di bagian **Detected configuration files**, Anda akan melihat file `package.json` terdeteksi.
4. Klik tombol **Run NPM Install**.
   - Tunggu beberapa saat sampai sistem selesai mengunduh dependensi (Express, dll.) ke server.
5. Setelah instalasi selesai, klik tombol **Start Application** (atau **Restart**).
6. Indikator status aplikasi akan berubah menjadi **RUNNING** (hijau).

---

## Langkah 7: Pengujian & Troubleshooting

### 1. Uji Coba Akses
- **Dashboard Dokter & Staf**: Buka `https://app.dentalmysdc.web.id`
- **Halaman Cek Antrian Pasien**: Buka `https://app.dentalmysdc.web.id/cek`
- **Cek Endpoint Health Server**: Buka `https://app.dentalmysdc.web.id/api/health`

### 2. Penanganan Masalah Umum (Troubleshooting):
- **Masalah: Tampil "Index of /"**
  - *Penyebab*: File `index.html` belum berada di dalam folder yang dibaca server, atau aplikasi Node.js belum dalam status *Running*.
  - *Solusi*: Pastikan `server.js` berjalan di menu Node.js App, atau jika menggunakan mode statis, keluarkan isi folder `dist/` langsung ke root folder subdomain.
- **Masalah: Error 404 saat refresh di halaman `/cek`**
  - *Penyebab*: Aturan rewrite di file `.htaccess` belum aktif.
  - *Solusi*: Pastikan file `.htaccess` ada dan `mod_rewrite` aktif di hosting Anda.
- **Masalah: Aplikasi crash / 503 Service Unavailable**
  - *Penyebab*: Port konflik atau versi Node.js tidak sesuai.
  - *Solusi*: Buka tab *Log* di menu Setup Node.js App untuk melihat pesan error spesifik, lalu pastikan versi Node.js yang dipilih adalah v20.x atau v18.x.
