import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../api/client';
import { AuthUser } from '../api/types';
import {
  Stethoscope,
  UserCheck,
  Lock,
  ArrowRight,
  Delete,
  ShieldCheck,
  KeyRound,
  X,
  Eye,
  EyeOff,
} from 'lucide-react';

interface LoginPageProps {
  onSuccess: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess }) => {
  const { loginWithPin, loginWithPassword, claimAdminPassword } = useAuth();
  const { success, error } = useToast();

  const [users, setUsers] = useState<AuthUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>('doc-1');
  const [pin, setPin] = useState<string>('');
  const [mode, setMode] = useState<'email' | 'pin'>('email');

  // Username/Email login & first-run claim state (empty by default so outsiders see no account info)
  const [identifier, setIdentifier] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [adminClaimRequired, setAdminClaimRequired] = useState<boolean>(false);

  // Admin recovery guidance modal
  const [forgotModalOpen, setForgotModalOpen] = useState<boolean>(false);

  const hostname = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
  const cekHref = hostname.startsWith('app.')
    ? `https://cek.${hostname.slice(4)}`
    : hostname.startsWith('kasir.')
      ? `https://cek.${hostname.slice(6)}`
      : '/cek';

  useEffect(() => {
    let mounted = true;
    api
      .getAuthStatus()
      .then((status) => {
        if (mounted) {
          const claimNeeded = Boolean(status?.adminClaimRequired);
          setAdminClaimRequired(claimNeeded);
          if (claimNeeded) {
            setIdentifier((prev) => prev || 'admin@dentalmysdc.web.id');
          }
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  // Load quick-PIN user cards only when user switches to PIN tab
  useEffect(() => {
    if (mode !== 'pin' || users.length > 0) return;
    let mounted = true;
    api
      .getAuthUsers()
      .then((data) => {
        if (mounted) {
          setUsers(data);
          if (data.length > 0 && !data.some((u) => u.id === selectedUserId)) {
            setSelectedUserId(data[0].id);
          }
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [mode, users.length, selectedUserId]);

  const selectedUser = users.find((u) => u.id === selectedUserId);

  const handleKeyPress = (digit: string) => {
    if (pin.length < 6) {
      const nextPin = pin + digit;
      setPin(nextPin);
      if (nextPin.length === 6) {
        submitPin(nextPin);
      }
    }
  };

  const handleDelete = () => {
    setPin((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setPin('');
  };

  const submitPin = async (pinValue: string) => {
    setLoading(true);
    try {
      await loginWithPin(selectedUserId, pinValue);
      success(`Selamat datang kembali, ${selectedUser?.name || 'Dokter/Staf'}!`);
      onSuccess();
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'PIN salah.');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = identifier.trim();
    if (!cleanId) {
      error('Masukkan Username atau Email akun Anda.');
      return;
    }

    setLoading(true);
    try {
      if (adminClaimRequired) {
        if (password.length < 8) {
          throw new Error('Kata sandi Admin minimal 8 karakter.');
        }
        if (password !== confirmPassword) {
          throw new Error('Konfirmasi kata sandi tidak cocok.');
        }
        await claimAdminPassword(password, cleanId);
        success('Sandi Admin berhasil dibuat dan sesi aktif!');
        onSuccess();
        return;
      }

      await loginWithPassword(cleanId, password);
      success('Login berhasil! Selamat bekerja.');
      onSuccess();
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'Username/email atau kata sandi tidak cocok.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 font-sans selection:bg-teal-500 selection:text-white">
      <div className="max-w-md w-full space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="w-16 h-16 bg-teal-600 rounded-3xl flex items-center justify-center text-white mx-auto shadow-md shadow-teal-600/20">
            <Stethoscope className="w-9 h-9" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Praktek Mandiri Dokter Gigi MYDSC
          </h1>
          <p className="text-xs font-semibold text-teal-700">
            Portal Internal Dokter & Staf (Sistem Terproteksi)
          </p>
        </div>

        {/* Pure White Card */}
        <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-sm space-y-5">
          {/* Mode Switcher */}
          <div className="flex p-1 bg-slate-100 border border-slate-200 rounded-2xl text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setMode('email')}
              className={`flex-1 py-2 rounded-xl transition-all cursor-pointer ${
                mode === 'email'
                  ? 'bg-white text-teal-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Username & Sandi
            </button>
            <button
              type="button"
              onClick={() => setMode('pin')}
              className={`flex-1 py-2 rounded-xl transition-all cursor-pointer ${
                mode === 'pin'
                  ? 'bg-white text-teal-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              PIN Cepat (Klinik)
            </button>
          </div>

          {/* TAB 1 (DEFAULT): USERNAME / EMAIL & SANDI */}
          {mode === 'email' && (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              {adminClaimRequired && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                    <span>Aktivasi Kata Sandi Admin Pertama Kali</span>
                  </div>
                  <p className="leading-relaxed">
                    Kata sandi Admin belum diatur. Buat kata sandi baru (minimal 8 karakter) untuk mengamankan login Admin, lalu Anda dapat mengatur username & sandi dokter/staf di Pengaturan.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Username atau Email
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    autoComplete="username"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Contoh: superadmin atau drg.miftah"
                    className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    {adminClaimRequired ? 'Buat Kata Sandi Admin Baru' : 'Kata Sandi'}
                  </label>
                  {!adminClaimRequired && (
                    <button
                      type="button"
                      onClick={() => setForgotModalOpen(true)}
                      className="text-[11px] font-bold text-teal-700 hover:text-teal-800 hover:underline cursor-pointer"
                    >
                      Lupa Kata Sandi?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={adminClaimRequired ? 'new-password' : 'current-password'}
                    required
                    minLength={adminClaimRequired ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={adminClaimRequired ? 'Minimal 8 karakter' : 'Masukkan kata sandi Anda'}
                    className="w-full text-xs pl-9 pr-9 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {adminClaimRequired && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Konfirmasi Kata Sandi Admin
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi kata sandi baru"
                      className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white font-bold rounded-xl text-xs transition-colors shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <span>{adminClaimRequired ? 'Aktifkan Sandi Admin & Masuk' : 'Masuk ke Sistem'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* TAB 2: PIN 6-DIGIT (UNTUK KEYPAD DI KLINIK) */}
          {mode === 'pin' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Pilih Akun Praktik:
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {users.map((u) => {
                    const isSelected = selectedUserId === u.id;
                    const isStaff = u.roles.includes('staff');

                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          setSelectedUserId(u.id);
                          setPin('');
                        }}
                        className={`p-2.5 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer ${
                          isSelected
                            ? 'border-teal-600 bg-teal-50/70 shadow-2xs'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs ${
                              isSelected
                                ? 'bg-teal-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {u.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="text-xs font-extrabold text-slate-900 leading-tight">
                              {u.name}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {u.title ||
                                (u.roles.includes('super_admin')
                                  ? 'Owner / Super Admin'
                                  : u.roles.includes('doctor')
                                  ? `Dokter Gigi · Unit ${u.unitId || 1}`
                                  : isStaff
                                  ? 'Front Office'
                                  : 'Admin Klinik')}
                            </div>
                          </div>
                        </div>

                        {isSelected && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-600 text-white">
                            Aktif
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* PIN Display */}
              <div className="space-y-1.5 pt-1">
                <label className="block text-center text-xs font-bold text-slate-700">
                  Masukkan PIN 6-Digit:
                </label>
                <div className="flex justify-center gap-2">
                  {[0, 1, 2, 3, 4, 5].map((idx) => (
                    <div
                      key={idx}
                      className={`w-9 h-11 rounded-xl border-2 flex items-center justify-center text-lg font-black transition-all ${
                        pin[idx]
                          ? 'border-teal-600 bg-teal-50 text-teal-800 scale-105'
                          : 'border-slate-200 bg-slate-50 text-slate-300'
                      }`}
                    >
                      {pin[idx] ? '●' : ''}
                    </div>
                  ))}
                </div>
              </div>

              {/* Touch Numeric Keypad */}
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleKeyPress(num)}
                    disabled={loading}
                    className="h-12 bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-slate-200 text-xl font-black font-mono text-slate-800 rounded-2xl transition-all flex items-center justify-center cursor-pointer select-none shadow-2xs active:scale-95"
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleClear}
                  className="h-12 text-xs font-bold text-slate-500 hover:bg-slate-100 border border-slate-200 rounded-2xl flex items-center justify-center cursor-pointer select-none"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => handleKeyPress('0')}
                  disabled={loading}
                  className="h-12 bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-slate-200 text-xl font-black font-mono text-slate-800 rounded-2xl transition-all flex items-center justify-center cursor-pointer select-none shadow-2xs active:scale-95"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="h-12 text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-2xl flex items-center justify-center cursor-pointer select-none"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {/* Security Guarantee Notice */}
          <div className="pt-3 border-t border-slate-100 text-center space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[10px] text-slate-500 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
              <span>Akses tertutup khusus personel klinik · Batas 5x percobaan salah (5 menit)</span>
            </div>
          </div>
        </div>

        {/* Public Portal Quick Link (points to cek.<domain> when accessed on app.* subdomain) */}
        <div className="text-center space-y-1">
          <p className="text-[11px] text-slate-400">
            Pasien ingin cek giliran antrean?{' '}
            <a href={cekHref} className="font-bold text-teal-700 hover:underline">
              Buka Portal Antrean Pasien
            </a>
          </p>
        </div>
      </div>

      {/* MODAL PANDUAN PEMULIHAN AKSES ADMIN */}
      {forgotModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900">Pemulihan Akses Klinik</h3>
              </div>
              <button
                type="button"
                onClick={() => setForgotModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
              <p>
                Demi keamanan data rekam medis pasien, reset sandi atau PIN tidak dibuka melalui formulir publik.
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li>
                  <strong>Untuk Dokter / Staf:</strong> Minta Administrator Klinik mengatur ulang kata sandi atau PIN Anda melalui menu{' '}
                  <span className="font-semibold text-slate-800">Pengaturan → Manajemen Pengguna</span>.
                </li>
                <li>
                  <strong>Untuk Pemilik / Super Admin:</strong> Anda dapat mengatur{' '}
                  <code className="bg-slate-100 px-1 py-0.5 rounded font-mono text-[11px]">CLINIC_ADMIN_PASSCODE</code>{' '}
                  pada environment server (.env) lalu restart aplikasi.
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => setForgotModalOpen(false)}
              className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl text-xs shadow-xs cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
