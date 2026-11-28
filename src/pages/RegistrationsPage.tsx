import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { api } from '../api/client';
import {
  Appointment,
  ClinicConfig,
  PatientSummary,
  QueueItem,
  Service,
  SessionCode,
  WhatsAppNotificationLog,
} from '../api/types';
import { useToast } from '../context/ToastContext';
import { getStatusMeta, formatWIBTime } from '../utils/status';
import { detectActiveSession, getSessionDetail, parseTimeToMinutes, minutesToHHMM } from '../utils/schedule';
import {
  buildReminderCandidates,
  ReminderCandidate,
  getDefaultWhatsAppConfig,
} from '../utils/whatsappReminder';
import { 
  Plus, 
  Calendar, 
  Search, 
  Filter, 
  Check, 
  X, 
  Phone, 
  User, 
  Clock, 
  Building2, 
  UserPlus,
  CheckCircle2,
  UserCheck,
  ListOrdered,
  Printer,
  Download,
  MessageCircle,
  Send,
  RefreshCw,
  BellRing,
  AlertCircle,
  ExternalLink,
  Settings as SettingsIcon
} from 'lucide-react';
import { exportQueueToCsv } from '../utils/export';

export const RegistrationsPage: React.FC = () => {
  const { success, error, info } = useToast();

  const [activeTab, setActiveTab] = useState<'pending' | 'queue' | 'reminders'>('pending');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [todayQueue, setTodayQueue] = useState<QueueItem[]>([]);
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [waLogs, setWaLogs] = useState<WhatsAppNotificationLog[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [clinicConfig, setClinicConfig] = useState<ClinicConfig | null>(null);
  const [filterSession, setFilterSession] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [scanningWa, setScanningWa] = useState<boolean>(false);
  const [sendingTargetId, setSendingTargetId] = useState<string | null>(null);

  // Ticket printing modal state
  const [ticketToPrint, setTicketToPrint] = useState<QueueItem | null>(null);
  const [includeEstimateOnTicket, setIncludeEstimateOnTicket] = useState<boolean>(false);

  // Manual modal
  const [manualModalOpen, setManualModalOpen] = useState<boolean>(false);
  const [manualForm, setManualForm] = useState<{
    patientName: string;
    age: string;
    phone: string;
    serviceId: string;
    date: string;
    session: SessionCode;
  }>({
    patientName: '',
    age: '',
    phone: '',
    serviceId: '',
    date: new Date().toISOString().slice(0, 10),
    session: 'B',
  });
  const sessionInitializedRef = useRef<boolean>(false);

  const loadData = useCallback(async () => {
    try {
      const [appList, qList, cfg, patList, logList] = await Promise.all([
        api.getAppointments(),
        api.getQueue(),
        api.getConfig(),
        api.getPatients(),
        api.getWhatsAppLogs().catch(() => []),
      ]);
      setAppointments(appList);
      setTodayQueue(qList);
      setClinicConfig(cfg);
      setServices(cfg.services);
      setPatients(patList);
      setWaLogs(logList);
      if (cfg.services.length > 0 && !manualForm.serviceId) {
        setManualForm((prev) => ({ ...prev, serviceId: cfg.services[0].id }));
      }
      if (!sessionInitializedRef.current) {
        const detected = detectActiveSession(cfg);
        setManualForm((prev) => ({ ...prev, session: detected.session }));
        sessionInitializedRef.current = true;
      }
    } catch (e: unknown) {
      console.error(e);
    }
  }, [manualForm.serviceId]);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 5000);
    return () => clearInterval(timer);
  }, [loadData]);

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.patientName.trim()) {
      error('Nama pasien wajib diisi.');
      return;
    }
    const ageNum = parseInt(manualForm.age, 10);
    if (isNaN(ageNum) || ageNum <= 0) {
      error('Umur tidak valid.');
      return;
    }

    try {
      await api.createAppointment({
        patientName: manualForm.patientName.trim(),
        age: ageNum,
        phone: manualForm.phone.trim(),
        serviceId: manualForm.serviceId,
        date: manualForm.date,
        session: manualForm.session,
      });
      success(`Pendaftaran manual atas nama ${manualForm.patientName} berhasil ditambahkan.`);
      setManualModalOpen(false);
      setManualForm({
        patientName: '',
        age: '',
        phone: '',
        serviceId: services[0]?.id || '',
        date: new Date().toISOString().slice(0, 10),
        session: 'B',
      });
      loadData();
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'Gagal menambahkan pendaftaran');
    }
  };

  const handleConfirm = async (id: string) => {
    try {
      const q = await api.confirmAppointment(id);
      success(`Pendaftaran dikonfirmasi ke antrean! Nomor: ${q.queueNo}`);
      loadData();
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'Gagal konfirmasi');
    }
  };

  const handleMarkArrived = async (q: QueueItem) => {
    try {
      await api.arriveVisit(q.id);
      success(`Pasien ${q.patientName} (${q.queueNo}) ditandai Hadir di Ruang Tunggu.`);
      loadData();
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'Gagal menandai kehadiran');
    }
  };

  const filteredAppointments = appointments.filter((app) => {
    if (filterSession !== 'all' && app.requestedSession !== filterSession) return false;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchName = app.patientName.toLowerCase().includes(term);
      const matchPhone = app.phone?.includes(term);
      if (!matchName && !matchPhone) return false;
    }
    return true;
  });

  const filteredQueue = todayQueue.filter((q) => {
    if (filterSession !== 'all' && q.session !== filterSession) return false;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const matchName = q.patientName.toLowerCase().includes(term);
      const matchNo = q.queueNo.toLowerCase().includes(term);
      if (!matchName && !matchNo) return false;
    }
    return true;
  });

  const waitingQueueCount = useMemo(
    () => todayQueue.filter((q) => q.status === 'scheduled' || q.status === 'arrived').length,
    [todayQueue]
  );

  const walkinActiveCount = useMemo(
    () =>
      todayQueue.filter(
        (q) => q.source === 'walkin' && (q.status === 'scheduled' || q.status === 'arrived')
      ).length,
    [todayQueue]
  );

  const reminderCandidates = useMemo(() => {
    if (!clinicConfig) return [];
    return buildReminderCandidates(clinicConfig, appointments, todayQueue, patients, waLogs);
  }, [clinicConfig, appointments, todayQueue, patients, waLogs]);

  const dueReminderCount = useMemo(
    () => reminderCandidates.filter((c) => c.status === 'due').length,
    [reminderCandidates]
  );

  const filteredReminders = useMemo(() => {
    return reminderCandidates.filter((c) => {
      if (filterSession !== 'all' && c.session !== filterSession) return false;
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        const matchName = c.patientName.toLowerCase().includes(term);
        const matchPhone = c.phone.includes(term) || c.normalizedPhone.includes(term);
        const matchQueue = c.queueNo?.toLowerCase().includes(term);
        if (!matchName && !matchPhone && !matchQueue) return false;
      }
      return true;
    });
  }, [reminderCandidates, filterSession, searchTerm]);

  const handleRunReminderScan = async () => {
    setScanningWa(true);
    try {
      const res = await api.triggerWhatsAppReminderScan();
      if (res.sentCount > 0) {
        success(`${res.sentCount} pengingat WhatsApp H-1 jam berhasil dikirim otomatis!`);
      } else if (res.failedCount > 0) {
        error(`${res.failedCount} pengiriman gagal. Periksa konfigurasi Webhook/Gateway di Pengaturan.`);
      } else {
        info(`Pemindaian selesai (${res.checked} jadwal diperiksa). Tidak ada pasien baru yang masuk jendela H-1 jam.`);
      }
      loadData();
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'Gagal menjalankan pemindaian pengingat WhatsApp');
    } finally {
      setScanningWa(false);
    }
  };

  const handleSendSingleReminder = async (cand: ReminderCandidate, viaDirectLink = false) => {
    if (!cand.normalizedPhone) {
      error(`Nomor WhatsApp pasien ${cand.patientName} belum terdaftar.`);
      return;
    }
    setSendingTargetId(cand.targetId);
    try {
      await api.sendWhatsAppReminderNow({
        targetId: cand.targetId,
        targetType: cand.targetType,
        patientName: cand.patientName,
        phone: cand.normalizedPhone,
        scheduledTime: cand.arrivalTimeHHMM,
        date: cand.date,
        message: cand.renderedMessage,
        viaDirectLink,
      });
      success(
        viaDirectLink
          ? `Pengingat untuk ${cand.patientName} ditandai terkirim via WhatsApp Web.`
          : `Pengingat WhatsApp berhasil dikirim ke ${cand.patientName} (+${cand.normalizedPhone}).`
      );
      loadData();
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'Gagal mengirim pengingat WhatsApp');
    } finally {
      setSendingTargetId(null);
    }
  };

  const formatCountdown = (mins: number) => {
    if (mins <= 0) return 'Waktu kedatangan lewat / berlangsung';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0) return `± ${h} jam ${m} mnt lagi`;
    return `± ${m} menit lagi`;
  };

  const goToWaSettings = () => {
    window.history.pushState({}, '', '/pengaturan/notifikasi');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header & Add Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Building2 className="w-6 h-6 text-teal-600" />
            <span>Kelola Pendaftaran & Antrean Pasien</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Daftar janji temu via WhatsApp, telepon langsung, pengingat H-1 jam otomatis, dan verifikasi kedatangan pasien di klinik
          </p>
        </div>

        <button
          onClick={() => setManualModalOpen(true)}
          className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white font-semibold rounded-xl text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Pendaftaran Manual</span>
        </button>
      </div>

      {/* Sub-tab Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('pending')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'pending'
              ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <span>Pendaftaran Masuk ({appointments.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('queue')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'queue'
              ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <ListOrdered className="w-3.5 h-3.5 text-teal-600" />
          <span>Antrean & Kehadiran Hari Ini ({todayQueue.length})</span>
          {waitingQueueCount > 0 && (
            <span className="ml-0.5 px-1.5 py-0.5 text-[10px] rounded-full bg-teal-600 text-white font-bold">
              {waitingQueueCount} Menunggu
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('reminders')}
          className={`px-4 py-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'reminders'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
          <span>Pengingat WA H-1 Jam ({reminderCandidates.length})</span>
          {dueReminderCount > 0 && (
            <span className="ml-0.5 px-1.5 py-0.5 text-[10px] rounded-full bg-rose-600 text-white font-bold">
              {dueReminderCount} Jatuh Tempo
            </span>
          )}
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder={
              activeTab === 'pending'
                ? 'Cari nama pasien atau nomor HP...'
                : 'Cari nomor antrean atau nama pasien...'
            }
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full text-xs pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-1 focus:ring-teal-500"
          />
        </div>

        {/* Session Filter */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-slate-500 whitespace-nowrap">Filter Sesi:</span>
          <select
            aria-label="Filter berdasarkan sesi"
            value={filterSession}
            onChange={(e) => setFilterSession(e.target.value)}
            className="text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800"
          >
            <option value="all">Semua Sesi</option>
            <option value="A">Sesi A (Pagi)</option>
            <option value="B">Sesi B (Siang-Sore)</option>
            <option value="C">Sesi C (Malam)</option>
          </select>
        </div>
      </div>

      {/* TAB 1: Pendaftaran Masuk Menunggu Konfirmasi */}
      {activeTab === 'pending' && (
        <div className="space-y-4">
          {todayQueue.length > 0 && (
            <div className="bg-teal-50/80 border border-teal-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-teal-900 space-y-0.5">
                <p className="font-bold">
                  {walkinActiveCount > 0
                    ? `Ada ${walkinActiveCount} pasien mendaftar langsung via Kios (/daftar) hari ini.`
                    : `Ada ${todayQueue.length} pasien sudah terdaftar di Antrean Hari Ini.`}
                </p>
                <p className="text-teal-800/80">
                  Pasien dari <strong>daftar.dentalmysdc.web.id</strong> langsung memperoleh nomor antrean dan otomatis masuk ke tab{' '}
                  <strong>Antrean & Kehadiran Hari Ini</strong> serta <strong>Meja Kerja</strong> sesuai sesinya.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('queue')}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl text-xs whitespace-nowrap cursor-pointer shadow-2xs shrink-0"
              >
                Lihat Antrean Hari Ini ({waitingQueueCount} Menunggu)
              </button>
            </div>
          )}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase tracking-wider font-semibold">
                  <th className="py-3 px-4">Nama Pasien</th>
                  <th className="py-3 px-4">Umur & Kontak</th>
                  <th className="py-3 px-4">Layanan</th>
                  <th className="py-3 px-4">Tanggal & Sesi</th>
                  <th className="py-3 px-4">Sumber</th>
                  <th className="py-3 px-4">Status Pasien</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filteredAppointments.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {app.patientName}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      <div>{app.age} tahun</div>
                      <div className="text-[11px] text-slate-400 font-mono">{app.phone || '-'}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-teal-700">
                        {app.service.name}
                      </span>
                      <span className="text-[11px] text-slate-400 block">
                        {app.service.durationMin} menit
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-800">{app.date}</div>
                      <span className="text-[11px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                        Sesi {app.requestedSession}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                        {app.source === 'wa' ? 'WhatsApp' : app.source === 'walkin' ? 'Walk-in' : 'Manual Telepon'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {app.isReturning ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Kunjungan ke-{app.visitCount}</span>
                        </span>
                      ) : (
                        <span className="text-slate-500 text-[11px]">Pasien baru</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleConfirm(app.id)}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold rounded-lg text-xs transition-colors cursor-pointer shadow-2xs"
                      >
                        Konfirmasi Antrean
                      </button>
                    </td>
                  </tr>
                ))}

                {filteredAppointments.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                      Tidak ada pendaftaran masuk yang menunggu konfirmasi.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      )}

      {/* TAB 2: Antrean Sesi Hari Ini & Tandai Hadir */}
      {activeTab === 'queue' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase tracking-wider font-semibold">
                  <th className="py-3 px-4">Nomor Antrean</th>
                  <th className="py-3 px-4">Nama Pasien</th>
                  <th className="py-3 px-4">Layanan</th>
                  <th className="py-3 px-4">Sesi & Estimasi Jam</th>
                  <th className="py-3 px-4">Status Antrean</th>
                  <th className="py-3 px-4 text-right">Aksi Kehadiran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {filteredQueue.map((q) => {
                  const meta = getStatusMeta(q.status, q.urgent);
                  return (
                    <tr key={q.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <span className="text-lg font-black font-mono text-slate-900">
                          {q.queueNo}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{q.patientName}</div>
                        <div className="text-[11px] text-slate-500">{q.age} tahun · Kunjungan ke-{q.visitCount}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-teal-700">{q.service.name}</span>
                        <span className="text-[11px] text-slate-400 block">{q.service.durationMin} menit</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-800">Sesi {q.session}</div>
                        <span className="text-[11px] text-slate-500">
                          Est: <strong>{formatWIBTime(q.estCallAt)}</strong>
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] border ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setTicketToPrint(q)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                            title="Cetak struk tiket antrean fisik"
                          >
                            <Printer className="w-3.5 h-3.5 text-teal-600" />
                          </button>
                          {q.status === 'scheduled' ? (
                            <button
                              onClick={() => handleMarkArrived(q)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold rounded-lg text-xs flex items-center gap-1 transition-colors cursor-pointer shadow-2xs"
                              title="Tandai pasien telah hadir di ruang tunggu"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Tandai Hadir</span>
                            </button>
                          ) : (
                            <span className="text-slate-400 text-[11px] italic">
                              {q.status === 'arrived' ? 'Sudah hadir' : 'Diproses'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredQueue.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 text-xs">
                      Tidak ada antrean aktif pada sesi yang dipilih.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Pengingat WhatsApp Otomatis H-1 Jam Kedatangan */}
      {activeTab === 'reminders' && (
        <div className="space-y-5">
          {/* Automation Status & Action Bar */}
          {(() => {
            const waCfg = clinicConfig?.whatsappReminder || getDefaultWhatsAppConfig();
            const isAutoOn = !!waCfg.enabled && !clinicConfig?.offlineOnlyMode;
            return (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1.5 ${
                        isAutoOn
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isAutoOn ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                        }`}
                      />
                      {isAutoOn
                        ? `Scheduler Aktif (${waCfg.leadTimeMinutes || 60} Menit Sebelum Kedatangan)`
                        : clinicConfig?.offlineOnlyMode
                        ? 'Mode Lokal Tanpa WA Aktif (Hanya Kirim Manual WA Web)'
                        : 'Scheduler Otomatis Nonaktif'}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                      Gateway: {waCfg.provider}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5 pt-0.5">
                    <BellRing className="w-4 h-4 text-emerald-600" />
                    <span>Pemantauan Pengingat Janji Temu & Antrean (H-1 Jam)</span>
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Daftar pasien terjadwal beserta hitung mundur menuju waktu kedatangan. Saat sisa waktu ≤ {waCfg.leadTimeMinutes || 60} menit, sistem otomatis mengirim pengingat via WhatsApp Gateway atau dapat dipicu manual.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={goToWaSettings}
                    className="px-3.5 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <SettingsIcon className="w-3.5 h-3.5 text-slate-500" />
                    <span>Konfigurasi Gateway</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRunReminderScan}
                    disabled={scanningWa}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-2xs cursor-pointer transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${scanningWa ? 'animate-spin' : ''}`} />
                    <span>{scanningWa ? 'Memindai...' : 'Pindai & Kirim Otomatis Sekarang'}</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Candidates Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Daftar Pasien Terjadwal & Jendela Pengingat H-1 Jam
              </span>
              <span className="text-[11px] text-slate-500">
                Menampilkan {filteredReminders.length} jadwal aktif
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-slate-600 uppercase tracking-wider font-semibold">
                    <th className="py-3 px-4">Pasien & WhatsApp</th>
                    <th className="py-3 px-4">Layanan & Antrean</th>
                    <th className="py-3 px-4">Jadwal Kedatangan</th>
                    <th className="py-3 px-4">Hitung Mundur</th>
                    <th className="py-3 px-4">Status Pengingat</th>
                    <th className="py-3 px-4 text-right">Kirim Pengingat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {filteredReminders.map((cand) => {
                    const waUrl = cand.normalizedPhone
                      ? `https://api.whatsapp.com/send?phone=${cand.normalizedPhone}&text=${encodeURIComponent(cand.renderedMessage)}`
                      : '#';

                    return (
                      <tr key={`${cand.targetType}-${cand.targetId}`} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{cand.patientName}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {cand.normalizedPhone ? `+${cand.normalizedPhone}` : 'Nomor WA kosong'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-teal-700">{cand.serviceName}</div>
                          <div className="text-[11px] text-slate-400">
                            {cand.targetType === 'queue'
                              ? `Antrean ${cand.queueNo}`
                              : 'Janji Temu Masuk'}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900 font-mono">
                            {cand.arrivalTimeHHMM} WIB
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {cand.date} · {cand.sessionLabel}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`text-[11px] font-bold ${
                              cand.status === 'due'
                                ? 'text-rose-700'
                                : cand.minutesRemaining > 60
                                ? 'text-slate-700'
                                : 'text-slate-400'
                            }`}
                          >
                            {formatCountdown(cand.minutesRemaining)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          {cand.status === 'sent' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Terkirim</span>
                            </span>
                          )}
                          {cand.status === 'due' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                              <BellRing className="w-3 h-3 text-rose-600" />
                              <span>Jatuh Tempo H-1 Jam</span>
                            </span>
                          )}
                          {cand.status === 'upcoming' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                              <Clock className="w-3 h-3 text-sky-600" />
                              <span>Menunggu H-1 Jam</span>
                            </span>
                          )}
                          {cand.status === 'passed' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              <span>Sudah Lewat</span>
                            </span>
                          )}
                          {cand.status === 'no_phone' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              <AlertCircle className="w-3 h-3 text-amber-600" />
                              <span>No. HP Kosong</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={!cand.normalizedPhone || sendingTargetId === cand.targetId}
                              onClick={() => handleSendSingleReminder(cand, false)}
                              className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white font-bold rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                              title="Kirim langsung melalui Gateway WhatsApp"
                            >
                              <Send className="w-3 h-3" />
                              <span>{sendingTargetId === cand.targetId ? 'Mengirim...' : 'Kirim Gateway'}</span>
                            </button>
                            {cand.normalizedPhone && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={() => handleSendSingleReminder(cand, true)}
                                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold rounded-lg text-[11px] inline-flex items-center gap-1 transition-colors"
                                title="Buka pesan siap kirim di WhatsApp Web / Aplikasi"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>WA Web</span>
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredReminders.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400 text-xs">
                        Belum ada jadwal janji temu atau antrean terjadwal yang dipantau.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Log Pengiriman WhatsApp */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <MessageCircle className="w-4 h-4 text-emerald-600" />
                <span>Riwayat Log Pengiriman Notifikasi WhatsApp</span>
              </span>
              <span className="text-[11px] text-slate-500">
                Total {waLogs.length} rekaman pengiriman
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-slate-600 uppercase tracking-wider font-semibold">
                    <th className="py-2.5 px-4">Waktu Kirim</th>
                    <th className="py-2.5 px-4">Pasien</th>
                    <th className="py-2.5 px-4">Tujuan WA</th>
                    <th className="py-2.5 px-4">Jadwal Kedatangan</th>
                    <th className="py-2.5 px-4">Provider</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  {waLogs.slice(0, 20).map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                        {new Date(log.sentAt).toLocaleString('id-ID', {
                          timeZone: 'Asia/Jakarta',
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        WIB
                      </td>
                      <td className="py-2.5 px-4 font-bold text-slate-900">{log.patientName}</td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                        {log.phone !== '-' ? `+${log.phone}` : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-[11px] text-slate-600">
                        {log.date} · {log.scheduledTime} WIB
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[10px] uppercase text-slate-500">
                        {log.provider}
                      </td>
                      <td className="py-2.5 px-4">
                        {log.status === 'sent' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Terkirim
                          </span>
                        ) : log.status === 'failed' ? (
                          <div className="space-y-0.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 inline-block">
                              Gagal
                            </span>
                            {log.errorMessage && (
                              <p className="text-[10px] text-rose-600 max-w-xs truncate" title={log.errorMessage}>
                                {log.errorMessage}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            Dilewati
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {waLogs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                        Belum ada riwayat pengiriman notifikasi pengingat WhatsApp.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Manual Registration Modal */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-teal-600" />
                <span>Tambah Pendaftaran Manual</span>
              </h3>
              <button
                onClick={() => setManualModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateManual} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nama Lengkap Pasien *
                </label>
                <input
                  type="text"
                  required
                  value={manualForm.patientName}
                  onChange={(e) => setManualForm({ ...manualForm, patientName: e.target.value })}
                  placeholder="Nama pasien..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Umur *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={120}
                    value={manualForm.age}
                    onChange={(e) => setManualForm({ ...manualForm, age: e.target.value })}
                    placeholder="30"
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-1 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Nomor Telepon / WA
                  </label>
                  <input
                    type="tel"
                    value={manualForm.phone}
                    onChange={(e) => setManualForm({ ...manualForm, phone: e.target.value })}
                    placeholder="0812-xxxx-xxxx"
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Layanan Dental *
                </label>
                <select
                  aria-label="Pilih layanan dental"
                  value={manualForm.serviceId}
                  onChange={(e) => setManualForm({ ...manualForm, serviceId: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                >
                  {services.map((svc) => (
                    <option key={svc.id} value={svc.id}>
                      {svc.name} ({svc.durationMin} menit)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Tanggal Kunjungan
                  </label>
                  <input
                    type="date"
                    value={manualForm.date}
                    onChange={(e) => setManualForm({ ...manualForm, date: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Sesi Praktek
                  </label>
                  <select
                    aria-label="Pilih sesi praktek"
                    value={manualForm.session}
                    onChange={(e) => setManualForm({ ...manualForm, session: e.target.value as SessionCode })}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                  >
                    <option value="A">Sesi A (Pagi)</option>
                    <option value="B">Sesi B (Siang-Sore)</option>
                    <option value="C">Sesi C (Malam)</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setManualModalOpen(false)}
                  className="px-4 py-2 font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl shadow-2xs transition-colors cursor-pointer"
                >
                  Simpan Pendaftaran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Thermal Queue Ticket Modal */}
      {ticketToPrint && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-sm w-full p-6 shadow-2xl space-y-4 printable-document">
            <div className="flex items-center justify-between border-b pb-3 no-print">
              <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                <Printer className="w-4 h-4 text-teal-600" />
                <span>Cetak Struk Tiket Antrean</span>
              </span>
              <button
                type="button"
                onClick={() => setTicketToPrint(null)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                ✕
              </button>
            </div>

            {/* Thermal Slip Content */}
            {(() => {
              const sessInfo = clinicConfig
                ? getSessionDetail(clinicConfig, ticketToPrint.session)
                : { session: ticketToPrint.session, name: `Sesi ${ticketToPrint.session}`, startsAt: '13:00', endsAt: '17:00' };
              const bufferMin = clinicConfig?.bufferEndSessionMin ?? 15;
              const minM = parseTimeToMinutes(sessInfo.startsAt);
              const maxM = Math.max(minM, parseTimeToMinutes(sessInfo.endsAt) - bufferMin);
              const rawTime = ticketToPrint.estCallAt ? ticketToPrint.estCallAt.replace(/\s*WIB/i, '').trim() : sessInfo.startsAt;
              const estM = parseTimeToMinutes(rawTime);
              const boundedEst = `${minutesToHHMM(Math.min(Math.max(estM, minM), maxM))} WIB`;

              return (
                <>
                  <div className="text-center space-y-3 font-mono text-slate-900 border border-dashed border-slate-300 p-4 rounded-2xl bg-slate-50/50">
                    <div className="space-y-0.5">
                      <h3 className="font-extrabold text-sm uppercase tracking-tight font-sans">
                        {clinicConfig?.profile?.name || 'Praktek Dokter Gigi MYDSC'}
                      </h3>
                      <p className="text-[10px] text-slate-500 font-sans">
                        {clinicConfig?.profile?.address || 'Klinik Kesehatan Gigi'} · Telp: {clinicConfig?.profile?.whatsapp || clinicConfig?.profile?.phone || '-'}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {new Date().toLocaleDateString('id-ID')} · {new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                      </p>
                    </div>

                    <div className="border-t border-b border-dashed border-slate-300 py-3 space-y-1">
                      <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block font-sans">
                        Nomor Antrean Anda
                      </span>
                      <span className="text-4xl font-black tracking-tight text-teal-700 block font-mono">
                        {ticketToPrint.queueNo}
                      </span>
                      <span className="text-[11px] font-bold text-slate-800 block font-sans">
                        {ticketToPrint.patientName}
                      </span>
                    </div>

                    <div className="text-[11px] space-y-1 text-left text-slate-700 font-sans">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Layanan:</span>
                        <span className="font-bold text-right">{ticketToPrint.service.name}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Jam Sesi:</span>
                        <span className="font-bold text-right">
                          Sesi {ticketToPrint.session} ({sessInfo.startsAt}–{sessInfo.endsAt} WIB)
                        </span>
                      </div>
                      {includeEstimateOnTicket && (
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">Est. Dipanggil:</span>
                          <span className="font-bold text-teal-700">± {boundedEst}</span>
                        </div>
                      )}
                    </div>

                    <p className="text-[10px] text-slate-500 pt-2 border-t border-dashed border-slate-200 font-sans leading-tight">
                      {clinicConfig?.profile?.footerNotes || 'Harap perhatikan nomor antrean di layar TV ruang tunggu klinik. Terima kasih.'}
                    </p>
                  </div>

                  {/* Toggle Sertakan Estimasi Jam (khusus kontrol staf/dokter) */}
                  <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer select-none pt-1 no-print">
                    <input
                      type="checkbox"
                      checked={includeEstimateOnTicket}
                      onChange={(e) => setIncludeEstimateOnTicket(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span>Tampilkan estimasi jam dipanggil (± {boundedEst}) di struk cetak</span>
                  </label>
                </>
              );
            })()}

            {/* Print Buttons */}
            <div className="flex gap-2 pt-2 no-print">
              <button
                type="button"
                onClick={() => setTicketToPrint(null)}
                className="flex-1 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Struk</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
