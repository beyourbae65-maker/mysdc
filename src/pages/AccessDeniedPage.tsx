import React from 'react';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, ArrowLeft, LogIn, Users } from 'lucide-react';

interface AccessDeniedPageProps {
  requiredRole?: string;
  onNavigate: (path: string) => void;
}

export const AccessDeniedPage: React.FC<AccessDeniedPageProps> = ({
  requiredRole = 'Administrator',
  onNavigate,
}) => {
  const { user } = useAuth();

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'super_admin':
        return 'bg-purple-100 text-purple-800 border-purple-300';
      case 'admin':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'doctor':
        return 'bg-teal-50 text-teal-700 border-teal-200';
      case 'staff':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'super_admin':
        return 'Super Admin (Owner)';
      case 'admin':
        return 'Administrator';
      case 'doctor':
        return 'Dokter Gigi';
      case 'staff':
        return 'Staf Pendaftaran';
      default:
        return role;
    }
  };

  return (
    <div className="min-h-[80vh] bg-white flex items-center justify-center p-4 sm:p-6 font-sans">
      <div className="max-w-lg w-full bg-white rounded-3xl border border-slate-200/90 shadow-sm p-6 sm:p-8 space-y-6 text-center">
        {/* Shield Icon */}
        <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center mx-auto shadow-xs">
          <ShieldAlert className="w-9 h-9" />
        </div>

        {/* Title & Description */}
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">
            Akses Dibatasi
          </span>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Tidak Memiliki Izin Akses
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Halaman ini memerlukan hak akses <span className="font-semibold text-slate-900">{requiredRole}</span>.
            Peran akun Anda saat ini tidak memiliki kewenangan untuk membuka modul ini.
          </p>
        </div>

        {/* Current Active Account Card */}
        {user && (
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 text-left space-y-2">
            <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Akun Aktif Saat Ini:
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-slate-900 text-sm">{user.name}</div>
                <div className="text-xs text-slate-500">{user.title || (user.unitId ? `Dental Unit ${user.unitId}` : 'Front Office')}</div>
              </div>
              <div className="flex flex-wrap gap-1 justify-end">
                {user.roles.map((r) => (
                  <span
                    key={r}
                    className={`px-2 py-0.5 rounded-lg text-xs font-bold border ${getRoleBadge(r)}`}
                  >
                    {getRoleLabel(r)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Navigation & Action Options */}
        <div className="space-y-3 pt-2">
          <button
            onClick={() => onNavigate('/')}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm shadow-xs transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Meja Kerja</span>
          </button>

          <button
            onClick={() => onNavigate('/pendaftaran')}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-sm transition-colors cursor-pointer"
          >
            <Users className="w-4 h-4 text-slate-500" />
            <span>Buka Pendaftaran</span>
          </button>

          <button
            onClick={() => onNavigate('/login')}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-semibold text-sm transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4 text-rose-600" />
            <span>Keluar & Masuk dengan Akun Lain</span>
          </button>
        </div>
      </div>
    </div>
  );
};
