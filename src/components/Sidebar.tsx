import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { getPortalLink } from '../utils/portalUrls';
import {
  Stethoscope,
  Building2,
  UserCheck,
  FileText,
  Receipt,
  Settings,
  QrCode,
  Tv,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  LogOut,
  Smartphone,
  Shield,
  ExternalLink
} from 'lucide-react';

interface SidebarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ currentPath, onNavigate }) => {
  const { user, isAdmin, isDoctor, isStaff, logout } = useAuth();

  // Desktop collapsed state (persisted in localStorage)
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mydsc_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  // Mobile drawer state
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);

  // Live count badges
  const [queueCount, setQueueCount] = useState<number>(0);
  const [clinicLogo, setClinicLogo] = useState<string | null>(null);
  const [clinicName, setClinicName] = useState<string>('MYDSC Dental');

  useEffect(() => {
    const updateStats = () => {
      api.getQueue().then((items) => {
        const active = items.filter((i) => i.status !== 'done' && i.status !== 'cancelled');
        setQueueCount(active.length);
      }).catch(() => {});
    };
    updateStats();
    const interval = setInterval(updateStats, 5000);

    api.getConfig().then((cfg) => {
      if (cfg.profile?.logoUrl) setClinicLogo(cfg.profile.logoUrl);
      if (cfg.profile?.name) setClinicName(cfg.profile.name);
    }).catch(() => {});

    return () => clearInterval(interval);
  }, []);

  const toggleCollapse = () => {
    const next = !isCollapsed;
    setIsCollapsed(next);
    try {
      localStorage.setItem('mydsc_sidebar_collapsed', String(next));
    } catch {}
  };

  const handleNavigate = (path: string) => {
    setMobileDrawerOpen(false);
    onNavigate(path);
  };

  // Role flags
  const isSuperAdminUser = Boolean(user?.roles.includes('super_admin'));
  const isDoctorUser = Boolean(user?.roles.includes('doctor'));
  const isStaffUser = Boolean(user?.roles.includes('staff'));
  const isAdminUser = Boolean(user?.roles.includes('admin') || isSuperAdminUser);

  // Role-Based Navigation Items
  const navItems = [
    // Dokter (Meja Kerja) & Admin / Super Admin (Pantau Klinik)
    ...((isDoctorUser || isAdminUser)
      ? [
          {
            id: 'workbench',
            label: isDoctorUser ? 'Meja Kerja Dokter Gigi' : 'Pantau Klinik & Antrean',
            shortLabel: isDoctorUser ? 'Meja Kerja' : 'Pantau Klinik',
            path: '/',
            icon: Building2,
            badge: queueCount > 0 ? `${queueCount}` : undefined,
            description: isDoctorUser
              ? 'Panggilan antrean & dental unit'
              : 'Ringkasan harian & status unit',
          },
        ]
      : []),
    // Dokter, Staf & Admin / Super Admin
    ...((isStaffUser || isDoctorUser || isAdminUser)
      ? [
          {
            id: 'registrations',
            label: 'Pendaftaran & Jadwal',
            shortLabel: 'Pendaftaran',
            path: '/pendaftaran',
            icon: UserCheck,
            description: 'Konfirmasi hadir & antrean masuk',
          },
        ]
      : []),
    // Dokter & Admin / Super Admin
    ...((isDoctorUser || isAdminUser)
      ? [
          {
            id: 'patients',
            label: isDoctorUser ? 'Pasien & Rekam Medis' : 'Direktori Pasien',
            shortLabel: isDoctorUser ? 'Pasien & RM' : 'Data Pasien',
            path: '/pasien',
            icon: FileText,
            description: isDoctorUser
              ? 'Odontogram 5-bidang & resep dokter'
              : 'Daftar pasien & kunjungan klinik',
          },
        ]
      : []),
    // Staf & Admin / Super Admin
    ...((isStaffUser || isAdminUser)
      ? [
          {
            id: 'cashier',
            label: 'Kasir & Billing',
            shortLabel: 'Kasir',
            path: '/kasir',
            icon: Receipt,
            description: 'Kwitansi & rincian pembayaran',
          },
        ]
      : []),
    // Dokter (khusus Pengaturan Display TV)
    ...(isDoctorUser && !isAdminUser
      ? [
          {
            id: 'tv-settings',
            label: 'Tampilan Display TV',
            shortLabel: 'Tampilan TV',
            path: '/pengaturan/tampilan',
            icon: Tv,
            description: 'Tema, suara panggil & running text',
          },
        ]
      : []),
    // Super Admin / Admin
    ...(isAdminUser
      ? [
          {
            id: 'settings',
            label: isSuperAdminUser ? 'Pengaturan Super Admin' : 'Pengaturan Klinik',
            shortLabel: 'Pengaturan',
            path: '/pengaturan',
            icon: isSuperAdminUser ? Shield : Settings,
            description: isSuperAdminUser
              ? 'Database, akun, tarif & konfigurasi'
              : 'Jadwal, tarif & tampilan TV',
          },
        ]
      : []),
  ];

  const cekPortal = getPortalLink('cek');
  const daftarPortal = getPortalLink('daftar');
  const tvPortal = getPortalLink('tv');

  // Public tools tailored by role — point directly to dedicated subdomains on production domains
  const publicTools = [
    {
      id: 'tracker',
      label: 'Cek Antrean Pasien (HP)',
      shortLabel: 'Cek Antrean Pasien',
      path: '/cek',
      href: cekPortal.href,
      isExternal: cekPortal.isExternalSubdomain,
      icon: Smartphone,
      highlight: true,
      hint: cekPortal.displayHost,
    },
    ...((isStaffUser || isDoctorUser || isAdminUser)
      ? [
          {
            id: 'kiosk',
            label: 'Kios Pendaftaran Pasien',
            shortLabel: 'Kios Tiket Mandiri',
            path: '/daftar',
            href: daftarPortal.href,
            isExternal: daftarPortal.isExternalSubdomain,
            icon: QrCode,
            hint: daftarPortal.displayHost,
          },
        ]
      : []),
    {
      id: 'tv',
      label: 'Layar TV Antrean',
      shortLabel: 'Display TV Antrean',
      path: '/tv',
      href: tvPortal.href,
      isExternal: tvPortal.isExternalSubdomain,
      icon: Tv,
      hint: tvPortal.displayHost,
    },
  ];

  // Format user role label
  const getUserRoleLabel = () => {
    if (!user) return 'Pengguna';
    if (user.roles.includes('super_admin')) return 'Super Admin (Owner)';
    if (user.roles.includes('doctor')) {
      return user.unitId ? `Dokter Gigi · Unit ${user.unitId}` : 'Dokter Gigi';
    }
    if (user.roles.includes('admin')) return 'Administrator Klinik';
    return 'Staf Front Office / Kasir';
  };

  return (
    <>
      {/* 1. TOP MOBILE HEADER (Hanya muncul di layar HP / Layar < md) */}
      <div className="md:hidden sticky top-0 z-40 bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="p-2 rounded-xl text-slate-700 hover:bg-slate-100 border border-slate-200 cursor-pointer transition-colors"
            aria-label="Buka menu navigasi"
          >
            <Menu className="w-5 h-5 text-teal-700" />
          </button>

          <div className="flex items-center gap-2" onClick={() => handleNavigate('/')}>
            {clinicLogo ? (
              <img src={clinicLogo} alt="Logo" className="w-8 h-8 rounded-lg object-contain bg-white border border-slate-100 p-0.5 shadow-xs shrink-0" />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold shadow-xs">
                <Stethoscope className="w-4 h-4" />
              </div>
            )}
            <div>
              <div className="text-sm font-extrabold text-slate-900 leading-tight">
                {clinicName}
              </div>
              <div className="text-[10px] text-teal-700 font-semibold leading-none">
                {getUserRoleLabel()}
              </div>
            </div>
          </div>
        </div>

        {/* Quick portal shortcut on mobile */}
        <div className="flex items-center gap-1.5">
          {cekPortal.isExternalSubdomain ? (
            <a
              href={cekPortal.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs font-bold"
              title="Cek Antrean Pasien"
            >
              <Smartphone className="w-3.5 h-3.5 text-teal-600" />
              <span>Cek Antrean</span>
            </a>
          ) : (
            <button
              onClick={() => handleNavigate('/cek')}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs font-bold cursor-pointer"
              title="Cek Antrean Pasien"
            >
              <Smartphone className="w-3.5 h-3.5 text-teal-600" />
              <span>Cek Antrean</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. MOBILE DRAWER BACKDROP & OVERLAY */}
      {mobileDrawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs transition-opacity"
          onClick={() => setMobileDrawerOpen(false)}
        />
      )}

      {/* 3. SIDEBAR CONTAINER (Desktop permanent + Mobile slide-over) */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-50 md:z-30 h-screen bg-white border-r border-slate-200 flex flex-col justify-between transition-all duration-200 ease-in-out shrink-0 select-none ${
          mobileDrawerOpen
            ? 'translate-x-0 w-72 shadow-2xl'
            : '-translate-x-full md:translate-x-0'
        } ${
          isCollapsed ? 'md:w-[72px]' : 'md:w-64'
        }`}
      >
        {/* TOP BRAND & TOGGLE SECTION */}
        <div className="p-3 border-b border-slate-100 flex items-center justify-between">
          <div
            onClick={() => handleNavigate(isDoctorUser || isAdminUser ? '/' : '/pendaftaran')}
            className={`flex items-center gap-2.5 cursor-pointer overflow-hidden transition-all ${
              isCollapsed ? 'justify-center w-full' : ''
            }`}
          >
            {clinicLogo ? (
              <img src={clinicLogo} alt="Logo" className="w-10 h-10 rounded-xl object-contain bg-white border border-slate-100 p-1 shadow-xs shrink-0" />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold shadow-sm shadow-teal-600/20 shrink-0">
                <Stethoscope className="w-5 h-5" />
              </div>
            )}
            {(!isCollapsed || mobileDrawerOpen) && (
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-slate-900 truncate leading-tight tracking-tight">
                  {clinicName}
                </div>
                <div className="text-[11px] text-teal-700 font-semibold truncate leading-tight">
                  Sistem Informasi Klinik
                </div>
              </div>
            )}
          </div>

          {/* Desktop Collapse Arrow Button */}
          <button
            type="button"
            onClick={toggleCollapse}
            className="hidden md:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer border border-transparent hover:border-slate-200"
            title={isCollapsed ? 'Tampilkan teks menu' : 'Ciutkan menu ke kiri'}
            aria-label="Ciutkan navigasi"
          >
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4 text-slate-600" />
            ) : (
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            )}
          </button>

          {/* Mobile Close Button */}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="md:hidden p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* SCROLLABLE NAV ITEMS */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
          {/* Main Work Navigation */}
          <div className="space-y-1">
            {(!isCollapsed || mobileDrawerOpen) && (
              <div className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                Fitur Kerja
              </div>
            )}

            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.path === '/'
                  ? currentPath === '/'
                  : currentPath.startsWith(item.path);

              return (
                <button
                  key={item.id}
                  onClick={() => handleNavigate(item.path)}
                  title={isCollapsed && !mobileDrawerOpen ? item.label : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold text-xs transition-all cursor-pointer relative group ${
                    isActive
                      ? 'bg-teal-600 text-white shadow-xs font-bold'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                  } ${isCollapsed && !mobileDrawerOpen ? 'justify-center px-0' : ''}`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-transform ${
                      isActive ? 'text-white' : 'text-slate-500 group-hover:text-teal-600'
                    }`}
                  />

                  {(!isCollapsed || mobileDrawerOpen) && (
                    <span className="truncate flex-1 text-left">{item.shortLabel}</span>
                  )}

                  {item.badge && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                        isActive
                          ? 'bg-white text-teal-800'
                          : 'bg-teal-100 text-teal-800'
                      } ${isCollapsed && !mobileDrawerOpen ? 'absolute top-1 right-1' : ''}`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Public & Patient Tools Section */}
          <div className="space-y-1 pt-2 border-t border-slate-100">
            {(!isCollapsed || mobileDrawerOpen) && (
              <div className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                Portal Pasien & Display
              </div>
            )}

            {publicTools.map((tool) => {
              const Icon = tool.icon;
              const isActive =
                !tool.isExternal &&
                (currentPath === tool.path || currentPath.startsWith(tool.path + '?'));

              const classNames = `w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-semibold text-xs transition-all cursor-pointer relative group ${
                tool.highlight
                  ? isActive
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'bg-teal-50/80 text-teal-900 border border-teal-200 hover:bg-teal-100'
                  : isActive
                  ? 'bg-slate-800 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
              } ${isCollapsed && !mobileDrawerOpen ? 'justify-center px-0' : ''}`;

              const innerContent = (
                <>
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      tool.highlight
                        ? isActive
                          ? 'text-white'
                          : 'text-teal-600'
                        : isActive
                        ? 'text-teal-300'
                        : 'text-slate-500 group-hover:text-slate-800'
                    }`}
                  />

                  {(!isCollapsed || mobileDrawerOpen) && (
                    <div className="truncate flex-1 text-left">
                      <div className="leading-tight flex items-center justify-between gap-1">
                        <span>{tool.shortLabel}</span>
                        {tool.isExternal && (
                          <ExternalLink className="w-3 h-3 opacity-50 group-hover:opacity-90 shrink-0" />
                        )}
                      </div>
                      <div className="text-[9px] text-slate-500 font-normal leading-none mt-0.5 truncate">
                        {tool.hint}
                      </div>
                    </div>
                  )}
                </>
              );

              if (tool.isExternal) {
                return (
                  <a
                    key={tool.id}
                    href={tool.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileDrawerOpen(false)}
                    title={isCollapsed && !mobileDrawerOpen ? `${tool.label} (${tool.hint})` : undefined}
                    className={classNames}
                  >
                    {innerContent}
                  </a>
                );
              }

              return (
                <button
                  key={tool.id}
                  onClick={() => handleNavigate(tool.path)}
                  title={isCollapsed && !mobileDrawerOpen ? tool.label : undefined}
                  className={classNames}
                >
                  {innerContent}
                </button>
              );
            })}
          </div>
        </div>

        {/* BOTTOM AUTHENTICATED USER PROFILE CARD */}
        <div className="p-2.5 border-t border-slate-200 bg-slate-50/70">
          {(!isCollapsed || mobileDrawerOpen) ? (
            <div className="p-2 bg-white border border-slate-200/90 rounded-2xl flex items-center justify-between gap-2 shadow-2xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                  {user?.name?.slice(0, 2).toUpperCase() || 'DR'}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate leading-tight">
                    {user?.name || 'Dokter/Staf'}
                  </div>
                  <div className="text-[10px] text-teal-700 font-semibold truncate leading-tight mt-0.5">
                    {getUserRoleLabel()}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  logout();
                  onNavigate('/login');
                }}
                className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer shrink-0"
                title="Keluar / Ganti Akun"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            /* Collapsed icon view */
            <div className="flex flex-col items-center gap-2">
              <div
                className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold text-xs shadow-2xs"
                title={`${user?.name || 'User'} (${getUserRoleLabel()})`}
              >
                {user?.name?.slice(0, 2).toUpperCase() || 'DR'}
              </div>
              <button
                type="button"
                onClick={() => {
                  logout();
                  onNavigate('/login');
                }}
                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                title="Keluar"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
