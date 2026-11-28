import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  Tv, 
  RotateCcw, 
  LogOut, 
  Stethoscope, 
  QrCode,
  CheckCircle2,
  Menu,
  X,
  HelpCircle,
  FileText,
  UserCheck,
  ShieldCheck,
  Building2,
  Users,
  Settings,
  ChevronRight,
  Sparkles,
  ArrowRight,
  MessageSquare,
  Volume2,
  Receipt
} from 'lucide-react';
import { resetMockData } from '../api/client';
import { useToast } from '../context/ToastContext';
import { getPortalLink } from '../utils/portalUrls';

interface NavbarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentPath,
  onNavigate,
}) => {
  const { user, isAdmin, isDoctor, isStaff, logout } = useAuth();
  const { success } = useToast();

  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [guideModalOpen, setGuideModalOpen] = useState<boolean>(false);
  const daftarPortal = getPortalLink('daftar');
  const tvPortal = getPortalLink('tv');

  const handleReset = () => {
    if (window.confirm('Reset data antrean demo ke kondisi awal (Sesi B 14 pasien)?')) {
      resetMockData();
      success('Data antrean dan mock berhasil di-reset.');
      window.location.reload();
    }
  };

  const handleNavigate = (path: string) => {
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4 h-16">
          {/* Zone 1: Brand wordmark & Mobile Burger */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Hamburger button for mobile (< lg) */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer border border-slate-200"
              aria-label="Menu navigasi"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <button
              onClick={() => handleNavigate('/')}
              className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-lg p-1 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold text-lg shadow-sm shadow-teal-600/20">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div>
                <div className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap leading-tight">
                  Praktek Dokter Gigi MYDSC
                </div>
                <div className="text-[11px] text-teal-700 font-semibold leading-none">
                  Dental Unit 1 & 2 · Sistem Antrean & Rekam Medis
                </div>
              </div>
            </button>
          </div>

          {/* Zone 2: Navigation Links (Desktop lg+) */}
          <nav className="hidden lg:flex items-center gap-1.5 text-sm font-semibold">
            <button
              onClick={() => handleNavigate('/')}
              className={`px-3.5 py-2 rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                currentPath === '/'
                  ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              {isDoctor ? 'Meja Kerja' : isAdmin ? 'Pantau Klinik' : 'Meja Kerja'}
            </button>

            <button
              onClick={() => handleNavigate('/pendaftaran')}
              className={`px-3.5 py-2 rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                currentPath === '/pendaftaran'
                  ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Pendaftaran
            </button>

            <button
              onClick={() => handleNavigate('/pasien')}
              className={`px-3.5 py-2 rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                currentPath.startsWith('/pasien')
                  ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Pasien & RM
            </button>

            <button
              onClick={() => handleNavigate('/kasir')}
              className={`px-3.5 py-2 rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                currentPath.startsWith('/kasir')
                  ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Kasir & Billing
            </button>

            {(isAdmin || isDoctor) && (
              <button
                onClick={() => handleNavigate(isAdmin ? '/pengaturan' : '/pengaturan/tampilan')}
                className={`px-3.5 py-2 rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                  currentPath.startsWith('/pengaturan')
                    ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {isAdmin ? 'Pengaturan' : 'Tampilan TV'}
              </button>
            )}

            <div className="h-4 w-px bg-slate-200 mx-1" />

            {/* Quick link to Walkin / Booking Form */}
            {daftarPortal.isExternalSubdomain ? (
              <a
                href={daftarPortal.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap border text-teal-800 bg-teal-50/80 border-teal-200 hover:bg-teal-100"
                title={`Buka Kios Pasien (${daftarPortal.displayHost})`}
              >
                <QrCode className="w-3.5 h-3.5 text-teal-600" />
                <span>Form Pasien</span>
              </a>
            ) : (
              <button
                onClick={() => handleNavigate('/daftar')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer border ${
                  currentPath === '/daftar'
                    ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                    : 'text-teal-800 bg-teal-50/80 border-teal-200 hover:bg-teal-100'
                }`}
                title="Form Mandiri Pasien Walk-in (Scan QR Resepsionis)"
              >
                <QrCode className="w-3.5 h-3.5 text-teal-600" />
                <span>Form Pasien</span>
              </button>
            )}

            {/* Quick link to TV Display */}
            {tvPortal.isExternalSubdomain ? (
              <a
                href={tvPortal.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shadow-xs"
                title={`Buka Layar TV (${tvPortal.displayHost})`}
              >
                <Tv className="w-3.5 h-3.5 text-teal-400" />
                <span>Display TV</span>
              </a>
            ) : (
              <button
                onClick={() => handleNavigate('/tv')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shadow-xs cursor-pointer"
                title="Buka Layar TV Antrean Ruang Tunggu"
              >
                <Tv className="w-3.5 h-3.5 text-teal-400" />
                <span>Display TV</span>
              </button>
            )}
          </nav>

          {/* Zone 3: User Switcher, Guide & Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Guide Button */}
            <button
              type="button"
              onClick={() => setGuideModalOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
              title="Panduan alur sistem & cara mencoba fitur"
            >
              <HelpCircle className="w-4 h-4 text-teal-600" />
              <span className="hidden sm:inline">Panduan Demo</span>
            </button>

            {/* Active User Badge */}
            {user && (
              <div className="text-xs bg-white text-slate-800 border border-slate-200 rounded-xl py-1.5 px-3 font-semibold shadow-2xs max-w-[160px] sm:max-w-none truncate">
                {user.name}
              </div>
            )}

            {/* Role pill indicator */}
            {user && (
              <div className="hidden xl:flex items-center">
                <span
                  className={`text-[11px] px-2.5 py-1 rounded-xl font-bold border ${
                    user.unitId === 1
                      ? 'bg-teal-50 text-teal-800 border-teal-200'
                      : user.unitId === 2
                      ? 'bg-sky-50 text-sky-800 border-sky-200'
                      : 'bg-amber-50 text-amber-900 border-amber-200'
                  }`}
                >
                  {user.roles.includes('super_admin')
                    ? 'Owner · Super Admin'
                    : user.roles.includes('doctor')
                    ? `Unit ${user.unitId || 1} (Dokter Gigi)`
                    : user.roles.includes('admin')
                    ? 'Admin Klinik'
                    : 'Staf Pendaftaran'}
                </span>
              </div>
            )}

            {/* Reset Mock */}
            <button
              onClick={handleReset}
              className="p-2 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer border border-transparent hover:border-slate-200"
              title="Reset Data Antrean Demo (Sesi B)"
              aria-label="Reset Data Demo"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {/* Logout button */}
            <button
              onClick={() => {
                logout();
                onNavigate('/login');
              }}
              className="p-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer border border-transparent hover:border-rose-200"
              title="Keluar / Ganti Akun"
              aria-label="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer Dropdown */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2 shadow-lg animate-in slide-in-from-top-2">
            <div className="grid grid-cols-2 gap-2 text-xs font-bold">
              <button
                onClick={() => handleNavigate('/')}
                className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer ${
                  currentPath === '/'
                    ? 'bg-teal-50 text-teal-800 border-teal-200'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <Building2 className="w-4 h-4 text-teal-600" />
                <span>Meja Kerja</span>
              </button>

              <button
                onClick={() => handleNavigate('/pendaftaran')}
                className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer ${
                  currentPath === '/pendaftaran'
                    ? 'bg-teal-50 text-teal-800 border-teal-200'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <UserCheck className="w-4 h-4 text-teal-600" />
                <span>Pendaftaran</span>
              </button>

              <button
                onClick={() => handleNavigate('/pasien')}
                className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer ${
                  currentPath.startsWith('/pasien')
                    ? 'bg-teal-50 text-teal-800 border-teal-200'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <FileText className="w-4 h-4 text-teal-600" />
                <span>Pasien & RM</span>
              </button>

              <button
                onClick={() => handleNavigate('/kasir')}
                className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer ${
                  currentPath.startsWith('/kasir')
                    ? 'bg-teal-50 text-teal-800 border-teal-200'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <Receipt className="w-4 h-4 text-teal-600" />
                <span>Kasir & Billing</span>
              </button>

              {(isAdmin || isDoctor) && (
                <button
                  onClick={() => handleNavigate(isAdmin ? '/pengaturan' : '/pengaturan/tampilan')}
                  className={`p-2.5 rounded-xl border flex items-center gap-2 cursor-pointer ${
                    currentPath.startsWith('/pengaturan')
                      ? 'bg-teal-50 text-teal-800 border-teal-200'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  <Settings className="w-4 h-4 text-teal-600" />
                  <span>{isAdmin ? 'Pengaturan' : 'Tampilan TV'}</span>
                </button>
              )}

              {daftarPortal.isExternalSubdomain ? (
                <a
                  href={daftarPortal.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-xl border border-teal-200 bg-teal-50 text-teal-900 flex items-center gap-2"
                >
                  <QrCode className="w-4 h-4 text-teal-700" />
                  <span>Form Walk-in</span>
                </a>
              ) : (
                <button
                  onClick={() => handleNavigate('/daftar')}
                  className="p-2.5 rounded-xl border border-teal-200 bg-teal-50 text-teal-900 flex items-center gap-2 cursor-pointer"
                >
                  <QrCode className="w-4 h-4 text-teal-700" />
                  <span>Form Walk-in</span>
                </button>
              )}

              {tvPortal.isExternalSubdomain ? (
                <a
                  href={tvPortal.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-xl bg-slate-900 text-white flex items-center gap-2"
                >
                  <Tv className="w-4 h-4 text-teal-400" />
                  <span>Display TV</span>
                </a>
              ) : (
                <button
                  onClick={() => handleNavigate('/tv')}
                  className="p-2.5 rounded-xl bg-slate-900 text-white flex items-center gap-2 cursor-pointer"
                >
                  <Tv className="w-4 h-4 text-teal-400" />
                  <span>Display TV</span>
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Panduan Alur & Demo Interaktif Modal */}
      {guideModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-2xl w-full p-6 sm:p-7 shadow-2xl space-y-5 my-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 font-bold">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Panduan Alur Sistem Klinik MYDSC
                  </h3>
                  <p className="text-xs text-slate-500">
                    Langkah mudah mencoba fitur aplikasi dari pendaftaran hingga rekam medis
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Step 1: Pendaftaran */}
              <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px]">1</span>
                  <span>Pendaftaran Pasien (100% Mandiri Lokal atau Opsional WA)</span>
                </div>
                <p className="text-slate-600 leading-relaxed pl-7">
                  - <strong>Mode 100% Lokal Mandiri:</strong> Pasien mendaftar di loket kasir/resepsionis (<code>/pendaftaran</code>) atau menggunakan tablet antrean mandiri (<code>/daftar</code>) dan mencetak tiket antrean fisik ke printer thermal tanpa perlu WhatsApp atau internet.
                  <br />
                  - <strong>WhatsApp (Opsional):</strong> Jika diaktifkan, di halaman <strong>Meja Kerja</strong> Kolom 2 tersedia tombol uji pendaftaran pesan WhatsApp.
                </p>
              </div>

              {/* Step 2: Konfirmasi & Tanda Hadir */}
              <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px]">2</span>
                  <span>Front Office: Konfirmasi & Kedatangan</span>
                </div>
                <p className="text-slate-600 leading-relaxed pl-7">
                  - Staf mengonfirmasi janji temu di Kolom 2 Meja Kerja (atau halaman <strong>Pendaftaran</strong>).
                  <br />
                  - Saat pasien tiba di klinik, staf/dokter menekan tombol <strong>"Tandai Hadir"</strong> sehingga statusnya berubah menjadi <code>Hadir di Ruang Tunggu</code>.
                </p>
              </div>

              {/* Step 3: Panggilan TV */}
              <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px]">3</span>
                  <span>Pemanggilan Antrean & Display TV Tanpa Nama</span>
                </div>
                <p className="text-slate-600 leading-relaxed pl-7">
                  - Buka halaman <strong>Display TV</strong> (<code>/tv</code>) di tab terpisah.
                  <br />
                  - Saat dokter menekan <strong>"Panggil Berikutnya"</strong> di Meja Kerja, bel speaker klinik berbunyi, TV mengumumkan nomor antrean otomatis dengan suara berbahasa Indonesia, dan <strong>nama pasien tidak pernah ditampilkan di TV demi privasi</strong> (hanya nomor antrean seperti <code>B03</code>).
                </p>
              </div>

              {/* Step 4: Rekam Medis & Odontogram */}
              <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px]">4</span>
                  <span>Pemeriksaan Klinis & Odontogram 5-Permukaan</span>
                </div>
                <p className="text-slate-600 leading-relaxed pl-7">
                  - Di Meja Kerja Kolom 3, dokter dapat membuka <strong>Odontogram Interaktif FDI</strong>, menandai gigi yang diperiksa (Dewasa 11–48 / Anak 51–85), memilih bidang karies/tambalan (O, M, D, B, L), lalu menyimpan rekam medis.
                  <br />
                  - Riwayat alergi obat dan penyakit sistemik pasien akan langsung tampil sebagai peringatan merah.
                </p>
              </div>

              {/* Step 5: Cetak & Ekspor */}
              {/* Step 5: Cetak Resume & Resep */}
              <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px]">5</span>
                  <span>Cetak Resume Medis & Lembar Resep Dokter (R/)</span>
                </div>
                <p className="text-slate-600 leading-relaxed pl-7">
                  - Di menu <strong>Pasien & RM</strong> atau <strong>Meja Kerja</strong>, dokter dapat mencetak <strong>Resume Medis A4</strong> dan <strong>Lembar Resep Dokter Gigi (R/)</strong> standar langsung ke printer fisik klinik.
                  <br />
                  - Dokter juga dapat menyalin ringkasan resume medis langsung ke clipboard tanpa butuh akses WhatsApp.
                </p>
              </div>

              {/* Step 6: Kasir & Billing */}
              <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px]">6</span>
                  <span>Kasir, Billing & Kwitansi Pembayaran</span>
                </div>
                <p className="text-slate-600 leading-relaxed pl-7">
                  - Buka menu <strong>Kasir & Billing</strong> (<code>/kasir</code>). Setelah dokter selesai merawat pasien, tagihan otomatis masuk ke tab <em>Menunggu Bayar</em>.
                  <br />
                  - Kasir memproses pembayaran (Tunai, QRIS, Debit), menghitung diskon dan uang kembalian secara otomatis, lalu mencetak <strong>Kwitansi Resmi</strong> bertanda tangan kasir.
                </p>
              </div>

              {/* Step 7: Analitik & Pengaturan */}
              <div className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                  <span className="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px]">7</span>
                  <span>Analitik Kinerja Klinik, Ekspor CSV & PWA</span>
                </div>
                <p className="text-slate-600 leading-relaxed pl-7">
                  - Di menu <strong>Pengaturan &gt; Statistik & Laporan</strong> (<code>/pengaturan/laporan</code>), pantau grafik volume sesi, utilisasi kursi gigi, dan preferensi pembayaran.
                  <br />
                  - Unduh 5 jenis berkas CSV dengan UTF-8 BOM, uji latensi koneksi API backend, dan pasang aplikasi sebagai <strong>PWA Standalone</strong> di tablet dental unit.
                </p>
              </div>

              {/* Roles Testing Tip */}
              <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs">
                <strong>💡 Tips Multi-Peran Terpisah:</strong> Akun klinik dipisah sesuai tugasnya: <strong>Super Admin (Owner)</strong> untuk database, pengguna & kasir; <strong>drg. Miftah / drg. Yeyeh (Dokter)</strong> khusus pasien, pendaftaran & TV; serta <strong>Staf Pendaftaran</strong> untuk front office & kasir.
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Saya Mengerti, Mulai Eksplorasi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
