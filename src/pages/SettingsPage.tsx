import React, { useState, useEffect, useCallback, useRef } from 'react';
import { api, resetMockData, resetToCleanProduction, isDemoDataActive, USE_MOCK, API_BASE_URL } from '../api/client';
import { ClinicConfig, ClinicProfile, Service, AppUser, Role, AccessLogEntry, DisplaySettings, DatabaseStats, WhatsAppProvider, WhatsAppReminderConfig, PatientDetail, QueueItem, Appointment } from '../api/types';
import { getDefaultWhatsAppConfig, renderWhatsAppTemplate } from '../utils/whatsappReminder';
import { VisitStatisticsDashboard } from '../components/VisitStatisticsDashboard';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { soundService } from '../utils/sound';
import { getPortalLink } from '../utils/portalUrls';
import { 
  Settings, 
  Clock, 
  Layers, 
  KeyRound, 
  Sliders, 
  Save, 
  Plus, 
  Trash2, 
  Check, 
  ShieldCheck, 
  Users,
  Building2,
  Award,
  PhoneCall,
  Mail,
  Camera,
  FileCheck2,
  Image as ImageIcon,
  X,
  FileText,
  Search,
  Filter,
  RefreshCw,
  UserCheck,
  UserX,
  Lock,
  Eye,
  Edit3,
  Tv,
  Volume2,
  Film,
  Palette,
  ExternalLink,
  Monitor,
  Sparkles,
  Download,
  FileSpreadsheet,
  Printer,
  BarChart3,
  TrendingUp,
  Activity,
  CheckCircle2,
  Wifi,
  Server,
  DollarSign,
  ArrowUpRight,
  Database,
  Upload,
  HardDrive,
  Laptop,
  Network,
  HelpCircle,
  AlertTriangle,
  FolderDown,
  WifiOff,
  Globe,
  MessageCircle,
  Send,
  BellRing
} from 'lucide-react';
import { 
  exportPatientsToCsv, 
  exportVisitsToCsv, 
  exportQueueToCsv, 
  exportAuditLogsToCsv,
  exportInvoicesToCsv
} from '../utils/export';
import { formatIDR } from './CashierPage';
import { getSessionQuotaSummary } from '../utils/schedule';

export const SettingsPage: React.FC = () => {
  const { success, error, info } = useToast();
  const { isSuperAdmin, isAdmin, isDoctor } = useAuth();
  const canSeeAdminTabs = isSuperAdmin || isAdmin;
  const isDoctorOnly = isDoctor && !canSeeAdminTabs;

  const [config, setConfig] = useState<ClinicConfig | null>(null);
  const [displaySettings, setDisplaySettings] = useState<DisplaySettings | null>(null);

  type SettingsTab = 'profile' | 'sessions' | 'services' | 'quota' | 'wa-reminder' | 'users' | 'access-logs' | 'tv' | 'reports' | 'database';

  const getInitialTab = (): SettingsTab => {
    if (isDoctorOnly) return 'tv';
    const p = window.location.pathname;
    if (p.includes('/profil')) return 'profile';
    if (p.includes('/sesi')) return 'sessions';
    if (p.includes('/database')) return isSuperAdmin ? 'database' : 'profile';
    if (p.includes('/tampilan')) return 'tv';
    if (p.includes('/pengguna')) return isSuperAdmin ? 'users' : 'profile';
    if (p.includes('/layanan')) return 'services';
    if (p.includes('/kuota')) return 'quota';
    if (p.includes('/notifikasi') || p.includes('/wa')) return 'wa-reminder';
    if (p.includes('/log')) return 'access-logs';
    if (p.includes('/laporan') || p.includes('/statistik')) return 'reports';
    return 'profile';
  };

  const [activeTab, setActiveTab] = useState<SettingsTab>(getInitialTab);

  const handleTabChange = (tab: SettingsTab) => {
    if (isDoctorOnly && tab !== 'tv') return;
    if ((tab === 'database' || tab === 'users') && !isSuperAdmin) return;
    setActiveTab(tab);
    const sub =
      tab === 'profile'
        ? '/profil'
        : tab === 'sessions'
        ? '/sesi'
        : tab === 'wa-reminder'
        ? '/notifikasi'
        : `/${tab === 'tv' ? 'tampilan' : tab === 'users' ? 'pengguna' : tab === 'services' ? 'layanan' : tab === 'quota' ? 'kuota' : tab === 'access-logs' ? 'log' : tab === 'reports' ? 'laporan' : 'database'}`;
    window.history.replaceState({}, '', `/pengaturan${sub}`);
  };

  // Profile Logo Input Ref
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // Database Management State
  const [dbStats, setDbStats] = useState<DatabaseStats | null>(null);
  const [restoreConfirmModal, setRestoreConfirmModal] = useState<{ open: boolean; content: string } | null>(null);
  const [resetDbConfirmModal, setResetDbConfirmModal] = useState<boolean>(false);
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshDbStats = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      const stats = await api.getDatabaseStats();
      setDbStats(stats);
    } catch (e) {
      console.error(e);
    }
  }, [isSuperAdmin]);

  const [backupLoading, setBackupLoading] = useState<boolean>(false);

  const handleDownloadBackup = async () => {
    try {
      setBackupLoading(true);
      info('Sedang mengemas data klinik ke format JSON cadangan...');
      const jsonContent = await api.exportDatabaseBackup();
      const blob = new Blob([jsonContent], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const now = new Date();
      const dateTag = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      a.download = `mydsc-database-backup-${dateTag}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      success('File cadangan database (.json) berhasil diunduh. Simpan berkas ini di media penyimpanan yang aman.');
    } catch (err: any) {
      error('Gagal membuat cadangan database: ' + (err.message || ''));
    } finally {
      setBackupLoading(false);
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        if (!parsed.database && !parsed.patients) {
          throw new Error('Berkas tidak berformat database MYDSC yang valid.');
        }
        setRestoreConfirmModal({ open: true, content: text });
      } catch (err: any) {
        error('File tidak valid: ' + (err.message || ''));
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const executeRestore = async () => {
    if (!restoreConfirmModal?.content) return;
    try {
      await api.importDatabaseBackup(restoreConfirmModal.content);
      setRestoreConfirmModal(null);
      success('Database berhasil dipulihkan! Sistem memuat ulang data...');
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (err: unknown) {
      error('Gagal memulihkan database: ' + (err instanceof Error ? err.message : ''));
    }
  };

  const executeResetDatabase = () => {
    try {
      resetMockData();
      setResetDbConfirmModal(false);
      success('Database berhasil direset ke pengaturan awal demo! Memuat ulang...');
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (err: unknown) {
      error('Gagal reset database: ' + (err instanceof Error ? err.message : ''));
    }
  };

  const [cleanProdConfirmModal, setCleanProdConfirmModal] = useState<boolean>(false);

  const executeCleanProduction = async () => {
    try {
      await resetToCleanProduction();
      setCleanProdConfirmModal(false);
      success('Data antrean & pasien uji coba berhasil dibersihkan! Sistem siap dipakai dengan data bersih.');
      await refreshDbStats();
    } catch (err: unknown) {
      error('Gagal membersihkan data: ' + (err instanceof Error ? err.message : ''));
    }
  };

  // New service state
  const [newServiceName, setNewServiceName] = useState('');
  const [newServiceDuration, setNewServiceDuration] = useState('30');
  const [newServicePrice, setNewServicePrice] = useState('150000');

  // Backend Connectivity / Latency Ping state
  const [pingState, setPingState] = useState<{ testing: boolean; latency: number | null; ok: boolean } | null>(null);

  // App Users state
  const [appUsers, setAppUsers] = useState<AppUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState<boolean>(false);
  const [showAddUserModal, setShowAddUserModal] = useState<boolean>(false);
  const [newUserForm, setNewUserForm] = useState<{
    name: string;
    username: string;
    email: string;
    roles: Role[];
    unitId: 1 | 2 | null;
    pin: string;
    password: string;
  }>({
    name: '',
    username: '',
    email: '',
    roles: ['staff'],
    unitId: null,
    pin: '',
    password: '',
  });

  // Reset PIN modal state
  const [resetPinModal, setResetPinModal] = useState<{
    open: boolean;
    user: AppUser | null;
    newPin: string;
  }>({
    open: false,
    user: null,
    newPin: '',
  });

  // Username, Email, Roles & Password modal state
  const [accountModal, setAccountModal] = useState<{
    open: boolean;
    user: AppUser | null;
    username: string;
    email: string;
    roles: Role[];
    unitId: 1 | 2 | null;
    newPassword: string;
  }>({
    open: false,
    user: null,
    username: '',
    email: '',
    roles: ['staff'],
    unitId: null,
    newPassword: '',
  });

  // Access Logs state
  const [accessLogs, setAccessLogs] = useState<AccessLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState<boolean>(false);
  const [logSearchTerm, setLogSearchTerm] = useState<string>('');
  const [logActionFilter, setLogActionFilter] = useState<string>('all');

  // New ticker item state
  const [newTickerText, setNewTickerText] = useState<string>('');

  // New video item state
  const [newVideoTitle, setNewVideoTitle] = useState<string>('');
  const [newVideoUrl, setNewVideoUrl] = useState<string>('');

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const list = await api.getAppUsers();
      setAppUsers(list);
    } catch (e: unknown) {
      console.error(e);
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  const loadAccessLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const logs = await api.getAccessLogs();
      setAccessLogs(logs);
    } catch (e: unknown) {
      console.error(e);
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  const loadDisplaySettings = useCallback(async () => {
    try {
      const ds = await api.getDisplaySettings();
      setDisplaySettings(ds);
    } catch (e: unknown) {
      console.error(e);
    }
  }, []);

  // Real Analytics Data for Reports Tab
  const [reportPatients, setReportPatients] = useState<PatientDetail[]>([]);
  const [reportQueue, setReportQueue] = useState<QueueItem[]>([]);
  const [reportAppointments, setReportAppointments] = useState<Appointment[]>([]);

  const loadReportData = useCallback(async () => {
    try {
      const [patList, qList, appList] = await Promise.all([
        api.getAllPatientDetails().catch(() => []),
        api.getQueue().catch(() => []),
        api.getAppointments().catch(() => []),
      ]);
      setReportPatients(patList);
      setReportQueue(qList);
      setReportAppointments(appList);
    } catch (e: unknown) {
      console.error(e);
    }
  }, []);

  useEffect(() => {
    api.getConfig().then(setConfig).catch(() => {});
    loadDisplaySettings();

    if (isSuperAdmin) {
      loadUsers();
      refreshDbStats();
    }
    if (canSeeAdminTabs) {
      loadAccessLogs();
      loadReportData();
    }

    if (isDoctorOnly) {
      setActiveTab('tv');
      return;
    }

    const p = window.location.pathname;
    if (p === '/pengaturan/profil' || p === '/pengaturan') setActiveTab('profile');
    else if (p === '/pengaturan/sesi' || p === '/pengaturan/jadwal') setActiveTab('sessions');
    else if (p === '/pengaturan/layanan') setActiveTab('services');
    else if (p === '/pengaturan/kuota') setActiveTab('quota');
    else if (p === '/pengaturan/notifikasi' || p === '/pengaturan/wa') setActiveTab('wa-reminder');
    else if (p === '/pengaturan/tampilan' || p === '/pengaturan/tv') setActiveTab('tv');
    else if (p === '/pengaturan/pengguna' || p === '/pengaturan/users') setActiveTab(isSuperAdmin ? 'users' : 'profile');
    else if (p === '/pengaturan/audit' || p === '/pengaturan/log') setActiveTab('access-logs');
    else if (p === '/pengaturan/laporan' || p === '/pengaturan/ekspor') setActiveTab('reports');
    else if (p === '/pengaturan/database') setActiveTab(isSuperAdmin ? 'database' : 'profile');
  }, [isSuperAdmin, canSeeAdminTabs, isDoctorOnly, loadUsers, loadAccessLogs, loadDisplaySettings, loadReportData, refreshDbStats]);

  // WhatsApp Gateway Test State
  const [waTestPhone, setWaTestPhone] = useState<string>('');
  const [waTesting, setWaTesting] = useState<boolean>(false);
  const [waTestResult, setWaTestResult] = useState<{ ok: boolean; detail: string } | null>(null);

  const handleExportPatients = async () => {
    try {
      const list = await api.getAllPatientDetails();
      exportPatientsToCsv(list);
      success(`Data ${list.length} pasien berhasil diekspor ke format CSV.`);
    } catch {
      error('Gagal mengekspor data pasien');
    }
  };

  const handleExportVisits = async () => {
    try {
      const list = await api.getAllPatientDetails();
      exportVisitsToCsv(list);
      success('Riwayat seluruh tindakan medis berhasil diekspor ke CSV.');
    } catch {
      error('Gagal mengekspor riwayat tindakan');
    }
  };

  const handleExportQueue = async () => {
    try {
      const q = await api.getQueue();
      exportQueueToCsv(q);
      success(`Data ${q.length} antrean hari ini berhasil diekspor ke CSV.`);
    } catch {
      error('Gagal mengekspor data antrean');
    }
  };

  const handleExportLogs = () => {
    exportAuditLogsToCsv(accessLogs);
    success(`Data ${accessLogs.length} log audit rekam medis berhasil diekspor ke CSV.`);
  };

  const handleExportInvoices = async () => {
    try {
      const invs = await api.getInvoices({ status: 'all' });
      exportInvoicesToCsv(invs);
      success(`Data ${invs.length} transaksi kasir & billing berhasil diekspor ke CSV.`);
    } catch {
      error('Gagal mengekspor data transaksi kasir');
    }
  };

  if (!config) {
    return (
      <div className="py-20 text-center text-slate-500 text-sm">
        Memuat konfigurasi klinik...
      </div>
    );
  }

  const handleSaveConfig = async () => {
    try {
      await api.updateConfig(config);
      if (activeTab === 'profile') {
        success('Profil klinik & legalitas izin praktik berhasil disimpan.');
      } else if (activeTab === 'wa-reminder') {
        success('Pengaturan integrasi pengingat WhatsApp H-1 Jam berhasil disimpan.');
      } else {
        success('Pengaturan jadwal dan layanan klinik berhasil disimpan.');
      }
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan');
    }
  };

  const currentWaConfig: WhatsAppReminderConfig = config.whatsappReminder || getDefaultWhatsAppConfig();

  const updateWaConfig = (patch: Partial<WhatsAppReminderConfig>) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const base = prev.whatsappReminder || getDefaultWhatsAppConfig();
      return {
        ...prev,
        whatsappReminder: {
          ...base,
          ...patch,
        },
      };
    });
  };

  const handleTestWaGateway = async () => {
    if (!waTestPhone.trim()) {
      error('Masukkan nomor WhatsApp tujuan uji coba terlebih dahulu (contoh: 081234567890).');
      return;
    }
    setWaTesting(true);
    setWaTestResult(null);
    try {
      await api.updateConfig(config);
      const res = await api.testWhatsAppGateway({
        phone: waTestPhone.trim(),
        waConfig: currentWaConfig,
      });
      setWaTestResult(res);
      if (res.ok) {
        success(res.detail);
      } else {
        error(res.detail);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menguji koneksi gateway WhatsApp';
      setWaTestResult({ ok: false, detail: msg });
      error(msg);
    } finally {
      setWaTesting(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      error('Format file harus berupa gambar (PNG, JPG, SVG, WebP)');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      error('Ukuran logo maksimal 2 MB agar struk kwitansi cepat dicetak.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      if (config) {
        const curProfile = config.profile || {
          name: 'Praktek Mandiri Dokter Gigi MYDSC',
          doctorName: 'drg. Miftah Nuralamsyah',
          sipNumber: '',
          strNumber: '',
          address: '',
          phone: '',
          whatsapp: '',
          email: '',
          website: '',
          logoUrl: null,
          footerNotes: '',
        };
        setConfig({
          ...config,
          profile: {
            ...curProfile,
            logoUrl: base64,
          },
        });
        success('Logo klinik berhasil dimuat! Klik tombol "Simpan Profil & Legalitas" di atas.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    if (!config) return;
    const curProfile = config.profile || {
      name: 'Praktek Mandiri Dokter Gigi MYDSC',
      doctorName: 'drg. Miftah Nuralamsyah',
      sipNumber: '',
      strNumber: '',
      address: '',
      phone: '',
      whatsapp: '',
      email: '',
      website: '',
      logoUrl: null,
      footerNotes: '',
    };
    setConfig({
      ...config,
      profile: {
        ...curProfile,
        logoUrl: null,
      },
    });
    if (logoInputRef.current) logoInputRef.current.value = '';
    info('Logo klinik dihapus.');
  };

  const handleUpdateProfile = (field: keyof ClinicProfile, val: string) => {
    if (!config) return;
    const curProfile = config.profile || {
      name: 'Praktek Mandiri Dokter Gigi MYDSC',
      doctorName: 'drg. Miftah Nuralamsyah',
      sipNumber: '',
      strNumber: '',
      address: '',
      phone: '',
      whatsapp: '',
      email: '',
      website: '',
      logoUrl: null,
      footerNotes: '',
    };
    setConfig({
      ...config,
      profile: {
        ...curProfile,
        [field]: val,
      },
    });
  };

  const handleSaveDisplaySettings = async () => {
    if (!displaySettings) return;
    try {
      await api.updateDisplaySettings(displaySettings);
      success('Pengaturan Tampilan TV berhasil disimpan.');
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal menyimpan pengaturan TV');
    }
  };

  const handleTestVoiceCall = () => {
    if (!displaySettings) return;
    soundService.enableSound();
    soundService.announceQueue('B03', 1, false, {
      voiceName: displaySettings.voice.voiceName,
      rate: displaySettings.voice.rate,
      pitch: displaySettings.voice.pitch,
      volume: displaySettings.voice.volume,
      repeat: displaySettings.voice.repeat,
      template: displaySettings.voice.template,
    });
    success('Memutar contoh suara panggilan antrean...');
  };

  const handleAddTickerItem = () => {
    if (!newTickerText.trim() || !displaySettings) return;
    if (displaySettings.ticker.items.length >= 10) {
      error('Maksimal 10 pesan running text.');
      return;
    }
    setDisplaySettings({
      ...displaySettings,
      ticker: {
        ...displaySettings.ticker,
        items: [...displaySettings.ticker.items, newTickerText.trim().slice(0, 160)],
      },
    });
    setNewTickerText('');
    success('Pesan running text ditambahkan.');
  };

  const handleRemoveTickerItem = (idx: number) => {
    if (!displaySettings) return;
    const next = displaySettings.ticker.items.filter((_, i) => i !== idx);
    setDisplaySettings({
      ...displaySettings,
      ticker: { ...displaySettings.ticker, items: next },
    });
  };

  const handleAddVideoItem = () => {
    if (!newVideoUrl.trim() || !newVideoTitle.trim() || !displaySettings) return;
    if (displaySettings.video.items.length >= 10) {
      error('Maksimal 10 video edukasi.');
      return;
    }
    setDisplaySettings({
      ...displaySettings,
      video: {
        ...displaySettings.video,
        items: [
          ...displaySettings.video.items,
          {
            id: `vid-${Date.now()}`,
            title: newVideoTitle.trim(),
            youtubeUrl: newVideoUrl.trim(),
          },
        ],
      },
    });
    setNewVideoTitle('');
    setNewVideoUrl('');
    success('Video edukasi YouTube ditambahkan.');
  };

  const handleRemoveVideoItem = (id: string) => {
    if (!displaySettings) return;
    setDisplaySettings({
      ...displaySettings,
      video: {
        ...displaySettings.video,
        items: displaySettings.video.items.filter((v) => v.id !== id),
      },
    });
  };

  const handleAddService = () => {
    if (!newServiceName.trim() || !config) return;
    const dur = parseInt(newServiceDuration, 10) || 30;
    const prc = parseInt(newServicePrice.replace(/\D/g, ''), 10) || 150000;
    const newSvc: Service = {
      id: `srv-${Date.now()}`,
      name: newServiceName.trim(),
      durationMin: dur,
      price: prc,
    };
    setConfig({
      ...config,
      services: [...config.services, newSvc],
    });
    setNewServiceName('');
    setNewServiceDuration('30');
    setNewServicePrice('150000');
    success(`Layanan "${newSvc.name}" (${formatIDR(prc)}) ditambahkan.`);
  };

  const handleTestPing = async () => {
    setPingState({ testing: true, latency: null, ok: false });
    const start = performance.now();
    try {
      await api.pingHealth();
      const end = performance.now();
      const latency = Math.max(1, Math.round(end - start));
      setPingState({ testing: false, latency, ok: true });
      success(`Tes koneksi server API berhasil. Latensi respons: ${latency} ms.`);
    } catch {
      setPingState({ testing: false, latency: null, ok: false });
      error('Gagal menghubungi endpoint server API (/api/health).');
    }
  };

  const handleRemoveService = (id: string) => {
    if (config.services.length <= 1) {
      error('Minimal satu layanan harus tetap ada.');
      return;
    }
    setConfig({
      ...config,
      services: config.services.filter((s) => s.id !== id),
    });
  };

  // User Management Handlers
  const handleToggleUserActive = async (targetUser: AppUser) => {
    try {
      const updated = await api.updateAppUser(targetUser.id, {
        active: !targetUser.active,
      });
      setAppUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, active: updated.active } : u))
      );
      if (updated.active) {
        success(`Akun ${targetUser.name} diaktifkan kembali.`);
      } else {
        info(`Akun ${targetUser.name} dinonaktifkan.`);
      }
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal mengubah status akun pengguna');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserForm.name.trim()) {
      error('Nama pengguna wajib diisi.');
      return;
    }
    if (newUserForm.roles.length === 0) {
      error('Pilih minimal satu peran pengguna.');
      return;
    }
    const cleanPin = newUserForm.pin.trim();
    const cleanPassword = newUserForm.password;
    if (cleanPin && (cleanPin.length !== 6 || !/^\d{6}$/.test(cleanPin))) {
      error('PIN masuk harus berupa 6 digit angka.');
      return;
    }
    if (cleanPassword && cleanPassword.length < 8) {
      error('Kata sandi minimal 8 karakter.');
      return;
    }
    if (!cleanPin && !cleanPassword) {
      error('Isi minimal Kata Sandi (min. 8 karakter) atau PIN 6 digit.');
      return;
    }

    try {
      const created = await api.createAppUser({
        name: newUserForm.name.trim(),
        username: newUserForm.username.trim().toLowerCase() || undefined,
        email: newUserForm.email.trim().toLowerCase() || undefined,
        roles: newUserForm.roles,
        unitId: newUserForm.roles.includes('doctor') ? newUserForm.unitId : null,
        pin: cleanPin || undefined,
        password: cleanPassword || undefined,
      });
      setAppUsers((prev) => [...prev, created]);
      setShowAddUserModal(false);
      setNewUserForm({
        name: '',
        username: '',
        email: '',
        roles: ['staff'],
        unitId: null,
        pin: '',
        password: '',
      });
      success(`Pengguna baru "${created.name}" berhasil didaftarkan.`);
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal menambahkan pengguna baru');
    }
  };

  const handleExecuteResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPinModal.user) return;
    if (resetPinModal.newPin.length !== 6 || !/^\d{6}$/.test(resetPinModal.newPin)) {
      error('PIN baru harus tepat 6 digit angka.');
      return;
    }

    try {
      await api.resetUserPin(resetPinModal.user.id, resetPinModal.newPin);
      success(`PIN untuk ${resetPinModal.user.name} berhasil direset.`);
      setResetPinModal({ open: false, user: null, newPin: '' });
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal mereset PIN');
    }
  };

  const handleSaveAccountAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountModal.user) return;
    const target = accountModal.user;
    const cleanUsername = accountModal.username.trim().toLowerCase();
    const cleanEmail = accountModal.email.trim().toLowerCase();
    const cleanPassword = accountModal.newPassword;

    if (accountModal.roles.length === 0) {
      error('Pilih minimal satu peran untuk pengguna ini.');
      return;
    }
    if (cleanPassword && cleanPassword.length < 8) {
      error('Kata sandi baru minimal 8 karakter.');
      return;
    }

    try {
      let updatedUser: AppUser = { ...target };
      const rolesChanged =
        accountModal.roles.length !== target.roles.length ||
        accountModal.roles.some((r) => !target.roles.includes(r));
      const nextUnitId = accountModal.roles.includes('doctor') ? accountModal.unitId : null;

      if (
        cleanUsername !== (target.username || '') ||
        cleanEmail !== (target.email || '') ||
        rolesChanged ||
        nextUnitId !== target.unitId
      ) {
        updatedUser = await api.updateAppUser(target.id, {
          username: cleanUsername,
          email: cleanEmail,
          roles: accountModal.roles,
          unitId: nextUnitId,
        });
      }
      if (cleanPassword) {
        await api.resetUserPassword(target.id, cleanPassword);
        updatedUser = { ...updatedUser, hasPassword: true };
      }
      setAppUsers((prev) => prev.map((u) => (u.id === target.id ? updatedUser : u)));
      setAccountModal({
        open: false,
        user: null,
        username: '',
        email: '',
        roles: ['staff'],
        unitId: null,
        newPassword: '',
      });
      success(`Akses login & peran ${target.name} berhasil diperbarui.`);
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal memperbarui akses akun');
    }
  };

  const toggleRoleSelection = (role: Role) => {
    setNewUserForm((prev) => ({
      ...prev,
      roles: [role],
      unitId: role === 'doctor' ? (prev.unitId || 1) : null,
    }));
  };

  // Filter Access Logs
  const filteredAccessLogs = accessLogs.filter((log) => {
    if (logActionFilter !== 'all' && log.action !== logActionFilter) return false;
    if (logSearchTerm) {
      const term = logSearchTerm.toLowerCase();
      const matchPatient = log.patientName.toLowerCase().includes(term);
      const matchUser = log.userName.toLowerCase().includes(term);
      if (!matchPatient && !matchUser) return false;
    }
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Page Title & Save Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Settings className="w-6 h-6 text-teal-600" />
            <span>Pengaturan Klinik & Sistem</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Jadwal sesi praktek, layanan dental, tampilan TV ruang tunggu, dan audit rekam medis
          </p>
        </div>

        {activeTab === 'tv' ? (
          <div className="flex items-center gap-2">
            <a
              href="/tv/preview"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-xl text-xs flex items-center gap-1.5 border border-slate-200 transition-colors cursor-pointer"
            >
              <Monitor className="w-4 h-4 text-teal-600" />
              <span>Preview TV</span>
            </a>
            <button
              onClick={handleSaveDisplaySettings}
              className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white font-semibold rounded-xl text-xs flex items-center gap-2 shadow-2xs transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Pengaturan TV</span>
            </button>
          </div>
        ) : (activeTab === 'profile' || activeTab === 'sessions' || activeTab === 'services' || activeTab === 'quota' || activeTab === 'wa-reminder') ? (
          <button
            onClick={handleSaveConfig}
            className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>
              {activeTab === 'profile'
                ? 'Simpan Profil & Legalitas'
                : activeTab === 'wa-reminder'
                ? 'Simpan Pengaturan WA'
                : 'Simpan Konfigurasi'}
            </span>
          </button>
        ) : isSuperAdmin ? (
          <button
            type="button"
            onClick={handleDownloadBackup}
            disabled={backupLoading}
            className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            title="Cadangkan seluruh data klinik ke file JSON"
          >
            <Download className="w-4 h-4" />
            <span>{backupLoading ? 'Menyiapkan Cadangan...' : 'Unduh Backup (.JSON)'}</span>
          </button>
        ) : null}
      </div>

      {/* Nav Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        {canSeeAdminTabs && (
          <>
            <button
              onClick={() => handleTabChange('profile')}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'profile'
                  ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 inline mr-1.5 text-teal-600" />
              Profil & Legalitas
            </button>
            <button
              onClick={() => handleTabChange('sessions')}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'sessions'
                  ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Clock className="w-3.5 h-3.5 inline mr-1.5 text-teal-600" />
              Jadwal Sesi
            </button>
            <button
              onClick={() => handleTabChange('services')}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'services'
                  ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Layers className="w-3.5 h-3.5 inline mr-1.5 text-teal-600" />
              Layanan & Tarif
            </button>
            <button
              onClick={() => handleTabChange('quota')}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'quota'
                  ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 inline mr-1.5 text-teal-600" />
              Kuota & Kebijakan
            </button>
            <button
              onClick={() => handleTabChange('wa-reminder')}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'wa-reminder'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5 inline mr-1.5 text-emerald-600" />
              Notifikasi WA (H-1 Jam)
            </button>
          </>
        )}

        {(canSeeAdminTabs || isDoctor) && (
          <button
            onClick={() => handleTabChange('tv')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'tv'
                ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Tv className="w-3.5 h-3.5 inline mr-1.5 text-teal-600" />
            Tampilan TV Ruang Tunggu
          </button>
        )}

        {isSuperAdmin && (
          <button
            onClick={() => handleTabChange('users')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'users'
                ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Users className="w-3.5 h-3.5 inline mr-1.5 text-teal-600" />
            Kelola Pengguna ({appUsers.length})
          </button>
        )}

        {canSeeAdminTabs && (
          <>
            <button
              onClick={() => handleTabChange('access-logs')}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'access-logs'
                  ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <FileText className="w-3.5 h-3.5 inline mr-1.5 text-teal-600" />
              Log Akses Rekam Medis
            </button>
            <button
              onClick={() => handleTabChange('reports')}
              className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'reports'
                  ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5 inline mr-1.5 text-teal-600" />
              Statistik & Laporan
            </button>
          </>
        )}

        {isSuperAdmin && (
          <button
            onClick={() => handleTabChange('database')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'database'
                ? 'bg-purple-50 text-purple-900 border border-purple-200 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Database className="w-3.5 h-3.5 inline mr-1.5 text-purple-600" />
            Database & Backup (.JSON)
          </button>
        )}
      </div>

      {/* Tab 0: Profil & Legalitas Faskes */}
      {activeTab === 'profile' && (
        <div className="space-y-6">
          {/* 1. Header Banner Identitas */}
          <div className="bg-gradient-to-r from-teal-900 via-teal-800 to-slate-900 rounded-2xl p-6 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-teal-500/20 text-teal-200 border border-teal-400/30">
                Identitas Resmi Faskes & Legalitas SIP Dokter
              </span>
              <h2 className="text-xl font-bold text-white tracking-tight">
                {config.profile?.name || 'Praktek Mandiri Dokter Gigi MYDSC'}
              </h2>
              <p className="text-xs text-teal-100/80">
                Penanggung Jawab: <span className="font-semibold text-white">{config.profile?.doctorName || 'drg. Miftah Nuralamsyah'}</span> · SIP: <span className="font-mono text-teal-200">{config.profile?.sipNumber || '-'}</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveConfig}
                className="px-4 py-2.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Simpan Profil & Legalitas</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Kolom Kiri: Upload Logo & Pratinjau */}
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-teal-600" />
                    <span>Logo Klinik / Praktik</span>
                  </h3>
                  {config.profile?.logoUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>

                {/* Logo Preview Container */}
                <div className="w-full h-44 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 flex flex-col items-center justify-center p-4 text-center transition-colors hover:border-teal-400">
                  {config.profile?.logoUrl ? (
                    <div className="relative group max-h-36 max-w-full flex items-center justify-center">
                      <img
                        src={config.profile.logoUrl}
                        alt="Logo Klinik"
                        className="max-h-32 max-w-full object-contain drop-shadow-xs"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2 text-slate-400">
                      <div className="w-12 h-12 mx-auto rounded-full bg-slate-200 flex items-center justify-center text-slate-500">
                        <Building2 className="w-6 h-6" />
                      </div>
                      <p className="text-xs font-medium text-slate-600">Belum ada logo klinik</p>
                      <p className="text-[10px] text-slate-400">Format PNG, JPG, atau SVG (Maks. 2MB)</p>
                    </div>
                  )}
                </div>

                {/* Upload Button */}
                <input
                  type="file"
                  ref={logoInputRef}
                  onChange={handleLogoUpload}
                  accept="image/png,image/jpeg,image/svg+xml,image/webp"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="w-full py-2.5 px-4 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Camera className="w-4 h-4 text-teal-600" />
                  <span>{config.profile?.logoUrl ? 'Ganti File Logo' : 'Upload File Logo'}</span>
                </button>
                <p className="text-[10px] text-slate-400 text-center">
                  Logo akan otomatis tampil pada kuitansi kasir, lembar informed consent, dan tampilan layar antrean.
                </p>
              </div>

              {/* Preview Struk Kop Kwitansi Mini */}
              <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-2xs space-y-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
                  <Printer className="w-3.5 h-3.5" />
                  <span>Pratinjau Kop Surat & Kwitansi</span>
                </h4>
                <div className="bg-white text-slate-900 rounded-xl p-4 text-center space-y-1 shadow-sm">
                  {config.profile?.logoUrl && (
                    <img
                      src={config.profile.logoUrl}
                      alt="Logo Mini"
                      className="h-10 mx-auto object-contain mb-1"
                    />
                  )}
                  <div className="text-xs font-black uppercase text-slate-900 tracking-tight leading-tight">
                    {config.profile?.name || 'Praktek Mandiri Dokter Gigi MYDSC'}
                  </div>
                  <div className="text-[9px] text-slate-600 leading-tight">
                    {config.profile?.address || 'Jl. Boulevard Utama No. 88, Cibubur, Jakarta Timur'}
                  </div>
                  <div className="text-[9px] text-slate-500 font-mono">
                    Telp / WA: {config.profile?.phone || config.profile?.whatsapp || '0812-3456-7890'}
                  </div>
                  <div className="text-[8px] text-teal-700 font-mono border-t border-slate-200 pt-1 mt-1 font-semibold">
                    SIP: {config.profile?.sipNumber || '503/048/SIP-DG/DPMPTSP/2024'}
                  </div>
                </div>
              </div>
            </div>

            {/* Kolom Kanan: Formulir Konfigurasi Legalitas & Kontak */}
            <div className="lg:col-span-2 space-y-6">
              {/* Form Legalitas Tenaga Medis */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2">
                  <Award className="w-4 h-4 text-teal-600" />
                  <span>Identitas & Izin Praktik Kedokteran Gigi</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Nama Resmi Fasilitas / Tempat Praktik <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={config.profile?.name || ''}
                      onChange={(e) => handleUpdateProfile('name', e.target.value)}
                      placeholder="contoh: Praktek Mandiri Dokter Gigi MYDSC"
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs bg-white text-slate-900 focus:outline-teal-600"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Nama Dokter Penanggung Jawab <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={config.profile?.doctorName || ''}
                      onChange={(e) => handleUpdateProfile('doctorName', e.target.value)}
                      placeholder="contoh: drg. Miftah Nuralamsyah, Sp.KG"
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs bg-white text-slate-900 focus:outline-teal-600 font-medium"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Nomor SIP (Surat Izin Praktik) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={config.profile?.sipNumber || ''}
                      onChange={(e) => handleUpdateProfile('sipNumber', e.target.value)}
                      placeholder="contoh: 503/048/SIP-DG/DPMPTSP/2024"
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs bg-white text-slate-900 focus:outline-teal-600 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Nomor STR (Surat Tanda Registrasi KKI)
                    </label>
                    <input
                      type="text"
                      value={config.profile?.strNumber || ''}
                      onChange={(e) => handleUpdateProfile('strNumber', e.target.value)}
                      placeholder="contoh: 31.2.2.100.1.23.098765"
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs bg-white text-slate-900 focus:outline-teal-600 font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Website / Link Informasi
                    </label>
                    <input
                      type="text"
                      value={config.profile?.website || ''}
                      onChange={(e) => handleUpdateProfile('website', e.target.value)}
                      placeholder="contoh: https://dentalmysdc.web.id"
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs bg-white text-slate-900 focus:outline-teal-600 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Form Alamat & Kontak Faskes */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2">
                  <PhoneCall className="w-4 h-4 text-teal-600" />
                  <span>Alamat Lengkap & Kontak Pasien</span>
                </h3>

                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Alamat Lengkap Praktik (Kop Surat & Kwitansi) <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      value={config.profile?.address || ''}
                      onChange={(e) => handleUpdateProfile('address', e.target.value)}
                      placeholder="contoh: Jl. Boulevard Utama No. 88, Cibubur, Jakarta Timur"
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs bg-white text-slate-900 focus:outline-teal-600 resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Nomor Telepon / Hotline
                      </label>
                      <input
                        type="text"
                        value={config.profile?.phone || ''}
                        onChange={(e) => handleUpdateProfile('phone', e.target.value)}
                        placeholder="contoh: 021-87654321"
                        className="w-full p-2.5 border border-slate-200 rounded-xl text-xs bg-white text-slate-900 focus:outline-teal-600 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Nomor WhatsApp Booking Pasien
                      </label>
                      <input
                        type="text"
                        value={config.profile?.whatsapp || ''}
                        onChange={(e) => handleUpdateProfile('whatsapp', e.target.value)}
                        placeholder="contoh: 0812-3456-7890"
                        className="w-full p-2.5 border border-slate-200 rounded-xl text-xs bg-white text-slate-900 focus:outline-teal-600 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Email Resmi Praktik
                      </label>
                      <input
                        type="email"
                        value={config.profile?.email || ''}
                        onChange={(e) => handleUpdateProfile('email', e.target.value)}
                        placeholder="contoh: kontak@dentalmysdc.web.id"
                        className="w-full p-2.5 border border-slate-200 rounded-xl text-xs bg-white text-slate-900 focus:outline-teal-600"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1">
                        Pesan di Bawah Struk / Slogan
                      </label>
                      <input
                        type="text"
                        value={config.profile?.footerNotes || ''}
                        onChange={(e) => handleUpdateProfile('footerNotes', e.target.value)}
                        placeholder="contoh: Terima kasih atas kepercayaan Anda."
                        className="w-full p-2.5 border border-slate-200 rounded-xl text-xs bg-white text-slate-900 focus:outline-teal-600"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 1: Jadwal Sesi */}
      {activeTab === 'sessions' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-teal-600" />
              <span>Jadwal Sesi Senin - Jumat (3 Sesi)</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {config.sessionsWeekday.map((sess, idx) => (
                <div key={sess.session} className="p-4 rounded-xl border border-slate-200 space-y-3 bg-white">
                  <div className="font-bold text-xs text-slate-800 flex items-center justify-between">
                    <span>{sess.name}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-bold border border-teal-200">
                      Sesi {sess.session}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="text-slate-500 block mb-1">Mulai</label>
                      <input
                        type="time"
                        value={sess.startsAt}
                        onChange={(e) => {
                          const updated = [...config.sessionsWeekday];
                          updated[idx].startsAt = e.target.value;
                          setConfig({ ...config, sessionsWeekday: updated });
                        }}
                        className="w-full p-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-900 font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-slate-500 block mb-1">Selesai</label>
                      <input
                        type="time"
                        value={sess.endsAt}
                        onChange={(e) => {
                          const updated = [...config.sessionsWeekday];
                          updated[idx].endsAt = e.target.value;
                          setConfig({ ...config, sessionsWeekday: updated });
                        }}
                        className="w-full p-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-900 font-mono"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-teal-600" />
              <span>Jadwal Sesi Sabtu - Minggu (2 Sesi)</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {config.sessionsWeekend.map((sess, idx) => (
                <div key={sess.session} className="p-4 rounded-xl border border-slate-200 space-y-3 bg-white">
                  <div className="font-bold text-xs text-slate-800 flex items-center justify-between">
                    <span>{sess.name}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-bold border border-teal-200">
                      Sesi {sess.session}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="text-slate-500 block mb-1">Mulai</label>
                      <input
                        type="time"
                        value={sess.startsAt}
                        onChange={(e) => {
                          const updated = [...config.sessionsWeekend];
                          updated[idx].startsAt = e.target.value;
                          setConfig({ ...config, sessionsWeekend: updated });
                        }}
                        className="w-full p-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-900 font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-slate-500 block mb-1">Selesai</label>
                      <input
                        type="time"
                        value={sess.endsAt}
                        onChange={(e) => {
                          const updated = [...config.sessionsWeekend];
                          updated[idx].endsAt = e.target.value;
                          setConfig({ ...config, sessionsWeekend: updated });
                        }}
                        className="w-full p-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-900 font-mono"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Panduan Menentukan Jam Sesi untuk Dokter */}
          <div className="bg-teal-50/60 border border-teal-200 rounded-2xl p-5 space-y-2.5 text-xs">
            <h4 className="font-bold text-teal-950 flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-teal-700" />
              <span>Cara Menentukan Jam Buka &amp; Tutup Sesi (Untuk Dokter)</span>
            </h4>
            <ul className="space-y-1.5 text-teal-900 list-disc pl-5 leading-relaxed">
              <li>
                <strong>Jam Mulai &amp; Selesai</strong> menjadi batas mutlak penghitungan estimasi jam dipanggil pada Meja Kerja dokter dan struk cetak tiket.
              </li>
              <li>
                <strong>Sesi A (Pagi), B (Siang-Sore), C (Malam):</strong> Sistem otomatis mendeteksi sesi aktif saat pasien daftar mandiri (<code>/daftar</code>) sesuai jam WIB sekarang.
              </li>
              <li>
                <strong>Tip Praktis:</strong> Jika klinik hanya buka 1 atau 2 sesi saja (misalnya hanya Sore 16:00–21:00), samakan atau sesuaikan jam pada Sesi B/C, dan pastikan tombol <strong>Simpan Konfigurasi</strong> di kanan atas diklik setelah mengubah jam.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Tab 2: Layanan & Tarif */}
      {activeTab === 'services' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Layers className="w-4 h-4 text-teal-600" />
                <span>Daftar Layanan Klinik, Durasi & Tarif Biaya</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Estimasi durasi dipakai untuk kalkulasi antrean TV, sedangkan tarif dipakai otomatis pada kasir & billing.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {config.services.map((svc, i) => (
              <div
                key={svc.id}
                className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">
                      {svc.name}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                      {formatIDR(svc.price || 150000)}
                    </span>
                  </div>
                  {svc.description && (
                    <span className="text-[11px] text-slate-500 mt-0.5 block">{svc.description}</span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500">Tarif: Rp</span>
                    <input
                      type="number"
                      min={0}
                      step={10000}
                      value={svc.price || 150000}
                      onChange={(e) => {
                        const updated = [...config.services];
                        updated[i].price = parseInt(e.target.value, 10) || 0;
                        setConfig({ ...config, services: updated });
                      }}
                      className="w-28 p-1.5 border border-slate-200 rounded-lg text-right font-mono font-bold bg-white text-slate-900"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500">Durasi:</span>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      step={5}
                      value={svc.durationMin}
                      onChange={(e) => {
                        const updated = [...config.services];
                        updated[i].durationMin = parseInt(e.target.value, 10) || 10;
                        setConfig({ ...config, services: updated });
                      }}
                      className="w-16 p-1.5 border border-slate-200 rounded-lg text-center font-mono font-bold bg-white text-slate-900"
                    />
                    <span className="text-slate-500">menit</span>
                  </div>

                  <button
                    onClick={() => handleRemoveService(svc.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                    title="Hapus Layanan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Form Tambah Layanan Baru */}
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h4 className="text-xs font-bold text-slate-700">
              Tambah Layanan Baru
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <input
                type="text"
                placeholder="Nama tindakan/layanan dental..."
                value={newServiceName}
                onChange={(e) => setNewServiceName(e.target.value)}
                className="sm:col-span-6 w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
              />
              <div className="sm:col-span-3 flex items-center gap-1.5">
                <span className="text-xs text-slate-400">Rp</span>
                <input
                  type="number"
                  placeholder="Tarif Biaya"
                  step={10000}
                  value={newServicePrice}
                  onChange={(e) => setNewServicePrice(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-right font-mono"
                />
              </div>
              <div className="sm:col-span-3 flex items-center gap-2">
                <input
                  type="number"
                  placeholder="Durasi"
                  value={newServiceDuration}
                  onChange={(e) => setNewServiceDuration(e.target.value)}
                  className="w-20 text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-center font-mono"
                />
                <span className="text-xs text-slate-500">mnt</span>
                <button
                  type="button"
                  onClick={handleAddService}
                  className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Kuota & Kebijakan */}
      {activeTab === 'quota' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Sliders className="w-4 h-4 text-teal-600" />
            <span>Kuota Walk-in & Toleransi Waktu</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-xl border border-slate-200 space-y-2 bg-white">
              <label className="font-semibold text-slate-700 block">
                Kuota Walk-in (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={config.walkInQuotaPercent}
                onChange={(e) =>
                  setConfig({ ...config, walkInQuotaPercent: parseInt(e.target.value, 10) || 0 })
                }
                className="w-full p-2.5 border border-slate-200 rounded-lg bg-white font-mono text-sm font-bold text-slate-900"
              />
              <p className="text-[11px] text-slate-500">
                Porsi kapasitas yang dicadangkan khusus untuk pasien datang langsung.
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 space-y-2 bg-white">
              <label className="font-semibold text-slate-700 block">
                Buffer Akhir Sesi (Menit)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={config.bufferEndSessionMin}
                onChange={(e) =>
                  setConfig({ ...config, bufferEndSessionMin: parseInt(e.target.value, 10) || 0 })
                }
                className="w-full p-2.5 border border-slate-200 rounded-lg bg-white font-mono text-sm font-bold text-slate-900"
              />
              <p className="text-[11px] text-slate-500">
                Jeda sterilisasi instrumen dan persiapan pergantian sesi dokter.
              </p>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 space-y-2 bg-white">
              <label className="font-semibold text-slate-700 block">
                Toleransi Keterlambatan (Menit)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={config.lateToleranceMin}
                onChange={(e) =>
                  setConfig({ ...config, lateToleranceMin: parseInt(e.target.value, 10) || 0 })
                }
                className="w-full p-2.5 border border-slate-200 rounded-lg bg-white font-mono text-sm font-bold text-slate-900"
              />
              <p className="text-[11px] text-slate-500">
                Waktu tunggu toleransi sebelum antrean dialihkan atau dilewati.
              </p>
            </div>
          </div>

          {/* Tutorial & Simulasi Interaktif Kuota Walk-in untuk Dokter */}
          {(() => {
            const sim = getSessionQuotaSummary(config, [], 'B');
            return (
              <div className="p-5 rounded-2xl border border-sky-200 bg-sky-50/50 space-y-4 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-sky-200/70 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <HelpCircle className="w-4 h-4 text-sky-600" />
                      <span>Panduan &amp; Simulasi Hitungan Kuota untuk Dokter</span>
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Otomatis dihitung dari angka yang Anda masukkan di atas (Contoh simulasi pada <strong>{sim.sessionInfo.name}</strong>: {sim.sessionInfo.startsAt}–{sim.sessionInfo.endsAt} WIB).
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setConfig({
                          ...config,
                          walkInQuotaPercent: 30,
                          bufferEndSessionMin: 15,
                          lateToleranceMin: 15,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-sky-100 border border-sky-200 text-sky-800 font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      Preset Umum (30% / 15m)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfig({
                          ...config,
                          walkInQuotaPercent: 100,
                          bufferEndSessionMin: 15,
                          lateToleranceMin: 15,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-sky-100 border border-sky-200 text-sky-800 font-bold text-[11px] transition-colors cursor-pointer"
                    >
                      100% Walk-in (Tanpa Booking)
                    </button>
                  </div>
                </div>

                {/* Live Calculation Breakdown */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-white p-3 rounded-xl border border-sky-200/80 space-y-0.5">
                    <span className="text-[10px] font-bold text-slate-500 uppercase">Jam Efektif Dokter</span>
                    <p className="text-base font-black text-slate-900 font-mono">
                      {sim.sessionInfo.startsAt}–{sim.effectiveEndHHMM}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {sim.effectiveMinutesPerUnit} mnt/unit (dipotong buffer {config.bufferEndSessionMin} mnt)
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-sky-200/80 space-y-0.5">
                    <span className="text-[10px] font-bold text-slate-500 uppercase">Perkiraan Kapasitas</span>
                    <p className="text-base font-black text-teal-700 font-mono">
                      ± {sim.totalEstimatedSlots} Pasien
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {sim.activeUnits} unit aktif · rata-rata {sim.avgServiceMin} mnt/pasien
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-sky-200/80 space-y-0.5">
                    <span className="text-[10px] font-bold text-slate-500 uppercase">Slot Walk-in ({sim.walkInPercent}%)</span>
                    <p className="text-base font-black text-sky-700 font-mono">
                      ± {sim.walkInSlots} Pasien
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Pasien datang langsung tanpa janji
                    </p>
                  </div>

                  <div className="bg-white p-3 rounded-xl border border-sky-200/80 space-y-0.5">
                    <span className="text-[10px] font-bold text-slate-500 uppercase">Slot Janji / WA ({100 - sim.walkInPercent}%)</span>
                    <p className="text-base font-black text-emerald-700 font-mono">
                      ± {sim.onlineSlots} Pasien
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Pasien booking jadwal terlebih dahulu
                    </p>
                  </div>
                </div>

                {/* Step-by-step text tutorial for doctor */}
                <div className="bg-white rounded-xl border border-sky-100 p-4 space-y-2 text-slate-700 leading-relaxed">
                  <p className="font-bold text-slate-900">Ringkasan Cara Menentukan Angka untuk Dokter:</p>
                  <ol className="list-decimal pl-5 space-y-1 text-[11px]">
                    <li>
                      <strong>Kuota Walk-in (%):</strong> Tentukan persentase pasien tanpa janji temu. Isi <strong>20–30%</strong> jika mayoritas pasien booking WA terlebih dahulu; isi <strong>50–100%</strong> jika klinik melayani mayoritas pasien datang langsung; isi <strong>0%</strong> jika klinik khusus perjanjian (menutup menu daftar langsung).
                    </li>
                    <li>
                      <strong>Buffer Akhir Sesi (Menit):</strong> Waktu pengaman sebelum jam tutup sesi (misal sesi tutup <strong>{sim.sessionInfo.endsAt}</strong>, buffer <strong>{config.bufferEndSessionMin} mnt</strong> → panggilan terakhir maksimal pukul <strong>{sim.effectiveEndHHMM} WIB</strong>) agar dokter tidak lembur &amp; alat sempat disterilisasi.
                    </li>
                    <li>
                      <strong>Toleransi Keterlambatan (Menit):</strong> Jika pasien dipanggil tetapi belum masuk setelah <strong>{config.lateToleranceMin} menit</strong>, resepsionis dapat menekan tombol <em>Lewati (Skip)</em> dan mendahulukan pasien berikutnya yang sudah hadir di ruang tunggu.
                    </li>
                  </ol>
                </div>
              </div>
            );
          })()}

          {/* Mode Operasional 100% Mandiri / Lokal Offline (Tanpa WhatsApp) */}
          <div className="p-5 rounded-2xl border border-teal-200 bg-teal-50/50 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-sm font-bold text-teal-950 flex items-center gap-2">
                  <WifiOff className="w-4 h-4 text-teal-700" />
                  <span>Mode Operasional 100% Mandiri / Lokal (Tanpa WhatsApp)</span>
                  {config.offlineOnlyMode && (
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full border border-emerald-300">
                      Aktif
                    </span>
                  )}
                </span>
                <p className="text-xs text-teal-800 mt-1 leading-relaxed">
                  Aktifkan mode ini jika klinik ingin beroperasi murni secara lokal/intranet mandiri. Seluruh tombol simulasi WhatsApp disembunyikan, pendaftaran dialihkan penuh ke meja resepsionis/kios fisik, cetak struk tiket & resep ke printer lokal, dan suara panggil antrean TV menggunakan mesin lokal browser.
                </p>
              </div>

              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={!!config.offlineOnlyMode}
                  onChange={(e) => setConfig({ ...config, offlineOnlyMode: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-12 h-6 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-teal-600"></div>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-slate-700 text-xs">
              <div className="bg-white p-3.5 rounded-xl border border-teal-100 space-y-1">
                <strong className="text-teal-900 block font-bold">1. Pendaftaran Walk-in & Kios</strong>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Pasien mendaftar di meja resepsionis atau melalui tablet antrean kios mandiri (<code className="font-mono text-[10px] bg-slate-100 px-1 py-0.5 rounded">/daftar</code>).
                </p>
              </div>
              <div className="bg-white p-3.5 rounded-xl border border-teal-100 space-y-1">
                <strong className="text-teal-900 block font-bold">2. Cetak Tiket & Resep Fisik</strong>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Cetak struk antrean kertas termal 58mm/80mm fisik dan cetak lembar resep (R/) dokter langsung ke printer tanpa perlu nomor WhatsApp.
                </p>
              </div>
              <div className="bg-white p-3.5 rounded-xl border border-teal-100 space-y-1">
                <strong className="text-teal-900 block font-bold">3. TV & Suara Bawaan Komputer</strong>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Panggilan suara antrean otomatis menggunakan <em>Web Speech Synthesis</em> peramban lokal, 100% gratis tanpa kuota atau server eksternal.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3.5: Pengingat WhatsApp Otomatis (H-1 Jam Sebelum Kedatangan) */}
      {activeTab === 'wa-reminder' && (
        <div className="space-y-6">
          {/* Status Banner & Master Toggle */}
          <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 rounded-2xl p-6 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 flex items-center gap-1">
                  <BellRing className="w-3 h-3" />
                  Automasi Pengingat Janji Temu
                </span>
                {config.offlineOnlyMode && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/40">
                    Mode Lokal Tanpa WA Sedang Aktif
                  </span>
                )}
              </div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                Notifikasi Otomatis WhatsApp H-1 Jam Kedatangan
              </h2>
              <p className="text-xs text-emerald-100/80 max-w-2xl leading-relaxed">
                Sistem memindai jadwal janji temu & antrean terjadwal setiap 60 detik dan mengirimkan pesan pengingat WhatsApp otomatis 1 jam sebelum estimasi kedatangan pasien via Gateway pilihan klinik.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0 bg-white/10 border border-white/15 rounded-2xl px-4 py-3">
              <div className="text-right">
                <div className="text-xs font-bold text-white">
                  {currentWaConfig.enabled ? 'Pengingat Otomatis Aktif' : 'Pengingat Otomatis Nonaktif'}
                </div>
                <div className="text-[10px] text-emerald-200">
                  Jeda pemicu: {currentWaConfig.leadTimeMinutes || 60} menit sebelum datang
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!currentWaConfig.enabled}
                  onChange={(e) => updateWaConfig({ enabled: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-12 h-6 bg-slate-600 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
              </label>
            </div>
          </div>

          {config.offlineOnlyMode && (
            <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-bold">Mode 100% Lokal (Tanpa WhatsApp) Sedang Aktif</strong>
                  <p className="text-amber-800 mt-0.5">
                    Scheduler otomatis tidak akan mengirim pesan keluar selama Mode Lokal di tab <em>Kuota & Kebijakan</em> masih dinyalakan. Matikan Mode Lokal jika siap menghubungkan ke Gateway WhatsApp.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfig({ ...config, offlineOnlyMode: false })}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs shrink-0 cursor-pointer"
              >
                Aktifkan Mode Online WA
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Kolom Kiri & Tengah: Konfigurasi Provider Gateway & Waktu */}
            <div className="lg:col-span-2 space-y-6">
              {/* Pilihan Provider Gateway */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2">
                  <Server className="w-4 h-4 text-emerald-600" />
                  <span>1. Pilih Gateway Pengiriman WhatsApp</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {(
                    [
                      {
                        id: 'n8n_webhook' as WhatsAppProvider,
                        title: 'n8n / Custom Webhook',
                        desc: 'Kirim JSON ke webhook n8n, Make, atau bot WA klinik sendiri.',
                      },
                      {
                        id: 'fonnte' as WhatsAppProvider,
                        title: 'Fonnte WhatsApp API',
                        desc: 'Gateway WhatsApp populer Indonesia (api.fonnte.com/send).',
                      },
                      {
                        id: 'wablas' as WhatsAppProvider,
                        title: 'Wablas Gateway',
                        desc: 'REST API Wablas untuk pengiriman otomatis nomor klinik.',
                      },
                      {
                        id: 'meta_cloud' as WhatsAppProvider,
                        title: 'Meta Cloud API (Resmi)',
                        desc: 'WhatsApp Business Platform Graph API resmi dari Meta.',
                      },
                    ]
                  ).map((item) => {
                    const selected = currentWaConfig.provider === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          updateWaConfig({
                            provider: item.id,
                            endpointUrl:
                              item.id === 'fonnte' && !currentWaConfig.endpointUrl
                                ? 'https://api.fonnte.com/send'
                                : item.id === 'wablas' && !currentWaConfig.endpointUrl
                                ? 'https://solo.wablas.com/api/send-message'
                                : currentWaConfig.endpointUrl,
                          })
                        }
                        className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                          selected
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-950 shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="font-bold flex items-center justify-between">
                          <span>{item.title}</span>
                          {selected && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                        </div>
                        <p className="text-[11px] opacity-75 mt-1 leading-relaxed">{item.desc}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Waktu Pengingat Sebelum Kedatangan
                    </label>
                    <select
                      aria-label="Waktu pengingat sebelum kedatangan"
                      value={currentWaConfig.leadTimeMinutes || 60}
                      onChange={(e) => updateWaConfig({ leadTimeMinutes: Number(e.target.value) })}
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-semibold"
                    >
                      <option value={30}>30 Menit Sebelum Jam Kedatangan</option>
                      <option value={45}>45 Menit Sebelum Jam Kedatangan</option>
                      <option value={60}>60 Menit / 1 Jam Sebelum (Direkomendasikan)</option>
                      <option value={90}>90 Menit (1,5 Jam) Sebelum Kedatangan</option>
                      <option value={120}>120 Menit (2 Jam) Sebelum Kedatangan</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Nomor Pengirim / WA Klinik (Opsional)
                    </label>
                    <input
                      type="text"
                      value={currentWaConfig.senderPhone || ''}
                      onChange={(e) => updateWaConfig({ senderPhone: e.target.value })}
                      placeholder="contoh: 6281234567890"
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="font-bold text-slate-700 block mb-1">
                      URL Endpoint / Webhook Gateway
                    </label>
                    <input
                      type="url"
                      value={currentWaConfig.endpointUrl || ''}
                      onChange={(e) => updateWaConfig({ endpointUrl: e.target.value })}
                      placeholder={
                        currentWaConfig.provider === 'fonnte'
                          ? 'https://api.fonnte.com/send'
                          : currentWaConfig.provider === 'wablas'
                          ? 'https://solo.wablas.com/api/send-message'
                          : currentWaConfig.provider === 'meta_cloud'
                          ? 'https://graph.facebook.com/v19.0/PHONE_NUMBER_ID/messages'
                          : 'https://n8n.domainklinik.id/webhook/kirim-pengingat-wa'
                      }
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="font-bold text-slate-700 block mb-1">
                      Authorization Token / Secret Header (Opsional)
                    </label>
                    <input
                      type="password"
                      value={currentWaConfig.apiToken || ''}
                      onChange={(e) => updateWaConfig({ apiToken: e.target.value })}
                      placeholder="Token Fonnte, Token Wablas, Bearer Meta Cloud, atau Secret Webhook"
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Disimpan pada konfigurasi server/klinik lokal. Untuk Fonnte/Wablas dikirim pada header <code className="font-mono">Authorization</code>.
                    </p>
                  </div>
                </div>
              </div>

              {/* Editor Template Pesan Dinamis */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                    <span>2. Template Pesan Pengingat H-1 Jam</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => updateWaConfig({ messageTemplate: getDefaultWhatsAppConfig().messageTemplate })}
                    className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
                  >
                    Reset Template Bawaan
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span className="text-slate-500 font-medium mr-1 py-1">Sisipkan Variabel:</span>
                  {['{nama}', '{klinik}', '{layanan}', '{jam}', '{sesi}', '{tanggal}', '{antrean}'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() =>
                        updateWaConfig({
                          messageTemplate: `${currentWaConfig.messageTemplate || ''} ${chip}`.trimStart(),
                        })
                      }
                      className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 font-mono font-bold cursor-pointer transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={6}
                  value={currentWaConfig.messageTemplate || ''}
                  onChange={(e) => updateWaConfig({ messageTemplate: e.target.value })}
                  className="w-full p-3 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs leading-relaxed focus:outline-emerald-600"
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveConfig}
                    className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-2xs cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Simpan Pengaturan Notifikasi WA</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Kolom Kanan: Pratinjau WhatsApp & Uji Koneksi Gateway */}
            <div className="space-y-6">
              {/* Live WhatsApp Bubble Preview */}
              <div className="bg-slate-900 rounded-2xl p-5 text-white shadow-sm space-y-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Pratinjau Pesan WhatsApp Pasien</span>
                </h4>

                <div className="bg-[#e5ddd5] rounded-xl p-3.5 text-slate-900">
                  <div className="bg-white rounded-xl rounded-tl-none p-3 shadow-xs text-[11px] leading-relaxed whitespace-pre-wrap break-words">
                    {renderWhatsAppTemplate(currentWaConfig.messageTemplate, {
                      nama: 'Budi Santoso',
                      klinik: config.profile?.name || 'Praktek Mandiri Dokter Gigi MYDSC',
                      layanan: 'Scaling & Polishing Karang Gigi',
                      jam: '14:00',
                      sesi: 'Sesi B (Siang–Sore)',
                      tanggal: new Date().toISOString().slice(0, 10),
                      antrean: 'B04',
                    })}
                    <div className="text-[9px] text-slate-400 text-right mt-1.5 font-mono">
                      13:00 ✓✓
                    </div>
                  </div>
                </div>
              </div>

              {/* Tes Kirim Pesan Gateway */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4 text-xs">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-2">
                  <Send className="w-4 h-4 text-emerald-600" />
                  <span>Uji Coba Pengiriman Gateway</span>
                </h4>
                <p className="text-slate-500 leading-relaxed text-[11px]">
                  Pastikan webhook/gateway WhatsApp aktif, lalu masukkan nomor HP Anda untuk mengirim pesan percobaan langsung.
                </p>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Nomor WhatsApp Uji Coba
                  </label>
                  <input
                    type="tel"
                    value={waTestPhone}
                    onChange={(e) => setWaTestPhone(e.target.value)}
                    placeholder="0812-3456-7890"
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleTestWaGateway}
                  disabled={waTesting}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{waTesting ? 'Mengirim Pesan Uji...' : 'Simpan & Kirim Tes WhatsApp'}</span>
                </button>

                {waTestResult && (
                  <div
                    className={`p-3 rounded-xl border text-[11px] leading-relaxed ${
                      waTestResult.ok
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-rose-50 border-rose-200 text-rose-900'
                    }`}
                  >
                    <strong className="block mb-0.5">
                      {waTestResult.ok ? 'Koneksi Berhasil!' : 'Pengiriman Gagal'}
                    </strong>
                    <span>{waTestResult.detail}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Pengaturan Tampilan TV (R3 Requirement) */}
      {activeTab === 'tv' && displaySettings && (
        <div className="space-y-6">
          {/* Header Action & Quick Links */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Tv className="w-5 h-5 text-teal-600" />
                <span>Pengaturan Tampilan TV Ruang Tunggu</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Konfigurasi tema, running text, suara panggil, video YouTube, dan aturan privasi tanpa nama pasien
              </p>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={getPortalLink('tv').href}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors border border-slate-200"
              >
                <span>Buka Layar TV</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>

              <a
                href="/tv/preview"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 bg-teal-50 hover:bg-teal-100 text-teal-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors border border-teal-200"
              >
                <span>Preview TV</span>
                <Monitor className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Mode Switcher: Standard vs Custom */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Mode Tampilan Layar
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label
                onClick={() => setDisplaySettings({ ...displaySettings, mode: 'standard' })}
                className={`p-4 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                  displaySettings.mode === 'standard'
                    ? 'bg-teal-50 border-teal-400 text-teal-950 font-bold'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="displayMode"
                  checked={displaySettings.mode === 'standard'}
                  onChange={() => {}}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-bold text-sm">Mode Standar (Bawaan)</div>
                  <div className="text-[11px] font-normal opacity-75 mt-0.5">
                    Tampilan dua unit polos, tema gelap kontras tinggi, dan nomor berikutnya standar.
                  </div>
                </div>
              </label>

              <label
                onClick={() => setDisplaySettings({ ...displaySettings, mode: 'custom' })}
                className={`p-4 rounded-xl border flex items-start gap-3 cursor-pointer transition-all ${
                  displaySettings.mode === 'custom'
                    ? 'bg-teal-50 border-teal-400 text-teal-950 font-bold'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="displayMode"
                  checked={displaySettings.mode === 'custom'}
                  onChange={() => {}}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-bold text-sm">Mode Kustom (Penuh)</div>
                  <div className="text-[11px] font-normal opacity-75 mt-0.5">
                    Aktifkan tema kustom, logo klinik, video YouTube, running text, dan penyesuaian suara.
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Identitas Klinik & Elemen Tampilan */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Identitas Klinik & Saklar Elemen
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nama Klinik di TV
                </label>
                <input
                  type="text"
                  value={displaySettings.clinicName}
                  onChange={(e) =>
                    setDisplaySettings({ ...displaySettings, clinicName: e.target.value })
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  URL Gambar Logo Klinik (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="https://.../logo.png"
                  value={displaySettings.logoUrl || ''}
                  onChange={(e) =>
                    setDisplaySettings({
                      ...displaySettings,
                      logoUrl: e.target.value.trim() || null,
                    })
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <label className="block font-bold text-slate-700 mb-2 text-xs">
                Saklar Elemen Header & Unit:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={displaySettings.elements.showClinicName}
                    onChange={(e) =>
                      setDisplaySettings({
                        ...displaySettings,
                        elements: {
                          ...displaySettings.elements,
                          showClinicName: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Nama Klinik</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={displaySettings.elements.showLogo}
                    onChange={(e) =>
                      setDisplaySettings({
                        ...displaySettings,
                        elements: {
                          ...displaySettings.elements,
                          showLogo: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Logo Klinik</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={displaySettings.elements.showClock}
                    onChange={(e) =>
                      setDisplaySettings({
                        ...displaySettings,
                        elements: {
                          ...displaySettings.elements,
                          showClock: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Jam & Tanggal WIB</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={displaySettings.elements.showDoctorName}
                    onChange={(e) =>
                      setDisplaySettings({
                        ...displaySettings,
                        elements: {
                          ...displaySettings.elements,
                          showDoctorName: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Nama Dokter di Unit</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={displaySettings.elements.showNextList}
                    onChange={(e) =>
                      setDisplaySettings({
                        ...displaySettings,
                        elements: {
                          ...displaySettings.elements,
                          showNextList: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Daftar Antrean Berikutnya</span>
                </label>
              </div>
            </div>
          </div>

          {/* Tema, Preset & Antrean Berikutnya */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Tema Visual & Jumlah Antrean Berikutnya
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {/* Preset Pilihan */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Preset Palet Warna
                </label>
                <select
                  aria-label="Pilih preset warna"
                  value={displaySettings.theme.preset}
                  onChange={(e) =>
                    setDisplaySettings({
                      ...displaySettings,
                      theme: {
                        ...displaySettings.theme,
                        preset: e.target.value as "teal" | "navy" | "forest" | "warm" | "mono",
                      },
                    })
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                >
                  <option value="teal">Teal (Hijau Toska Klinik)</option>
                  <option value="navy">Navy (Biru Laut Modern)</option>
                  <option value="forest">Forest (Hijau Zamrud Alam)</option>
                  <option value="warm">Warm (Oranye/Amber Hangat)</option>
                  <option value="mono">Mono (Monokrom Minimalis)</option>
                </select>
              </div>

              {/* Mode Terang / Gelap */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Latar Belakang TV
                </label>
                <select
                  aria-label="Pilih latar belakang TV"
                  value={displaySettings.theme.mode}
                  onChange={(e) =>
                    setDisplaySettings({
                      ...displaySettings,
                      theme: {
                        ...displaySettings.theme,
                        mode: e.target.value as "dark" | "light",
                      },
                    })
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                >
                  <option value="dark">Mode Gelap (Direkomendasikan TV)</option>
                  <option value="light">Mode Terang (Putih Bersih)</option>
                </select>
              </div>

              {/* Jumlah Antrean Berikutnya */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Jumlah Nomor Antrean Berikutnya
                </label>
                <select
                  aria-label="Pilih jumlah nomor antrean berikutnya"
                  value={displaySettings.showNextCount}
                  onChange={(e) =>
                    setDisplaySettings({
                      ...displaySettings,
                      showNextCount: parseInt(e.target.value, 10) as 3 | 4 | 5,
                    })
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-bold"
                >
                  <option value="3">3 Nomor Berikutnya</option>
                  <option value="4">4 Nomor Berikutnya</option>
                  <option value="5">5 Nomor Berikutnya</option>
                </select>
              </div>
            </div>
          </div>

          {/* Running Text (Ticker) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                <span>Running Text (Teks Berjalan Bar Bawah)</span>
              </h4>
              <label className="flex items-center gap-2 text-xs font-bold text-teal-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={displaySettings.ticker.enabled}
                  onChange={(e) =>
                    setDisplaySettings({
                      ...displaySettings,
                      ticker: {
                        ...displaySettings.ticker,
                        enabled: e.target.checked,
                      },
                    })
                  }
                />
                <span>Aktifkan Ticker</span>
              </label>
            </div>

            {displaySettings.ticker.enabled && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-3">
                  <span className="text-slate-500 font-semibold">Kecepatan Gulir:</span>
                  {(['slow', 'normal', 'fast'] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() =>
                        setDisplaySettings({
                          ...displaySettings,
                          ticker: { ...displaySettings.ticker, speed: spd },
                        })
                      }
                      className={`px-3 py-1 rounded-lg border font-bold capitalize transition-colors ${
                        displaySettings.ticker.speed === spd
                          ? 'bg-teal-600 text-white border-teal-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {spd === 'slow' ? 'Lambat' : spd === 'normal' ? 'Sedang' : 'Cepat'}
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  {displaySettings.ticker.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-2"
                    >
                      <span className="text-slate-800 font-medium truncate flex-1">
                        {idx + 1}. {item}
                      </span>
                      <button
                        onClick={() => handleRemoveTickerItem(idx)}
                        className="text-slate-400 hover:text-rose-600 p-1"
                        title="Hapus pesan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Form Tambah Pesan */}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    maxLength={160}
                    placeholder="Tulis pesan pengumuman ruang tunggu (maks 160 karakter)..."
                    value={newTickerText}
                    onChange={(e) => setNewTickerText(e.target.value)}
                    className="flex-1 p-2 border border-slate-200 rounded-xl bg-white text-slate-900"
                  />
                  <button
                    onClick={handleAddTickerItem}
                    className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold transition-colors cursor-pointer"
                  >
                    Tambah Pesan
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Pengaturan Suara Panggilan (Voice) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-teal-600" />
                <span>Suara Panggilan Antrean (Web Speech)</span>
              </h4>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleTestVoiceCall}
                  className="px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                >
                  <Volume2 className="w-3.5 h-3.5 text-amber-600" />
                  <span>Tes Suara Panggilan</span>
                </button>
                <label className="flex items-center gap-2 text-xs font-bold text-teal-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={displaySettings.voice.enabled}
                    onChange={(e) =>
                      setDisplaySettings({
                        ...displaySettings,
                        voice: {
                          ...displaySettings.voice,
                          enabled: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Suara Aktif</span>
                </label>
              </div>
            </div>

            {displaySettings.voice.enabled && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Template Kalimat Panggilan
                  </label>
                  <input
                    type="text"
                    value={displaySettings.voice.template}
                    onChange={(e) =>
                      setDisplaySettings({
                        ...displaySettings,
                        voice: {
                          ...displaySettings.voice,
                          template: e.target.value,
                        },
                      })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono text-xs"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Gunakan tag <code>{'{queueNo}'}</code> untuk nomor antrean dan <code>{'{unit}'}</code> untuk nama dental unit.
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Pengulangan Panggilan
                  </label>
                  <select
                    aria-label="Pilih pengulangan panggilan"
                    value={displaySettings.voice.repeat}
                    onChange={(e) =>
                      setDisplaySettings({
                        ...displaySettings,
                        voice: {
                          ...displaySettings.voice,
                          repeat: parseInt(e.target.value, 10) as 1 | 2,
                        },
                      })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                  >
                    <option value="1">1 Kali Panggilan</option>
                    <option value="2">2 Kali Panggilan Otomatis (Jeda 4 detik)</option>
                  </select>
                </div>

                <div>
                  <div className="flex justify-between font-bold text-slate-700 mb-1">
                    <span>Kecepatan Bicara (Speed):</span>
                    <span>{displaySettings.voice.rate.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.6"
                    max="1.2"
                    step="0.05"
                    value={displaySettings.voice.rate}
                    onChange={(e) =>
                      setDisplaySettings({
                        ...displaySettings,
                        voice: {
                          ...displaySettings.voice,
                          rate: parseFloat(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-teal-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-bold text-slate-700 mb-1">
                    <span>Tinggi Nada (Pitch):</span>
                    <span>{displaySettings.voice.pitch.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.8"
                    max="1.2"
                    step="0.05"
                    value={displaySettings.voice.pitch}
                    onChange={(e) =>
                      setDisplaySettings({
                        ...displaySettings,
                        voice: {
                          ...displaySettings.voice,
                          pitch: parseFloat(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-teal-600"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Video Edukasi YouTube */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                <Film className="w-4 h-4 text-teal-600" />
                <span>Video Edukasi YouTube di Display TV</span>
              </h4>
              <label className="flex items-center gap-2 text-xs font-bold text-teal-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={displaySettings.video.enabled}
                  onChange={(e) =>
                    setDisplaySettings({
                      ...displaySettings,
                      video: {
                        ...displaySettings.video,
                        enabled: e.target.checked,
                      },
                    })
                  }
                />
                <span>Aktifkan Video</span>
              </label>
            </div>

            {displaySettings.video.enabled && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Tata Letak Video (Layout)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDisplaySettings({
                            ...displaySettings,
                            video: { ...displaySettings.video, layout: 'side' },
                          })
                        }
                        className={`p-2.5 rounded-xl border text-center font-bold ${
                          displaySettings.video.layout === 'side'
                            ? 'bg-teal-50 border-teal-400 text-teal-900'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        Samping Kanan (Side)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDisplaySettings({
                            ...displaySettings,
                            video: { ...displaySettings.video, layout: 'bottom' },
                          })
                        }
                        className={`p-2.5 rounded-xl border text-center font-bold ${
                          displaySettings.video.layout === 'bottom'
                            ? 'bg-teal-50 border-teal-400 text-teal-900'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        Bawah Unit (Bottom)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Saat Panggilan Suara
                    </label>
                    <label className="flex items-center gap-2 p-2.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 mt-1">
                      <input
                        type="checkbox"
                        checked={displaySettings.video.pauseDuringCall}
                        onChange={(e) =>
                          setDisplaySettings({
                            ...displaySettings,
                            video: {
                              ...displaySettings.video,
                              pauseDuringCall: e.target.checked,
                            },
                          })
                        }
                      />
                      <span>Bungkam / Redupkan video saat panggilan nomor berbunyi</span>
                    </label>
                  </div>
                </div>

                {/* List Video */}
                <div className="space-y-2">
                  <span className="font-bold text-slate-700 block">Daftar Playlist Video:</span>
                  {displaySettings.video.items.map((vid) => (
                    <div
                      key={vid.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-900 truncate">{vid.title}</div>
                        <div className="text-[11px] text-slate-500 font-mono truncate">
                          {vid.youtubeUrl}
                        </div>
                      </div>
                      <button
                        onClick={() => handleRemoveVideoItem(vid.id)}
                        className="text-slate-400 hover:text-rose-600 p-1"
                        title="Hapus video"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add Video Form */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <span className="font-bold text-slate-700 block">Tambah Video YouTube Baru:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Judul Video (misal: Tips Menyikat Gigi)"
                      value={newVideoTitle}
                      onChange={(e) => setNewVideoTitle(e.target.value)}
                      className="p-2 border border-slate-200 rounded-xl bg-white text-slate-900"
                    />
                    <input
                      type="text"
                      placeholder="URL YouTube (misal: https://youtube.com/watch?v=...)"
                      value={newVideoUrl}
                      onChange={(e) => setNewVideoUrl(e.target.value)}
                      className="p-2 border border-slate-200 rounded-xl bg-white text-slate-900"
                    />
                  </div>
                  <button
                    onClick={handleAddVideoItem}
                    className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold transition-colors cursor-pointer"
                  >
                    Tambah ke Playlist
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Aturan Privasi Pasien (STRICT NO PATIENT NAME) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-600" />
              <span>Standar Privasi Pasien Display TV</span>
            </h4>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1 text-slate-700">
              <span className="font-bold text-slate-900 block">
                Perlindungan Identitas Pasien di Ruang Tunggu:
              </span>
              <p className="text-slate-600 text-[11px] leading-relaxed">
                Display TV <strong>tidak pernah menampilkan nama lengkap pasien</strong> demi menjaga kerahasiaan medis. Pasien dipanggil dan ditampilkan hanya dengan nomor antrean (contoh: <code>B03</code>).
              </p>
            </div>

            <label className="flex items-center gap-3 p-3.5 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-50 text-xs">
              <input
                type="checkbox"
                checked={displaySettings.privacy.showInitials}
                onChange={(e) =>
                  setDisplaySettings({
                    ...displaySettings,
                    privacy: {
                      ...displaySettings.privacy,
                      showInitials: e.target.checked,
                    },
                  })
                }
              />
              <div>
                <span className="font-bold text-slate-900">
                  Tampilkan Inisial Singkat Pasien
                </span>
                <span className="text-[11px] text-slate-500 block">
                  Contoh: Menampilkan <code>B03 · A.F.</code> sebagai bantuan verifikasi pasien di ruang tunggu tanpa membuka nama lengkap.
                </span>
              </div>
            </label>
          </div>
        </div>
      )}

      {/* Tab 5: Kelola Pengguna */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-600" />
                <span>Manajemen Pengguna & Hak Akses Klinik</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Akun Super Admin (Owner), Dokter Gigi, dan Staf Front terpisah sesuai tugasnya masing-masing
              </p>
            </div>

            <button
              onClick={() => setShowAddUserModal(true)}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Pengguna Baru</span>
            </button>
          </div>

          {/* User Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-bold uppercase tracking-wider">
                  <th className="py-3 px-4">Nama Pengguna</th>
                  <th className="py-3 px-4">Peran (Roles)</th>
                  <th className="py-3 px-4">Penugasan Unit</th>
                  <th className="py-3 px-4">Status Akun</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {appUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{u.name}</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                        {u.username ? (
                          <span className="font-mono font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-1.5 py-0.2 rounded">
                            @{u.username}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Tanpa username</span>
                        )}
                        {u.email && <span className="text-slate-400">· {u.email}</span>}
                      </div>
                      <div className="mt-1">
                        {u.hasPassword ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                            <KeyRound className="w-2.5 h-2.5" />
                            Sandi Aktif
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                            Belum Ada Sandi
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {u.roles.map((r) => {
                          if (r === 'super_admin') {
                            return (
                              <span
                                key={r}
                                className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-900 border border-purple-300"
                              >
                                Super Admin (Owner)
                              </span>
                            );
                          }
                          if (r === 'admin') {
                            return (
                              <span
                                key={r}
                                className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200"
                              >
                                Admin Klinik
                              </span>
                            );
                          }
                          if (r === 'doctor') {
                            return (
                              <span
                                key={r}
                                className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200"
                              >
                                Dokter Gigi
                              </span>
                            );
                          }
                          return (
                            <span
                              key={r}
                              className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200"
                            >
                              Staf Pendaftaran
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {u.roles.includes('super_admin') ? (
                        <span className="font-semibold text-purple-800 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded text-[11px]">
                          Manajemen & Owner Klinik
                        </span>
                      ) : u.unitId ? (
                        <span className="font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded text-[11px]">
                          Dental Unit {u.unitId}
                        </span>
                      ) : u.roles.includes('admin') ? (
                        <span className="text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded text-[11px] font-semibold">
                          Operasional Klinik
                        </span>
                      ) : (
                        <span className="text-slate-500 text-[11px]">Front Office / Meja Depan</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      {u.active ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                          <Check className="w-3 h-3 text-emerald-600" />
                          Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded">
                          <X className="w-3 h-3 text-rose-600" />
                          Nonaktif
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          onClick={() =>
                            setAccountModal({
                              open: true,
                              user: u,
                              username: u.username || '',
                              email: u.email || '',
                              roles: u.roles?.length ? [...u.roles] : ['staff'],
                              unitId: u.unitId ?? null,
                              newPassword: '',
                            })
                          }
                          className="px-2.5 py-1 text-teal-800 hover:text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                          title="Atur Username, Email, Peran & Kata Sandi"
                        >
                          <KeyRound className="w-3 h-3 text-teal-600" />
                          <span>Atur Akses</span>
                        </button>

                        <button
                          onClick={() => setResetPinModal({ open: true, user: u, newPin: '' })}
                          className="px-2.5 py-1 text-slate-700 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                          title="Reset PIN masuk pengguna"
                        >
                          <Lock className="w-3 h-3 text-slate-600" />
                          <span>Reset PIN</span>
                        </button>

                        <button
                          onClick={() => handleToggleUserActive(u)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border flex items-center gap-1 transition-colors cursor-pointer ${
                            u.active
                              ? 'text-rose-700 bg-rose-50 hover:bg-rose-100 border-rose-200'
                              : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                          }`}
                          title={u.active ? 'Nonaktifkan akun pengguna' : 'Aktifkan akun pengguna'}
                        >
                          {u.active ? (
                            <>
                              <UserX className="w-3 h-3" />
                              <span>Nonaktifkan</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3 h-3" />
                              <span>Aktifkan</span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 6: Log Akses Rekam Medis */}
      {activeTab === 'access-logs' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-teal-600" />
                <span>Audit Trail & Log Akses Rekam Medis</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Riwayat pembukaan, penambahan, dan perbaruan data rekam medis pasien sesuai regulasi kerahasiaan
              </p>
            </div>

            <button
              onClick={loadAccessLogs}
              disabled={loadingLogs}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 border border-slate-200"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
              <span>Refresh Log</span>
            </button>
          </div>

          {/* Privacy & Audit Info Notice */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <span className="font-bold text-slate-900">Perlindungan Kerahasiaan Rekam Medis (Permenkes 24/2022):</span>
              <p className="text-slate-600 text-[11px] leading-relaxed">
                Staf pendaftaran dibatasi secara sistem dari melihat catatan klinis, nomor gigi, alergi, dan riwayat tindakan pasien. Setiap akses oleh dokter dan admin tercatat otomatis pada tabel audit di bawah ini.
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Cari nama pasien atau dokter/pengguna..."
                value={logSearchTerm}
                onChange={(e) => setLogSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl bg-white text-slate-900 focus:ring-1 focus:ring-teal-500"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-slate-500 font-medium">Tipe Aksi:</span>
              <select
                aria-label="Filter tipe aksi log"
                value={logActionFilter}
                onChange={(e) => setLogActionFilter(e.target.value)}
                className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800"
              >
                <option value="all">Semua Aksi</option>
                <option value="view">Lihat Catatan (View)</option>
                <option value="create">Tulis Catatan (Create)</option>
                <option value="update">Perbarui Catatan (Update)</option>
              </select>
            </div>
          </div>

          {/* Log Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-bold uppercase tracking-wider">
                  <th className="py-3 px-4">Waktu Akses (WIB)</th>
                  <th className="py-3 px-4">Pengguna / Petugas</th>
                  <th className="py-3 px-4">Jenis Tindakan</th>
                  <th className="py-3 px-4">Pasien Terkait</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filteredAccessLogs.map((log) => {
                  const dateObj = new Date(log.at);
                  const formattedDate = dateObj.toLocaleDateString('id-ID', {
                    timeZone: 'Asia/Jakarta',
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  });
                  const formattedTime = dateObj.toLocaleTimeString('id-ID', {
                    timeZone: 'Asia/Jakarta',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  }) + ' WIB';

                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{formattedTime}</div>
                        <div className="text-[11px] text-slate-400">{formattedDate}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-900">{log.userName}</span>
                      </td>
                      <td className="py-3 px-4">
                        {log.action === 'create' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                            <Plus className="w-3 h-3 text-teal-600" />
                            Tambah Catatan RM
                          </span>
                        ) : log.action === 'update' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                            <Edit3 className="w-3 h-3 text-sky-600" />
                            Perbarui Catatan
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            <Eye className="w-3 h-3 text-slate-500" />
                            Buka / Lihat Detail
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900">{log.patientName}</span>
                        <span className="text-[11px] text-slate-400 block font-mono">
                          ID: {log.patientId}
                        </span>
                      </td>
                    </tr>
                  );
                })}

                {filteredAccessLogs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400 text-xs">
                      Tidak ada rekaman log akses rekam medis yang sesuai.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 7: Statistik & Laporan */}
      {activeTab === 'reports' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Header Banner */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-teal-600" />
              <span>Pusat Analitik, Statistik Kinerja & Laporan Operasional Klinik</span>
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Pantau volume kunjungan dental, utilisasi kursi per unit, tren tindakan medis terpopuler, rekapitulasi kasir, serta ekspor berkas data dalam format CSV UTF-8 BOM untuk Microsoft Excel & Google Sheets.
            </p>
          </div>

          {/* Interactive Recharts Visit & Attendance Statistics (Daily & Monthly) */}
          <VisitStatisticsDashboard
            patients={reportPatients}
            queue={reportQueue}
            appointments={reportAppointments}
          />

          {/* Manual Safety Database Backup Banner (JSON) */}
          <div className="bg-gradient-to-r from-teal-900 via-teal-800 to-slate-900 rounded-2xl p-5 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-teal-500/20 text-teal-300 border border-teal-400/30 flex items-center justify-center">
                  <Database className="w-4 h-4" />
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                  Cadangan Keselamatan Database (Safety Backup)
                </span>
              </div>
              <h3 className="text-base font-bold text-white tracking-tight">
                Unduh Cadangan Penuh Database Klinik (.JSON)
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Amankan seluruh data klinik Anda (rekam medis pasien, odontogram FDI, faktur kasir, antrean harian, dan profil legalitas praktik) dalam satu berkas JSON terstruktur yang aman dan dapat dipulihkan kapan saja.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadBackup}
                disabled={backupLoading}
                className="px-5 py-2.5 bg-teal-400 hover:bg-teal-300 active:bg-teal-500 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>{backupLoading ? 'Menyiapkan Data...' : 'Unduh Backup (.JSON)'}</span>
              </button>
            </div>
          </div>

          {/* Export Cards Grid (5 Pilihan File CSV UTF-8) */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Pilihan Ekspor Berkas Data Lengkap (Format CSV UTF-8 BOM)
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Card 1: Data Pasien */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-teal-300 transition-colors">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
                      <Users className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                      .CSV (Excel)
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Master Data Pasien & Riwayat Medis
                  </h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    ID pasien, nama lengkap, usia, nomor telepon WhatsApp, jumlah kunjungan, riwayat alergi obat dan penyakit sistemik.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportPatients}
                  className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Data Pasien (CSV)</span>
                </button>
              </div>

              {/* Card 2: Riwayat Tindakan Medis */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-teal-300 transition-colors">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700">
                      <FileSpreadsheet className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                      .CSV (Excel)
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Riwayat Tindakan & Odontogram
                  </h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Seluruh linimasa kunjungan, nomor elemen gigi notasi FDI (11–85), keluhan, tindakan klinis dokter, dan resep obat.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportVisits}
                  className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Tindakan Medis (CSV)</span>
                </button>
              </div>

              {/* Card 3: Rekapitulasi Antrean Hari Ini */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-teal-300 transition-colors">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
                      <Clock className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                      .CSV (Excel)
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Rekapitulasi Antrean Hari Ini
                  </h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Daftar nomor antrean (misal B01, B02), sesi pelayanan, status kedatangan ruang tunggu, Dental Unit, dan tanda darurat.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportQueue}
                  className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Antrean Hari Ini (CSV)</span>
                </button>
              </div>

              {/* Card 4: Log Audit Akses Rekam Medis */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-teal-300 transition-colors">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-700">
                      <ShieldCheck className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                      .CSV (Excel)
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Log Jejak Audit Akses RM
                  </h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Stempel waktu WIB, nama akun petugas pengakses, jenis aksi (buka/buat/ubah), dan ID pasien yang diakses untuk regulasi.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportLogs}
                  className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Log Audit (CSV)</span>
                </button>
              </div>

              {/* Card 5: Rekapitulasi Kasir & Billing */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-teal-300 transition-colors">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                      <DollarSign className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                      .CSV (Excel)
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Laporan Transaksi Kasir & Billing
                  </h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Nomor kuitansi invoice, tanggal, rincian biaya tindakan, obat, diskon, metode pembayaran (QRIS/tunai), dan nama kasir.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportInvoices}
                  className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh Laporan Kasir (CSV)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Backend Connectivity & Diagnostic Ping Tool */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Server className="w-5 h-5 text-teal-600" />
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Status Koneksi Server & Diagnostik API
                  </h4>
                  <p className="text-xs text-slate-500">
                    Verifikasi sinkronisasi data real-time antara domain klinik dan server Node.js
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleTestPing}
                disabled={pingState?.testing}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-2xs transition-colors cursor-pointer shrink-0"
              >
                <Wifi className="w-3.5 h-3.5 text-teal-400" />
                <span>{pingState?.testing ? 'Menguji Koneksi...' : 'Uji Latensi Ping API'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Mode Sistem Saat Ini</span>
                <p className={`font-bold text-sm flex items-center gap-1.5 ${USE_MOCK ? 'text-amber-700' : 'text-teal-800'}`}>
                  <span className={`w-2.5 h-2.5 rounded-full inline-block ${USE_MOCK ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'}`} />
                  <span>{USE_MOCK ? 'Mode Offline Browser (Mock)' : 'Server Terpusat Aktif (Live API)'}</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  {USE_MOCK ? 'VITE_USE_MOCK = true (Data hanya di browser ini)' : 'VITE_USE_MOCK = false (Tersinkronisasi)'}
                </p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Endpoint API Aktif</span>
                <p className="font-mono font-bold text-slate-800 text-xs truncate">
                  {API_BASE_URL.startsWith('http')
                    ? API_BASE_URL
                    : `${typeof window !== 'undefined' ? window.location.origin : ''}${API_BASE_URL}`}
                </p>
                <p className="text-[11px] text-slate-500">Polling Sinkronisasi: 3000 ms (3 detik)</p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Hasil Uji Latensi</span>
                {pingState ? (
                  pingState.testing ? (
                    <p className="text-xs font-bold text-amber-600">Mengukur waktu respons...</p>
                  ) : pingState.ok ? (
                    <p className="font-bold text-emerald-700 text-sm flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{pingState.latency} ms (Terhubung)</span>
                    </p>
                  ) : (
                    <p className="text-xs font-bold text-rose-600">Gagal terhubung ke endpoint</p>
                  )
                ) : (
                  <p className="text-xs text-slate-400">Tekan tombol uji untuk mengecek</p>
                )}
                <p className="text-[11px] text-slate-500">Cek endpoint /api/health</p>
              </div>
            </div>
          </div>

          {/* Printing & Interoperability Guide */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 text-xs text-slate-600 space-y-3">
            <h4 className="font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <Printer className="w-4 h-4 text-teal-600" />
              <span>Panduan Pencetakan Dokumen Resmi Klinik (A4 & POS Termal)</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs leading-relaxed">
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
                <strong className="text-slate-800 block">1. Resume Medis Pasien (A4)</strong>
                <p>
                  Buka menu <strong>Pasien & RM</strong>, pilih salah satu pasien, klik <strong>Cetak Resume</strong>. Dilengkapi kop klinik, ringkasan odontogram kumulatif, histori tindakan, dan tanda tangan DPJP siap PDF.
                </p>
              </div>

              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
                <strong className="text-slate-800 block">2. Lembar Resep Obat (R/)</strong>
                <p>
                  Dapat dicetak langsung dari panel <strong>Meja Kerja</strong> atau dari profil pasien. Mendukung format standar resep dokter gigi (SIP, R/ obat, dosis, aturan pakai) dan tombol langsung kirim salinan resep via WhatsApp.
                </p>
              </div>

              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
                <strong className="text-slate-800 block">3. Kwitansi Kasir & Tiket Antrean</strong>
                <p>
                  Kwitansi pembayaran resmi berstempel LUNAS di menu <strong>Kasir & Billing</strong>, serta tiket nomor antrean termal 58mm / 80mm pada layar pendaftaran walk-in mandiri (<code>/daftar</code>).
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 8: Database & Cadangan (Khusus Super Admin) */}
      {activeTab === 'database' && isSuperAdmin && (
        <div className="space-y-6">
          <input
            type="file"
            ref={jsonFileInputRef}
            onChange={handleFileSelected}
            accept=".json,application/json"
            className="hidden"
          />

          {/* Quick Status Header Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center text-purple-700">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex flex-wrap items-center gap-2">
                    <span>
                      {USE_MOCK
                        ? 'Database Lokal Browser (LocalStorage)'
                        : 'Database Terpusat Server Klinik (clinic_db.json)'}
                    </span>
                    <span
                      className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold border flex items-center gap-1 ${
                        USE_MOCK
                          ? 'bg-amber-50 text-amber-800 border-amber-300'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          USE_MOCK ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'
                        }`}
                      />
                      {USE_MOCK ? 'Mode Lokal Browser (Mock Active)' : 'Mode Produksi · Server Terpusat'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {USE_MOCK
                      ? 'Perhatian: VITE_USE_MOCK sedang aktif. Data tersimpan terpisah per peramban & subdomain; atur VITE_USE_MOCK=false saat build agar daftar. & app. tersinkronisasi.'
                      : 'Seluruh pendaftaran dari kios (/daftar), meja kerja dokter, kasir, dan display TV tersimpan aman dalam satu database server pusat.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={refreshDbStats}
                  className="px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                  <span>Segarkan Status</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  disabled={backupLoading}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{backupLoading ? 'Menyiapkan...' : 'Unduh Cadangan (.json)'}</span>
                </button>
              </div>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Total Pasien
                </span>
                <p className="text-2xl font-black text-slate-900 font-mono">
                  {dbStats?.patientsCount || 0}
                </p>
                <p className="text-[10px] text-slate-400">Termasuk rekam medis & odontogram</p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Total Kunjungan / Tindakan
                </span>
                <p className="text-2xl font-black text-teal-800 font-mono">
                  {dbStats?.visitsCount || 0}
                </p>
                <p className="text-[10px] text-slate-400">Riwayat keluhan, diagnosa & resep</p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  Total Transaksi Kasir
                </span>
                <p className="text-2xl font-black text-sky-800 font-mono">
                  {dbStats?.invoicesCount || 0}
                </p>
                <p className="text-[10px] text-slate-400">Invoice lunas & draf tagihan</p>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                  {USE_MOCK ? 'Memori Browser Terpakai' : 'Ukuran Database Server'}
                </span>
                <p className="text-2xl font-black text-slate-900 font-mono">
                  {dbStats?.storageKb || 0} <span className="text-xs font-normal text-slate-500">KB</span>
                </p>
                <p className="text-[10px] text-slate-400">
                  {USE_MOCK
                    ? 'Dari kapasitas ~5,000 KB LocalStorage'
                    : `Terakhir diperbarui: ${dbStats?.lastUpdated || '-'}`}
                </p>
              </div>
            </div>
          </div>

          {/* Clean Super Admin Actions Grid */}
          <div className={`grid grid-cols-1 md:grid-cols-3 ${USE_MOCK ? 'lg:grid-cols-4' : ''} gap-4`}>
            {/* Card 1: Backup Full */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-teal-300 transition-colors">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
                    <FolderDown className="w-5 h-5" />
                  </span>
                  <span className="text-[10px] font-mono font-bold bg-teal-50 text-teal-700 px-2 py-0.5 rounded border border-teal-200">
                    Format .JSON
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">Cadangkan Penuh</h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Unduh berkas cadangan lengkap berisi data pasien, rekam medis odontogram, kwitansi kasir, pengaturan klinik, dan TV.
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadBackup}
                disabled={backupLoading}
                className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>{backupLoading ? 'Mengemas Cadangan...' : 'Download Backup (.json)'}</span>
              </button>
            </div>

            {/* Card 2: Restore Full */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-sky-300 transition-colors">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700">
                    <Upload className="w-5 h-5" />
                  </span>
                  <span className="text-[10px] font-mono font-bold bg-sky-50 text-sky-700 px-2 py-0.5 rounded border border-sky-200">
                    Import Berkas
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">Pulihkan Cadangan</h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Unggah file cadangan <code className="font-mono">.json</code> untuk memulihkan database klinik ke server pusat tanpa menimpa akun & sandi login.
                </p>
              </div>

              <button
                type="button"
                onClick={() => jsonFileInputRef.current?.click()}
                className="w-full py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload (.json)</span>
              </button>
            </div>

            {/* Card 3: Bersihkan Data Pasien & Antrean Uji Coba */}
            <div className="bg-white rounded-2xl border border-emerald-300 p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-emerald-500 transition-colors bg-emerald-50/20">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="w-9 h-9 rounded-xl bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-800">
                    <Sparkles className="w-5 h-5 text-emerald-700" />
                  </span>
                  <span className="text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded border border-emerald-300">
                    Produksi Bersih
                  </span>
                </div>
                <h4 className="text-sm font-bold text-emerald-950">Bersihkan Data Uji Coba</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Kosongkan seluruh data pasien, antrean, dan transaksi uji coba agar nomor antrean dimulai bersih dari nol. Akun login, layanan, dan pengaturan TV tetap aman.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setCleanProdConfirmModal(true)}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Kosongkan Data Uji Coba</span>
              </button>
            </div>

            {/* Card 4: Reset Demo (Hanya tampil saat VITE_USE_MOCK = true) */}
            {USE_MOCK && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between space-y-4 hover:border-rose-300 transition-colors">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-700">
                      <AlertTriangle className="w-5 h-5" />
                    </span>
                    <span className="text-[10px] font-mono font-bold bg-rose-50 text-rose-700 px-2 py-0.5 rounded border border-rose-200">
                      Mode Lokal
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">Reset Cache Lokal</h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Menghapus cache LocalStorage peramban ini dan memulai ulang penyimpanan lokal dari awal.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setResetDbConfirmModal(true)}
                  className="w-full py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Reset Cache Lokal</span>
                </button>
              </div>
            )}
          </div>

          {/* Live Server Diagnostic Status */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Server className="w-5 h-5 text-teal-600" />
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Diagnostik Sinkronisasi Server (app / daftar / tv / cek)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Pastikan aplikasi terhubung ke backend agar data pendaftaran dari subdomain <code className="font-mono">daftar.</code> otomatis terbaca oleh dokter.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleTestPing}
                disabled={pingState?.testing}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-2xs transition-colors cursor-pointer shrink-0"
              >
                <Wifi className="w-3.5 h-3.5 text-teal-400" />
                <span>{pingState?.testing ? 'Menguji Koneksi...' : 'Uji Koneksi Server (/api/health)'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Mode Penyimpanan</span>
                <p className={`font-bold text-sm flex items-center gap-1.5 ${USE_MOCK ? 'text-amber-700' : 'text-teal-800'}`}>
                  <span className={`w-2.5 h-2.5 rounded-full inline-block ${USE_MOCK ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'}`} />
                  <span>{USE_MOCK ? 'Mock Browser (Terisolasi)' : 'Database Server Pusat'}</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  {USE_MOCK ? 'VITE_USE_MOCK = true' : 'VITE_USE_MOCK = false (Tersinkronisasi)'}
                </p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Endpoint Server</span>
                <p className="font-mono font-bold text-slate-800 text-xs truncate">
                  {API_BASE_URL.startsWith('http')
                    ? API_BASE_URL
                    : `${typeof window !== 'undefined' ? window.location.origin : ''}${API_BASE_URL}`}
                </p>
                <p className="text-[11px] text-slate-500">Antrean aktif saat ini: {dbStats?.queueCount ?? 0} pasien</p>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Status Uji Ping</span>
                {pingState ? (
                  pingState.testing ? (
                    <p className="text-xs font-bold text-amber-600">Mengukur waktu respons...</p>
                  ) : pingState.ok ? (
                    <p className="font-bold text-emerald-700 text-sm flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{pingState.latency} ms (Terhubung)</span>
                    </p>
                  ) : (
                    <p className="text-xs font-bold text-rose-600">Gagal menghubungi server</p>
                  )
                ) : (
                  <p className="text-xs text-slate-400">Tekan tombol uji di kanan atas</p>
                )}
                <p className="text-[11px] text-slate-500">Verifikasi API real-time</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Pulihkan Database */}
      {restoreConfirmModal?.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl animate-in fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Upload className="w-5 h-5 text-sky-600" />
                <span>Konfirmasi Pemulihan Database</span>
              </h3>
              <button
                onClick={() => setRestoreConfirmModal(null)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
              <p>
                Anda akan memulihkan data dari berkas cadangan JSON yang dipilih.
              </p>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px] space-y-1">
                <strong>Perhatian:</strong>
                <p>Data saat ini di browser akan digantikan dengan isi data dari file cadangan ini. Sistem akan otomatis memuat ulang halaman setelah pemulihan selesai.</p>
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRestoreConfirmModal(null)}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeRestore}
                className="flex-1 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl font-bold shadow-2xs cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Ya, Pulihkan Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Reset Database */}
      {resetDbConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl animate-in fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-rose-700 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                <span>Konfirmasi Reset Database</span>
              </h3>
              <button
                onClick={() => setResetDbConfirmModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
              <p>
                Apakah Anda yakin ingin mengembalikan seluruh database ke kondisi awal demo bawaan MYDSC?
              </p>
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 text-[11px] space-y-1">
                <strong>Peringatan Tidak Dapat Dibatalkan:</strong>
                <p>Seluruh rekaman pasien baru, transaksi kasir, dan penyesuaian tarif yang dibuat di browser ini akan dihapus.</p>
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setResetDbConfirmModal(false)}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeResetDatabase}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold shadow-2xs cursor-pointer flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reset Database</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Mulai Mode Produksi Bersih */}
      {cleanProdConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl animate-in fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-emerald-800 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-600" />
                <span>Mulai Mode Produksi Bersih</span>
              </h3>
              <button
                onClick={() => setCleanProdConfirmModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-2.5 leading-relaxed">
              <p>
                Tindakan ini akan <strong>membersihkan seluruh data contoh bawaan (Ahmad Fauzi, Siti Nurhaliza, dkk)</strong> beserta riwayat antrean dummy agar klinik siap beroperasi dengan data pasien asli.
              </p>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-[11px] space-y-1">
                <strong>Yang tetap dipertahankan:</strong>
                <ul className="list-disc list-inside space-y-0.5 text-emerald-800">
                  <li>Daftar master layanan klinik gigi & tarif biaya</li>
                  <li>Jadwal sesi praktek dokter (Pagi, Siang, Malam)</li>
                  <li>Akun login dokter & staf pendaftaran</li>
                  <li>Pengaturan tampilan TV dan running text</li>
                </ul>
              </div>
              <p className="text-[11px] text-slate-500 italic">
                * Nomor antrean berikutnya akan dimulai dari awal untuk pasien riil pertama klinik Anda.
              </p>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCleanProdConfirmModal(false)}
                className="flex-1 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeCleanProduction}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-2xs cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Ya, Aktifkan Data Bersih</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah Pengguna Baru */}
      {showAddUserModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl animate-in fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-teal-600" />
                <span>Tambah Pengguna Klinik Baru</span>
              </h3>
              <button
                onClick={() => setShowAddUserModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nama Lengkap & Gelar
                </label>
                <input
                  type="text"
                  placeholder="Contoh: drg. Sarah Amanda atau Rina (Front Office)"
                  value={newUserForm.name}
                  onChange={(e) => setNewUserForm({ ...newUserForm, name: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Peran Akun (Terpisah Sesuai Tugas)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => toggleRoleSelection('super_admin')}
                    className={`p-2.5 rounded-xl border flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                      newUserForm.roles.includes('super_admin')
                        ? 'bg-purple-100 border-purple-400 text-purple-950 font-bold'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>Super Admin (Owner)</span>
                    <span className="text-[10px] text-slate-500 mt-0.5">Database, Akun & Manajemen</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleRoleSelection('doctor')}
                    className={`p-2.5 rounded-xl border flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                      newUserForm.roles.includes('doctor')
                        ? 'bg-teal-50 border-teal-400 text-teal-900 font-bold'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>Dokter Gigi</span>
                    <span className="text-[10px] text-slate-400 mt-0.5">Pasien, Pendaftaran & TV</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleRoleSelection('staff')}
                    className={`p-2.5 rounded-xl border flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                      newUserForm.roles.includes('staff')
                        ? 'bg-amber-50 border-amber-400 text-amber-900 font-bold'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>Staf Front</span>
                    <span className="text-[10px] text-slate-400 mt-0.5">Antrean & Kasir</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleRoleSelection('admin')}
                    className={`p-2.5 rounded-xl border flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                      newUserForm.roles.includes('admin')
                        ? 'bg-indigo-50 border-indigo-400 text-indigo-900 font-bold'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>Admin Operasional</span>
                    <span className="text-[10px] text-slate-400 mt-0.5">Jadwal, Tarif & Kasir</span>
                  </button>
                </div>
              </div>

              {newUserForm.roles.includes('doctor') && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Penugasan Dental Unit
                  </label>
                  <select
                    aria-label="Pilih penugasan unit"
                    value={newUserForm.unitId || ''}
                    onChange={(e) =>
                      setNewUserForm({
                        ...newUserForm,
                        unitId: e.target.value ? (parseInt(e.target.value, 10) as 1 | 2) : null,
                      })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                  >
                    <option value="">Pilih Dental Unit...</option>
                    <option value="1">Dental Unit 1</option>
                    <option value="2">Dental Unit 2</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Username Login
                  </label>
                  <input
                    type="text"
                    placeholder="contoh: drg.sarah"
                    value={newUserForm.username}
                    onChange={(e) => setNewUserForm({ ...newUserForm, username: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Email (Opsional)
                  </label>
                  <input
                    type="email"
                    placeholder="sarah@dentalmysdc.web.id"
                    value={newUserForm.email}
                    onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Kata Sandi Awal (Minimal 8 Karakter)
                </label>
                <input
                  type="password"
                  minLength={8}
                  placeholder="Digunakan untuk login Username & Sandi"
                  value={newUserForm.password}
                  onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  PIN Masuk 6 Digit (Opsional jika Sandi diisi)
                </label>
                <input
                  type="password"
                  maxLength={6}
                  placeholder="Contoh: 123456"
                  value={newUserForm.pin}
                  onChange={(e) => setNewUserForm({ ...newUserForm, pin: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono tracking-widest text-center text-sm"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  PIN dipakai untuk login cepat dengan keypad layar sentuh di klinik
                </p>
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold shadow-2xs cursor-pointer"
                >
                  Simpan Pengguna
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Atur Username, Email, Peran & Kata Sandi */}
      {accountModal.open && accountModal.user && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl animate-in fade-in my-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-teal-600" />
                <span>Atur Akses, Peran & Kata Sandi</span>
              </h3>
              <button
                onClick={() =>
                  setAccountModal({
                    open: false,
                    user: null,
                    username: '',
                    email: '',
                    roles: ['staff'],
                    unitId: null,
                    newPassword: '',
                  })
                }
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-0.5">
              <p>Pengaturan akses login untuk:</p>
              <p className="font-bold text-slate-900 text-sm">{accountModal.user.name}</p>
            </div>

            <form onSubmit={handleSaveAccountAccess} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Peran Akun (Terpisah)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'super_admin' as Role, label: 'Super Admin (Owner)' },
                      { id: 'doctor' as Role, label: 'Dokter Gigi' },
                      { id: 'staff' as Role, label: 'Staf Front' },
                      { id: 'admin' as Role, label: 'Admin Operasional' },
                    ]
                  ).map((roleOpt) => {
                    const checked = accountModal.roles.includes(roleOpt.id);
                    return (
                      <button
                        key={roleOpt.id}
                        type="button"
                        onClick={() =>
                          setAccountModal((prev) => ({
                            ...prev,
                            roles: [roleOpt.id],
                            unitId: roleOpt.id === 'doctor' ? (prev.unitId || 1) : null,
                          }))
                        }
                        className={`p-2 rounded-xl border font-bold text-center cursor-pointer transition-all ${
                          checked
                            ? roleOpt.id === 'super_admin'
                              ? 'bg-purple-100 border-purple-400 text-purple-950'
                              : 'bg-teal-50 border-teal-400 text-teal-900'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {roleOpt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {accountModal.roles.includes('doctor') && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Penugasan Dental Unit
                  </label>
                  <select
                    aria-label="Penugasan Dental Unit"
                    value={accountModal.unitId || ''}
                    onChange={(e) =>
                      setAccountModal({
                        ...accountModal,
                        unitId: e.target.value ? (parseInt(e.target.value, 10) as 1 | 2) : null,
                      })
                    }
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                  >
                    <option value="">Tidak ditugaskan ke unit</option>
                    <option value="1">Dental Unit 1</option>
                    <option value="2">Dental Unit 2</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Username Login
                </label>
                <input
                  type="text"
                  placeholder="contoh: drg.miftah"
                  value={accountModal.username}
                  onChange={(e) => setAccountModal({ ...accountModal, username: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Minimal 3 karakter (huruf kecil, angka, titik, strip, atau garis bawah).
                </p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Email (Opsional)
                </label>
                <input
                  type="email"
                  placeholder="nama@dentalmysdc.web.id"
                  value={accountModal.email}
                  onChange={(e) => setAccountModal({ ...accountModal, email: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {accountModal.user.hasPassword
                    ? 'Kata Sandi Baru (Kosongkan jika tidak diubah)'
                    : 'Buat Kata Sandi Baru (Minimal 8 Karakter)'}
                </label>
                <input
                  type="password"
                  placeholder={accountModal.user.hasPassword ? '••••••••' : 'Minimal 8 karakter'}
                  value={accountModal.newPassword}
                  onChange={(e) => setAccountModal({ ...accountModal, newPassword: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() =>
                    setAccountModal({
                      open: false,
                      user: null,
                      username: '',
                      email: '',
                      roles: ['staff'],
                      unitId: null,
                      newPassword: '',
                    })
                  }
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold shadow-2xs cursor-pointer"
                >
                  Simpan Akses
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reset PIN Pengguna */}
      {resetPinModal.open && resetPinModal.user && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-6 space-y-4 shadow-xl animate-in fade-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Lock className="w-5 h-5 text-teal-600" />
                <span>Reset PIN Pengguna</span>
              </h3>
              <button
                onClick={() => setResetPinModal({ open: false, user: null, newPin: '' })}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-1">
              <p>Mereset PIN untuk akun:</p>
              <p className="font-bold text-slate-900 text-sm">{resetPinModal.user.name}</p>
              <p className="text-slate-400">Peran: {resetPinModal.user.roles.join(', ')}</p>
            </div>

            <form onSubmit={handleExecuteResetPin} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Masukkan PIN Baru (6 Digit)
                </label>
                <input
                  type="password"
                  maxLength={6}
                  placeholder="6 digit angka"
                  value={resetPinModal.newPin}
                  onChange={(e) =>
                    setResetPinModal({ ...resetPinModal, newPin: e.target.value })
                  }
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 font-mono tracking-widest text-center text-sm"
                  autoFocus
                  required
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setResetPinModal({ open: false, user: null, newPin: '' })}
                  className="flex-1 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold shadow-2xs cursor-pointer"
                >
                  Konfirmasi PIN
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
