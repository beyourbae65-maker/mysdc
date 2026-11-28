/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { Sidebar } from './components/Sidebar';
import { WorkbenchPage } from './pages/WorkbenchPage';
import { DisplayTvPage } from './pages/DisplayTvPage';
import { WalkInPage } from './pages/WalkInPage';
import { PatientQueueTrackerPage } from './pages/PatientQueueTrackerPage';
import { RegistrationsPage } from './pages/RegistrationsPage';
import { PatientsPage } from './pages/PatientsPage';
import { SettingsPage } from './pages/SettingsPage';
import { CashierPage } from './pages/CashierPage';
import { LoginPage } from './pages/LoginPage';
import { AccessDeniedPage } from './pages/AccessDeniedPage';
import { api, USE_MOCK } from './api/client';
import { getPortalLink, getSubdomainRole } from './utils/portalUrls';
import { ExternalLink, ArrowLeft } from 'lucide-react';

function MainRouter() {
  const { isAuthenticated, isAuthLoading, isSuperAdmin, isAdmin, isDoctor } = useAuth();

  // Simple client-side path handling
  const [currentPath, setCurrentPath] = useState<string>(() => {
    return window.location.pathname || '/';
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mydsc_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // Sync dark class on root html (default is light/white)
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('mydsc_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('mydsc_theme', 'light');
    }
  }, [darkMode]);

  // Handle browser popstate
  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Background 60s WhatsApp H-1 hour reminder scheduler (specifically active in client/mock mode)
  useEffect(() => {
    if (!isAuthenticated || !USE_MOCK) return;
    const runScan = () => {
      api.triggerWhatsAppReminderScan().catch(() => {});
    };
    runScan();
    const timer = setInterval(runScan, 60 * 1000);
    return () => clearInterval(timer);
  }, [isAuthenticated]);

  const navigate = (path: string) => {
    window.history.pushState({}, '', path);
    setCurrentPath(path);
    window.scrollTo(0, 0);
  };

  // Subdomain detection (tv., daftar., kasir., cek., app.)
  const subdomainRole = getSubdomainRole();
  const isTvSubdomain = subdomainRole === 'tv';
  const isDaftarSubdomain = subdomainRole === 'daftar';
  const isCekSubdomain = subdomainRole === 'cek';
  const isKasirSubdomain = subdomainRole === 'kasir';
  const isAppDomainLock = subdomainRole === 'app' || isKasirSubdomain;

  // Normalize stray /login or /index.html paths on dedicated public subdomains
  useEffect(() => {
    if (
      (isDaftarSubdomain || isCekSubdomain || isTvSubdomain) &&
      (currentPath === '/login' || currentPath === '/index.html')
    ) {
      window.history.replaceState({}, '', `/${window.location.search || ''}`);
      setCurrentPath('/');
    }
  }, [isDaftarSubdomain, isCekSubdomain, isTvSubdomain, currentPath]);

  // On app.* / kasir.* subdomains, ALL routes require authentication (force straight to /login).
  // Public routes (/tv, /daftar, /cek) stay accessible on their dedicated subdomains or dev preview URLs.
  const isPublicRoute = !isAppDomainLock && Boolean(
    currentPath === '/tv' ||
    currentPath.startsWith('/tv') ||
    currentPath === '/daftar' ||
    currentPath.startsWith('/daftar') ||
    currentPath === '/cek' ||
    currentPath.startsWith('/cek') ||
    currentPath === '/status' ||
    currentPath.startsWith('/status') ||
    currentPath === '/antrean-saya' ||
    currentPath.startsWith('/antrean-saya') ||
    isTvSubdomain ||
    isDaftarSubdomain ||
    isCekSubdomain
  );

  // STRICT ROOT-LEVEL AUTHENTICATION GUARD (never triggers on dedicated public subdomains):
  useEffect(() => {
    if (isAuthLoading || isDaftarSubdomain || isCekSubdomain || isTvSubdomain) return;
    if (!isAuthenticated && !isPublicRoute && currentPath !== '/login') {
      window.history.replaceState({}, '', '/login');
      setCurrentPath('/login');
    }
  }, [isAuthLoading, isAuthenticated, isPublicRoute, currentPath, isDaftarSubdomain, isCekSubdomain, isTvSubdomain]);

  // If already authenticated and on /login, redirect to main workbench
  useEffect(() => {
    if (isAuthLoading || isDaftarSubdomain || isCekSubdomain || isTvSubdomain) return;
    if (isAuthenticated && currentPath === '/login') {
      window.history.replaceState({}, '', isKasirSubdomain ? '/kasir' : '/');
      setCurrentPath(isKasirSubdomain ? '/kasir' : '/');
    }
  }, [isAuthLoading, isAuthenticated, currentPath, isKasirSubdomain, isDaftarSubdomain, isCekSubdomain, isTvSubdomain]);

  // 1. Dedicated Subdomain Locks (ALWAYS render directly regardless of path/refresh, NEVER show login)
  if (isTvSubdomain) {
    return <DisplayTvPage isPreview={currentPath === '/tv/preview'} />;
  }
  if (isDaftarSubdomain) {
    return <WalkInPage />;
  }
  if (isCekSubdomain) {
    return <PatientQueueTrackerPage />;
  }

  // 2. Path-based Public Routes (local dev / preview URLs when not on app.*/kasir.*)
  if ((!isAppDomainLock || isAuthenticated) && currentPath === '/tv/preview') {
    return <DisplayTvPage onBack={() => navigate('/pengaturan')} isPreview={true} />;
  }
  if (!isAppDomainLock && (currentPath === '/tv' || currentPath.startsWith('/tv?'))) {
    return <DisplayTvPage onBack={() => navigate('/')} />;
  }
  if (!isAppDomainLock && (currentPath === '/daftar' || currentPath.startsWith('/daftar?'))) {
    return <WalkInPage onBack={() => navigate('/')} />;
  }
  if (
    !isAppDomainLock &&
    (currentPath === '/cek' ||
      currentPath.startsWith('/cek?') ||
      currentPath === '/status' ||
      currentPath.startsWith('/status?') ||
      currentPath === '/antrean-saya' ||
      currentPath.startsWith('/antrean-saya?'))
  ) {
    return <PatientQueueTrackerPage onBack={() => navigate('/')} />;
  }

  // 3. Wait while verifying existing HttpOnly cookie session on browser refresh
  if (isAuthLoading && !isPublicRoute) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-10 h-10 rounded-full border-4 border-teal-200 border-t-teal-600 animate-spin" />
          <p className="text-sm font-semibold text-slate-700">Memulihkan sesi klinik...</p>
        </div>
      </div>
    );
  }

  // 4. Force Login for all protected routes (and all paths on app.* subdomain)
  if (!isAuthenticated || currentPath === '/login') {
    return <LoginPage onSuccess={() => navigate(isKasirSubdomain ? '/kasir' : '/')} />;
  }

  // Effective path (if on kasir subdomain and at root, default to /kasir)
  const effectivePath = isKasirSubdomain && currentPath === '/' ? '/kasir' : currentPath;
  const isSuperAdminOnlySettings =
    effectivePath.startsWith('/pengaturan/database') ||
    effectivePath.startsWith('/pengaturan/pengguna') ||
    effectivePath.startsWith('/pengaturan/users');
  const isDoctorDisplayPath =
    effectivePath === '/pengaturan' ||
    effectivePath.startsWith('/pengaturan/tampilan') ||
    effectivePath.startsWith('/pengaturan/tv');
  const canRenderSettings = isSuperAdminOnlySettings
    ? isSuperAdmin
    : isAdmin || (isDoctor && isDoctorDisplayPath);

  const isLegacyPortalPathOnApp =
    effectivePath === '/daftar' ||
    effectivePath.startsWith('/daftar?') ||
    effectivePath === '/cek' ||
    effectivePath.startsWith('/cek?') ||
    effectivePath === '/tv' ||
    effectivePath.startsWith('/tv?');

  const portalRedirectTarget = effectivePath.startsWith('/daftar')
    ? getPortalLink('daftar')
    : effectivePath.startsWith('/cek')
    ? getPortalLink('cek')
    : getPortalLink('tv');

  const isKnownAppRoute =
    effectivePath === '/' ||
    effectivePath === '/pendaftaran' ||
    effectivePath.startsWith('/pasien') ||
    effectivePath.startsWith('/kasir') ||
    effectivePath.startsWith('/pengaturan');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row font-sans selection:bg-teal-500 selection:text-white w-full max-w-full overflow-x-hidden">
      {/* Left Collapsible Vertical Sidebar */}
      <Sidebar
        currentPath={effectivePath}
        onNavigate={navigate}
      />

      {/* Main App Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0 bg-white w-full max-w-full overflow-x-hidden">
        <main className="flex-1 overflow-x-hidden w-full max-w-full min-w-0">
          {effectivePath === '/' && <WorkbenchPage />}
          {effectivePath === '/pendaftaran' && <RegistrationsPage />}
          {effectivePath.startsWith('/pasien') && <PatientsPage />}
          {effectivePath.startsWith('/kasir') && <CashierPage />}
          {effectivePath.startsWith('/pengaturan') && (
            canRenderSettings ? (
              <SettingsPage />
            ) : (
              <AccessDeniedPage
                requiredRole={isSuperAdminOnlySettings ? 'Super Admin (Pemilik Klinik)' : 'Administrator Klinik'}
                onNavigate={navigate}
              />
            )
          )}
          {isLegacyPortalPathOnApp && (
            <div className="min-h-[70vh] flex items-center justify-center p-6">
              <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-6 shadow-sm text-center space-y-4">
                <h2 className="text-lg font-extrabold text-slate-900">
                  Portal Resmi Kini Menggunakan Subdomain Khusus
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Untuk menjaga keamanan akses klinik dan pasien, halaman ini dibuka melalui alamat resmi{' '}
                  <strong className="text-teal-700 font-mono">{portalRedirectTarget.displayHost}</strong>.
                </p>
                <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
                  <a
                    href={portalRedirectTarget.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 shadow-2xs"
                  >
                    <span>Buka {portalRedirectTarget.displayHost}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali ke Meja Kerja</span>
                  </button>
                </div>
              </div>
            </div>
          )}
          {!isKnownAppRoute && !isLegacyPortalPathOnApp && <WorkbenchPage />}
        </main>

        <footer className="border-t border-slate-200/80 py-3.5 px-6 text-center text-xs text-slate-400 bg-white">
          Praktek Mandiri Dokter Gigi MYDSC · Sistem Manajemen Antrean & Rekam Medis Ringkas · Zona Waktu: WIB (Asia/Jakarta)
        </footer>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <MainRouter />
      </ToastProvider>
    </AuthProvider>
  );
}
