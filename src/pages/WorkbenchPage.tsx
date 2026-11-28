import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { api, POLL_INTERVAL_MS } from '../api/client';
import { 
  Appointment, 
  BillingInvoice,
  PatientDetail, 
  QueueItem, 
  SessionCode, 
  Unit, 
  VisitNote 
} from '../api/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getStatusMeta, formatWIBTime } from '../utils/status';
import { detectActiveSession } from '../utils/schedule';
import { soundService } from '../utils/sound';
import { 
  PhoneCall, 
  Play, 
  CheckCircle, 
  SkipForward, 
  RefreshCw, 
  Flame, 
  Clock, 
  UserCheck, 
  Calendar, 
  Check, 
  X, 
  FileEdit, 
  Users, 
  Inbox, 
  Stethoscope,
  Building2,
  AlertTriangle,
  ArrowRight,
  MessageSquare,
  Volume2,
  Share2,
  Copy,
  ShieldAlert,
  ShieldCheck,
  Printer,
  Pill,
  UserPlus,
  TrendingUp,
  Wallet,
  CalendarCheck,
  BarChart3,
  ChevronDown,
  ChevronUp,
  Activity,
  CircleDollarSign,
  CalendarRange
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell
} from 'recharts';
import { Odontogram, ToothConditionData } from '../components/Odontogram';
import { PrescriptionModal } from '../components/PrescriptionModal';
import { WhatsAppRecallModal } from '../components/WhatsAppRecallModal';
import { VisitStatisticsDashboard } from '../components/VisitStatisticsDashboard';

// Helper mata uang Rupiah
const formatIDR = (val: number): string => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(val);
};

export const WorkbenchPage: React.FC = () => {
  const { user, isAdmin, isDoctor, isSuperAdmin, canAccessClinical, canControlQueue } = useAuth();
  const { success, error, info } = useToast();

  // State
  const [activeSession, setActiveSession] = useState<SessionCode>('B');
  const sessionManuallyPickedRef = useRef<boolean>(false);
  const [mobileTab, setMobileTab] = useState<'queue' | 'incoming' | 'patient'>('queue');
  const [units, setUnits] = useState<Unit[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [allDailyQueue, setAllDailyQueue] = useState<QueueItem[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [allAppointments, setAllAppointments] = useState<Appointment[]>([]);
  const [allPatients, setAllPatients] = useState<PatientDetail[]>([]);
  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [dashboardTab, setDashboardTab] = useState<'today' | 'trends'>('today');
  const [showCharts, setShowCharts] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [activePatientDetail, setActivePatientDetail] = useState<PatientDetail | null>(null);

  // Offer modal state
  const [offerModal, setOfferModal] = useState<{
    open: boolean;
    appointmentId: string;
    patientName: string;
    newDate: string;
    newSession: SessionCode;
  } | null>(null);

  // Reject modal state
  const [rejectModal, setRejectModal] = useState<{
    open: boolean;
    appointmentId: string;
    patientName: string;
    reason: string;
  } | null>(null);

  // Note form for current active patient
  const [noteForm, setNoteForm] = useState<{
    chiefComplaint: string;
    treatment: string;
    notes: string;
    followUp: string;
    teeth: string[];
    doctorName: string;
  }>({
    chiefComplaint: '',
    treatment: '',
    notes: '',
    followUp: '',
    teeth: [],
    doctorName: isDoctor && user?.name ? user.name : 'drg. Miftah Nuralamsyah',
  });

  // Odontogram / Tooth picker
  const [showToothPicker, setShowToothPicker] = useState<boolean>(false);
  const [toothConditions, setToothConditions] = useState<Record<string, ToothConditionData>>({});

  // E-Prescription & WhatsApp Recall modal states
  const [prescriptionModalOpen, setPrescriptionModalOpen] = useState<boolean>(false);
  const [whatsappModalOpen, setWhatsappModalOpen] = useState<boolean>(false);
  const [offlineOnlyMode, setOfflineOnlyMode] = useState<boolean>(false);

  const handleSelectTooth = (toothNo: string) => {
    setNoteForm((prev) => {
      const current = prev.treatment;
      const tag = `[Gigi ${toothNo}]`;
      const updated = current ? (current.includes(tag) ? current : `${current} ${tag}`) : tag;
      const teethList = prev.teeth.includes(toothNo)
        ? prev.teeth
        : [...prev.teeth, toothNo];
      return { ...prev, treatment: updated, teeth: teethList };
    });
    success(`Nomor gigi ${toothNo} ditambahkan ke tindakan.`);
  };

  const handleOdontogramTeethChange = (teeth: string[]) => {
    setNoteForm((prev) => {
      const newTeeth = teeth.filter((t) => !prev.teeth.includes(t));
      let updatedTreatment = prev.treatment;
      if (newTeeth.length > 0) {
        const tag = `[Gigi ${newTeeth.join(', ')}]`;
        updatedTreatment = updatedTreatment ? `${updatedTreatment} ${tag}` : tag;
      }
      return {
        ...prev,
        teeth,
        treatment: updatedTreatment,
      };
    });
  };

  // WA Simulation modal state
  const [waSimModalOpen, setWaSimModalOpen] = useState<boolean>(false);
  const [waSimForm, setWaSimForm] = useState({
    patientName: '',
    age: '28',
    phone: '0812-3456-7890',
    serviceId: '',
    session: 'B' as SessionCode,
  });

  const handleSimulateWaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!waSimForm.patientName.trim()) {
      error('Nama pasien wajib diisi.');
      return;
    }
    const ageNum = parseInt(waSimForm.age, 10) || 25;
    try {
      const newApp = await api.createAppointment({
        patientName: waSimForm.patientName.trim(),
        age: ageNum,
        phone: waSimForm.phone.trim(),
        serviceId: waSimForm.serviceId || 'srv-1',
        date: new Date().toISOString().slice(0, 10),
        session: waSimForm.session,
      });
      newApp.source = offlineOnlyMode ? 'walkin' : 'wa';
      success(
        offlineOnlyMode
          ? `Pendaftaran walk-in atas nama ${newApp.patientName} berhasil dicatat di Kolom Pendaftaran Masuk!`
          : `Pesan WA dari ${newApp.patientName} berhasil diterima di Kolom Pendaftaran Masuk!`
      );
      setWaSimModalOpen(false);
      setWaSimForm({
        patientName: '',
        age: '28',
        phone: '0812-3456-7890',
        serviceId: '',
        session: 'B',
      });
      fetchData();
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'Gagal mencatat pendaftaran');
    }
  };

  const handleOpenWA = (app: Appointment) => {
    const text = `Halo Kak ${app.patientName}, pendaftaran Anda di Praktek Mandiri Dokter Gigi MYDSC untuk Sesi ${app.requestedSession} tanggal ${app.date} telah kami verifikasi. Silakan datang ke klinik tepat waktu. Terima kasih!`;
    navigator.clipboard?.writeText(text);
    if (app.phone) {
      const cleanPhone = app.phone.replace(/\D/g, '');
      const intlPhone = cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone;
      window.open(`https://api.whatsapp.com/send?phone=${intlPhone}&text=${encodeURIComponent(text)}`, '_blank');
      success(`Membuka WhatsApp ke ${app.patientName} & draf disalin.`);
    } else {
      success('Template balasan WhatsApp disalin ke clipboard!');
    }
  };

  const handleTestSpeaker = () => {
    soundService.enableSound();
    soundService.playChime();
    success('Tes nada bel speaker berhasil dibunyikan.');
  };

  const myUnitId: 1 | 2 = user?.unitId ? user.unitId : 1;
  const myUnit = units.find((u) => u.id === myUnitId);
  const otherUnit = units.find((u) => u.id === (myUnitId === 1 ? 2 : 1));

  // Fetch all workbench data
  const fetchData = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const [uList, qList, allQList, aList, allAList, invList, patList, cfg] = await Promise.all([
        api.getUnits(),
        api.getQueue({ session: activeSession }),
        api.getQueue(),
        api.getAppointments({ status: 'pending' }),
        api.getAppointments(),
        api.getInvoices({ status: 'all' }),
        api.getAllPatientDetails().catch(() => []),
        api.getConfig(),
      ]);
      setUnits(uList);
      setQueue(qList);
      setAllDailyQueue(allQList);
      setAppointments(aList);
      setAllAppointments(allAList);
      setInvoices(invList);
      setAllPatients(patList);
      setOfflineOnlyMode(!!cfg.offlineOnlyMode);
      if (!sessionManuallyPickedRef.current) {
        const detected = detectActiveSession(cfg);
        setActiveSession(detected.session);
        sessionManuallyPickedRef.current = true;
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal memuat data antrean';
      console.error(message);
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [activeSession]);

  useEffect(() => {
    fetchData(true);
    const interval = setInterval(() => {
      fetchData(false);
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [fetchData]);

  // When myUnit's current patient changes, load their medical record detail into context column
  useEffect(() => {
    if (myUnit?.current?.patientId) {
      api.getPatientDetail(myUnit.current.patientId)
        .then((detail) => {
          setActivePatientDetail(detail);

          // Reconstruct past tooth conditions from patient's visit history
          const pastConditions: Record<string, ToothConditionData> = {};
          if (detail.visits) {
            detail.visits.forEach((v) => {
              if (v.note && v.note.teeth) {
                v.note.teeth.forEach((t) => {
                  const text = (v.note?.treatment || '').toLowerCase();
                  let status: ToothConditionData['status'] = 'filling';
                  if (text.includes('karies') || text.includes('lubang') || text.includes('cavitas')) status = 'caries';
                  else if (text.includes('cabut') || text.includes('ekstraksi') || text.includes('hilang')) status = 'missing';
                  else if (text.includes('mahkota') || text.includes('crown')) status = 'crown';
                  else if (text.includes('psa') || text.includes('saluran akar') || text.includes('endodontik')) status = 'root_canal';
                  else if (text.includes('impaksi')) status = 'impaction';
                  else if (text.includes('jembatan') || text.includes('bridge')) status = 'bridge';
                  
                  pastConditions[t] = {
                    status,
                    notes: v.note?.treatment || `Riwayat perawatan pada ${v.date}`,
                  };
                });
              }
            });
          }
          setToothConditions(pastConditions);

          setNoteForm({
            chiefComplaint: '',
            treatment: myUnit.current?.service.name || '',
            notes: '',
            followUp: '',
            teeth: [],
            doctorName: isDoctor && user?.name ? user.name : (myUnit.doctorName || 'drg. Miftah Nuralamsyah'),
          });
        })
        .catch(() => {
          setActivePatientDetail(null);
          setToothConditions({});
        });
    } else {
      setActivePatientDetail(null);
      setToothConditions({});
    }
  }, [myUnit?.current?.patientId, myUnit?.current?.service.name]);

  // Unit Status Change
  const handleUnitStatusChange = async (status: 'free' | 'break' | 'closed') => {
    try {
      await api.updateUnitStatus(myUnitId, status);
      success(`Status ${myUnit?.name} diubah menjadi: ${status === 'free' ? 'Siap' : status === 'break' ? 'Istirahat' : 'Tutup'}`);
      fetchData();
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal mengubah status unit');
    }
  };

  // Tandai Pasien Hadir di Ruang Tunggu (Staff, Dokter, Admin)
  const handleMarkArrived = async (item: QueueItem) => {
    try {
      await api.arriveVisit(item.id);
      success(`Pasien ${item.patientName} (${item.queueNo}) ditandai Hadir di Ruang Tunggu.`);
      fetchData();
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal menandai kehadiran');
    }
  };

  // Panggil Berikutnya
  const handleCallNext = async () => {
    if (!canControlQueue) {
      info('Pemanggilan antrean hanya dapat dilakukan oleh dokter yang bertugas di dental unit.');
      return;
    }
    try {
      const res = await api.callNext(myUnitId);
      if ('empty' in res && res.empty) {
        info('Tidak ada pasien menunggu di sesi ini.');
      } else {
        const item = res as QueueItem;
        success(`Memanggil nomor antrean ${item.queueNo} (${item.patientName})`);
      }
      fetchData();
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal memanggil pasien');
    }
  };

  // Ulangi Panggilan
  const handleRecall = async () => {
    if (!canControlQueue) {
      info('Panggilan ulang hanya dapat dilakukan oleh dokter unit.');
      return;
    }
    if (!myUnit?.current) return;
    try {
      await api.recallVisit(myUnit.current.id);
      success(`Panggilan ulang nomor ${myUnit.current.queueNo}`);
      fetchData();
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal mengulang panggilan');
    }
  };

  // Lewati Pasien
  const handleSkip = async () => {
    if (!canControlQueue) {
      info('Hanya dokter unit yang dapat melewati antrean.');
      return;
    }
    if (!myUnit?.current) return;
    if (window.confirm(`Lewati antrean ${myUnit.current.queueNo} (${myUnit.current.patientName})?`)) {
      try {
        await api.skipVisit(myUnit.current.id);
        info(`Antrean ${myUnit.current.queueNo} dilewati.`);
        fetchData();
      } catch (e: unknown) {
        error(e instanceof Error ? e.message : 'Gagal melewati antrean');
      }
    }
  };

  // Mulai Perawatan
  const handleStart = async () => {
    if (!canControlQueue) {
      info('Mulai perawatan kursi gigi hanya dapat dilakukan oleh dokter.');
      return;
    }
    if (!myUnit?.current) return;
    try {
      await api.startVisit(myUnit.current.id);
      success(`Mulai perawatan pasien ${myUnit.current.patientName}`);
      fetchData();
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal memulai perawatan');
    }
  };

  // Selesai Saja
  const handleFinish = async () => {
    if (!canControlQueue) {
      info('Penyelesaian perawatan klinis hanya dapat dilakukan oleh dokter.');
      return;
    }
    if (!myUnit?.current) return;
    try {
      await api.finishVisit(myUnit.current.id, noteForm);
      success(`Kunjungan ${myUnit.current.patientName} selesai & rekam medis tersimpan.`);
      fetchData();
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal menyelesaikan kunjungan');
    }
  };

  // Selesai & Panggil Berikutnya (Primary Action)
  const handleFinishAndNext = async () => {
    if (!canControlQueue) {
      info('Pemanggilan antrean hanya dapat dilakukan oleh dokter unit.');
      return;
    }
    try {
      const res = await api.finishAndNext(myUnitId, noteForm);
      if ('empty' in res && res.empty) {
        success('Kunjungan selesai. Tidak ada pasien menunggu berikutnya.');
      } else {
        const item = res as QueueItem;
        success(`Kunjungan selesai. Langsung memanggil nomor ${item.queueNo} (${item.patientName})`);
      }
      fetchData();
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal menyelesaikan kunjungan');
    }
  };

  // Toggle Urgent
  const handleToggleUrgent = async (item: QueueItem) => {
    try {
      await api.setUrgent(item.id, !item.urgent);
      info(`Status darurat ${item.patientName} ${!item.urgent ? 'diaktifkan' : 'dinonaktifkan'}.`);
      fetchData();
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal mengubah status');
    }
  };

  // Batalkan Antrean
  const handleCancelVisit = async (item: QueueItem) => {
    if (window.confirm(`Batalkan antrean ${item.queueNo} (${item.patientName})?`)) {
      try {
        await api.cancelVisit(item.id, 'Dibatalkan oleh admin/dokter');
        info(`Antrean ${item.queueNo} dibatalkan.`);
        fetchData();
      } catch (e: unknown) {
        error(e instanceof Error ? e.message : 'Gagal membatalkan antrean');
      }
    }
  };

  // Konfirmasi Appointment
  const handleConfirmAppointment = async (appId: string) => {
    try {
      const q = await api.confirmAppointment(appId);
      success(`Pendaftaran dikonfirmasi! Mendapat nomor antrean ${q.queueNo}.`);
      fetchData();
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal konfirmasi');
    }
  };

  // Simpan Catatan Rekam Medis
  const handleSaveNote = async () => {
    if (!myUnit?.current) return;
    try {
      await api.addVisitNote(myUnit.current.id, noteForm);
      success('Catatan rekam medis berhasil disimpan.');
      if (myUnit.current.patientId) {
        const detail = await api.getPatientDetail(myUnit.current.patientId);
        setActivePatientDetail(detail);
      }
    } catch (e: unknown) {
      error(e instanceof Error ? e.message : 'Gagal menyimpan catatan');
    }
  };

  // Determine unit theme color based on ID
  const isUnit1 = myUnitId === 1;

  // Computed Dashboard Metrics
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  // 1. Total Appointments & session distribution
  const totalAppointmentsCount = allAppointments.length;
  const pendingAppointmentsCount = appointments.length;
  const waAppointmentsCount = allAppointments.filter((a) => a.source === 'wa').length;
  const walkinAppointmentsCount = allAppointments.filter((a) => a.source === 'walkin' || a.source === 'manual').length;

  const appointmentsBySessionData = useMemo(() => [
    {
      session: 'Sesi A',
      fullName: 'Sesi A (Pagi)',
      janji: allAppointments.filter((a) => a.requestedSession === 'A').length,
    },
    {
      session: 'Sesi B',
      fullName: 'Sesi B (Sore)',
      janji: allAppointments.filter((a) => a.requestedSession === 'B').length,
    },
    {
      session: 'Sesi C',
      fullName: 'Sesi C (Malam)',
      janji: allAppointments.filter((a) => a.requestedSession === 'C').length,
    },
  ], [allAppointments]);

  // 2. Daily Queue Count & status distribution
  const dailyQueueCount = allDailyQueue.length;
  const waitingQueueCount = allDailyQueue.filter((q) => q.status === 'scheduled' || q.status === 'arrived' || q.status === 'pending').length;
  const inTreatmentQueueCount = allDailyQueue.filter((q) => q.status === 'in_treatment' || q.status === 'called').length;
  const doneQueueCount = allDailyQueue.filter((q) => q.status === 'done').length;
  const otherQueueCount = allDailyQueue.filter((q) => q.status === 'cancelled' || q.status === 'skipped').length;

  const queueStatusChartData = useMemo(() => [
    { name: 'Menunggu', count: waitingQueueCount, color: '#0284c7' },
    { name: 'Di Unit', count: inTreatmentQueueCount, color: '#0d9488' },
    { name: 'Selesai', count: doneQueueCount, color: '#10b981' },
    { name: 'Batal', count: otherQueueCount, color: '#f43f5e' },
  ], [waitingQueueCount, inTreatmentQueueCount, doneQueueCount, otherQueueCount]);

  // 3. Daily Revenue & payment methods
  const todayInvoices = useMemo(() => {
    const directMatches = invoices.filter(
      (inv) => !inv.date || inv.date === todayStr || inv.createdAt?.startsWith(todayStr)
    );
    return directMatches.length > 0 ? directMatches : invoices;
  }, [invoices, todayStr]);

  const paidInvoices = useMemo(() => todayInvoices.filter((inv) => inv.paymentStatus === 'paid'), [todayInvoices]);
  const unpaidInvoices = useMemo(() => todayInvoices.filter((inv) => inv.paymentStatus === 'unpaid'), [todayInvoices]);

  const dailyRevenue = useMemo(() => {
    return paidInvoices.reduce((sum, inv) => sum + (inv.paidAmount || inv.total || 0), 0);
  }, [paidInvoices]);

  const totalBilled = useMemo(() => {
    return todayInvoices.reduce((sum, inv) => sum + (inv.total || 0), 0);
  }, [todayInvoices]);

  const revenueByMethodData = useMemo(() => [
    {
      method: 'Tunai',
      amount: paidInvoices.filter((i) => i.paymentMethod === 'cash').reduce((s, i) => s + (i.paidAmount || i.total || 0), 0),
      color: '#059669',
    },
    {
      method: 'QRIS',
      amount: paidInvoices.filter((i) => i.paymentMethod === 'qris').reduce((s, i) => s + (i.paidAmount || i.total || 0), 0),
      color: '#0284c7',
    },
    {
      method: 'Debit',
      amount: paidInvoices.filter((i) => i.paymentMethod === 'debit').reduce((s, i) => s + (i.paidAmount || i.total || 0), 0),
      color: '#7c3aed',
    },
    {
      method: 'Transfer',
      amount: paidInvoices.filter((i) => i.paymentMethod === 'transfer').reduce((s, i) => s + (i.paidAmount || i.total || 0), 0),
      color: '#0d9488',
    },
  ], [paidInvoices]);

  return (
    <div className="w-full max-w-full px-3 sm:px-6 py-5 space-y-4 min-w-0 overflow-x-hidden">
      {/* ========================================================= */}
      {/* DASHBOARD WIDGET: Total Janji, Antrean Harian, Pendapatan */}
      {/* ========================================================= */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-2xs w-full min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                {dashboardTab === 'today'
                  ? 'Ringkasan Eksekutif & Visualisasi Data Harian'
                  : 'Statistik Kunjungan & Tren Kehadiran Pasien (Harian & Bulanan)'}
                <span className="hidden sm:inline-flex text-[11px] font-semibold text-teal-700 bg-teal-50 border border-teal-200/70 px-2 py-0.5 rounded-md">
                  Sesi {activeSession} Aktif
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                {dashboardTab === 'today'
                  ? 'Pemantauan real-time janji temu pasien, antrean aktif, dan realisasi pendapatan kasir'
                  : 'Analisis tren kehadiran pasien harian (14–30 hari) dan bulanan (6–12 bulan) untuk dokter'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() => setDashboardTab('today')}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  dashboardTab === 'today'
                    ? 'bg-white text-teal-800 shadow-2xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Ringkasan Hari Ini
              </button>
              <button
                type="button"
                onClick={() => {
                  setDashboardTab('trends');
                  setShowCharts(true);
                }}
                className={`px-3 py-1 rounded-lg font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  dashboardTab === 'trends'
                    ? 'bg-teal-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                <span>Tren Harian & Bulanan</span>
              </button>
            </div>

            {dashboardTab === 'today' && (
              <button
                onClick={() => setShowCharts(!showCharts)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                {showCharts ? <ChevronUp className="w-3.5 h-3.5 text-slate-500" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-500" />}
                <span>{showCharts ? 'Sembunyikan Grafik' : 'Tampilkan Grafik'}</span>
              </button>
            )}
          </div>
        </div>

        {dashboardTab === 'trends' ? (
          <div className="pt-4">
            <VisitStatisticsDashboard
              patients={allPatients}
              queue={allDailyQueue}
              appointments={allAppointments}
              compact={true}
            />
          </div>
        ) : (
        /* 3 Metric Cards with Quick Recharts Data Visualization */
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3.5 w-full min-w-0">
          {/* CARD 1: Total Appointments */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-3.5 flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Total Janji Temu</span>
                <div className="w-7 h-7 rounded-lg bg-sky-100/80 text-sky-700 flex items-center justify-center">
                  <CalendarCheck className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900 tracking-tight">{totalAppointmentsCount}</span>
                <span className="text-xs font-semibold text-slate-500">Pasien Terdaftar</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded font-medium">
                  {pendingAppointmentsCount} Menunggu Konfirmasi
                </span>
                <span className="bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded font-medium">
                  {waAppointmentsCount} WA • {walkinAppointmentsCount} Walk-in
                </span>
              </div>
            </div>

            {showCharts && (
              <div className="mt-3 pt-3 border-t border-slate-200/70 min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Sebaran Janji per Sesi</p>
                <div className="w-full h-[120px] min-w-0">
                  <ResponsiveContainer width="100%" height={120}>
                    <BarChart data={appointmentsBySessionData} margin={{ top: 8, right: 10, left: -20, bottom: 0 }}>
                      <XAxis dataKey="session" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.5rem', color: '#fff', fontSize: '11px' }}
                        formatter={(val: any) => [`${val} Janji`, 'Jumlah']}
                        labelFormatter={(lbl) => appointmentsBySessionData.find(d => d.session === lbl)?.fullName || lbl}
                      />
                      <Bar dataKey="janji" fill="#0284c7" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>

          {/* CARD 2: Daily Queue Count */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-3.5 flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Antrean Hari Ini</span>
                <div className="w-7 h-7 rounded-lg bg-teal-100/80 text-teal-700 flex items-center justify-center">
                  <Activity className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900 tracking-tight">{dailyQueueCount}</span>
                <span className="text-xs font-semibold text-slate-500">Pasien Antrean</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                <span className="bg-teal-50 text-teal-800 border border-teal-200 px-2 py-0.5 rounded font-medium">
                  {inTreatmentQueueCount} Sedang Ditangani
                </span>
                <span className="bg-sky-50 text-sky-800 border border-sky-200 px-2 py-0.5 rounded font-medium">
                  {waitingQueueCount} Menunggu
                </span>
                <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded font-medium">
                  {doneQueueCount} Selesai
                </span>
              </div>
            </div>

            {showCharts && (
              <div className="mt-3 pt-3 border-t border-slate-200/70 min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Alur Status Pasien</p>
                <div className="w-full h-[120px] min-w-0">
                  <ResponsiveContainer width="100%" height={120}>
                    <BarChart data={queueStatusChartData} margin={{ top: 8, right: 10, left: -20, bottom: 0 }}>
                      <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.5rem', color: '#fff', fontSize: '11px' }}
                        formatter={(val: any) => [`${val} Pasien`, 'Jumlah']}
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                        {queueStatusChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>

          {/* CARD 3: Daily Revenue */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-3.5 flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Pendapatan Harian</span>
                <div className="w-7 h-7 rounded-lg bg-emerald-100/80 text-emerald-700 flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-xl sm:text-2xl font-black text-emerald-700 tracking-tight">
                  {formatIDR(dailyRevenue)}
                </span>
                <span className="text-xs font-semibold text-slate-500">Lunas</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded font-medium">
                  {paidInvoices.length} Lunas dari {todayInvoices.length} Faktur
                </span>
                {unpaidInvoices.length > 0 ? (
                  <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded font-medium">
                    {unpaidInvoices.length} Belum Dibayar
                  </span>
                ) : (
                  <span className="bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded font-medium">
                    Tagihan: {formatIDR(totalBilled)}
                  </span>
                )}
              </div>
            </div>

            {showCharts && (
              <div className="mt-3 pt-3 border-t border-slate-200/70 min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 mb-1.5">Metode Pembayaran Kasir</p>
                <div className="w-full h-[120px] min-w-0">
                  <ResponsiveContainer width="100%" height={120}>
                    <BarChart data={revenueByMethodData} margin={{ top: 8, right: 10, left: -10, bottom: 0 }}>
                      <XAxis dataKey="method" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis
                        tick={{ fontSize: 9, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(val) =>
                          val >= 1000000 ? `${(val / 1000000).toFixed(1)}jt` : val >= 1000 ? `${Math.round(val / 1000)}k` : `${val}`
                        }
                        width={35}
                      />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.5rem', color: '#fff', fontSize: '11px' }}
                        formatter={(val: any) => [formatIDR(Number(val) || 0), 'Penerimaan']}
                      />
                      <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                        {revenueByMethodData.map((entry, index) => (
                          <Cell key={`cell-rev-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        </div>
        )}
      </section>

      {/* Legend strip: Explain colors by function + Speaker test */}
      <div className="bg-white border border-slate-200/90 rounded-2xl px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs w-full min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-800">Petunjuk Warna Fungsi:</span>
        </div>
        <div className="flex flex-wrap items-center gap-3 font-medium">
          <span className="inline-flex items-center gap-1.5 text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-md">
            <span className="w-2 h-2 rounded-full bg-teal-600" />
            Dental Unit 1 / Perawatan
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-800 bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-md">
            <span className="w-2 h-2 rounded-full bg-sky-600" />
            Dental Unit 2
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-md">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            Dipanggil
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            Selesai / Konfirmasi
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-md">
            <span className="w-2 h-2 rounded-full bg-rose-600" />
            Darurat / Batal
          </span>

          <button
            onClick={handleTestSpeaker}
            className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2.5 py-0.5 rounded-md font-bold transition-colors cursor-pointer ml-auto"
            title="Tes suara bel speaker TV antrean"
          >
            <Volume2 className="w-3.5 h-3.5 text-teal-600" />
            <span>Tes Bell Antrean</span>
          </button>
        </div>
      </div>

      {/* Tab Bar for Laptop and Tablet (< xl) */}
      <div className="xl:hidden flex items-center p-1 bg-slate-100 border border-slate-200 rounded-xl w-full">
        <button
          onClick={() => setMobileTab('queue')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
            mobileTab === 'queue'
              ? 'bg-white text-teal-700 shadow-sm border border-slate-200'
              : 'text-slate-600'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Unit & Antrean</span>
        </button>
        <button
          onClick={() => setMobileTab('incoming')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
            mobileTab === 'incoming'
              ? 'bg-white text-teal-700 shadow-sm border border-slate-200'
              : 'text-slate-600'
          }`}
        >
          <Inbox className="w-3.5 h-3.5" />
          <span>Masuk ({appointments.length})</span>
        </button>
        <button
          onClick={() => setMobileTab('patient')}
          className={`flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
            mobileTab === 'patient'
              ? 'bg-white text-teal-700 shadow-sm border border-slate-200'
              : 'text-slate-600'
          }`}
        >
          <FileEdit className="w-3.5 h-3.5" />
          <span>Rekam Medis</span>
        </button>
      </div>

      {/* Responsive Columns on Desktop / Laptop */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start w-full min-w-0">
        {/* ========================================================= */}
        {/* KOLOM 1: UNIT SAYA & DAFTAR ANTREAN (Span 5 on Desktop) */}
        {/* ========================================================= */}
        <div
          className={`xl:col-span-5 min-w-0 w-full space-y-4 ${
            mobileTab === 'queue' ? 'block' : 'hidden xl:block'
          }`}
        >
          {/* Main Dental Unit Card - Dominant White with Unit Accent */}
          <div
            className={`bg-white rounded-2xl border-2 p-5 shadow-xs space-y-4 w-full min-w-0 ${
              isUnit1 ? 'border-teal-400' : 'border-sky-400'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-3 h-3 rounded-full ${
                      isUnit1 ? 'bg-teal-600' : 'bg-sky-600'
                    } animate-pulse`}
                  />
                  <h2 className="text-xl font-extrabold text-slate-900">
                    {myUnit?.name || `Dental Unit ${myUnitId}`}
                  </h2>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                      isUnit1
                        ? 'bg-teal-100 text-teal-800'
                        : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {isUnit1 ? 'Unit 1 (Teal)' : 'Unit 2 (Sky)'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Dokter: <strong>{myUnit?.doctorName || (isDoctor ? user?.name : 'Dokter Unit')}</strong>
                </p>
              </div>

              {/* Status Unit Selector */}
              <select
                aria-label="Pilih status unit"
                value={myUnit?.status || 'free'}
                onChange={(e) => handleUnitStatusChange(e.target.value as 'free' | 'break' | 'closed')}
                className="text-xs bg-white text-slate-800 border border-slate-200 rounded-lg py-1 px-2.5 font-semibold cursor-pointer shadow-2xs"
              >
                <option value="free">🟢 Tersedia (Kosong)</option>
                <option value="busy">🟡 Pelayanan (Sibuk)</option>
                <option value="break">⏸️ Istirahat</option>
                <option value="closed">🔴 Tutup</option>
              </select>
            </div>

            {/* Current Patient Banner */}
            {myUnit?.current ? (
              <div
                className={`rounded-2xl p-4 border ${
                  isUnit1
                    ? 'bg-teal-50/60 border-teal-200 text-teal-900'
                    : 'bg-sky-50/60 border-sky-200 text-sky-900'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[11px] font-extrabold tracking-wider uppercase">
                      PASIEN SEDANG DILAYANI
                    </span>
                    <div className="flex items-baseline gap-3 mt-1">
                      <span
                        className={`text-5xl font-black font-mono tabular-nums ${
                          isUnit1 ? 'text-teal-700' : 'text-sky-700'
                        }`}
                      >
                        {myUnit.current.queueNo}
                      </span>
                      <div>
                        <h3 className="text-lg font-bold text-slate-900 leading-tight">
                          {myUnit.current.patientName}
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {myUnit.current.age} th · {myUnit.current.service.name} ({myUnit.current.service.durationMin} mnt)
                        </p>
                      </div>
                    </div>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold border ${
                      getStatusMeta(myUnit.current.status, myUnit.current.urgent).badgeClass
                    }`}
                  >
                    {getStatusMeta(myUnit.current.status, myUnit.current.urgent).label}
                  </span>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-600">
                  <span>Kunjungan ke-{myUnit.current.visitCount}</span>
                  <span>Estimasi Jam: <strong>{formatWIBTime(myUnit.current.estCallAt)}</strong></span>
                </div>
              </div>
            ) : (
              <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-6 text-center">
                <p className="text-sm font-bold text-slate-700">
                  Dental Unit Kosong / Siap Melayani
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Klik "Panggil Berikutnya" untuk memanggil pasien antrean terdepan.
                </p>
              </div>
            )}

            {/* Non-doctor notice banner (Super Admin monitoring or Staff) */}
            {!canControlQueue && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs flex items-center gap-2 shadow-2xs">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                <span className="leading-snug">
                  {isSuperAdmin || isAdmin ? (
                    <>
                      <strong>Mode Pemantauan Owner / Admin:</strong> Pemanggilan pasien, pengisian rekam medis, dan penyelesaian tindakan di kursi gigi dilakukan oleh akun <strong>Dokter Gigi</strong> yang bertugas di Dental Unit.
                    </>
                  ) : (
                    <>
                      <strong>Mode Staf Pendaftaran:</strong> Pemanggilan dan penyelesaian antrean hanya dilakukan oleh dokter di dental unit. Anda dapat menandai kedatangan pasien di tabel antrean.
                    </>
                  )}
                </span>
              </div>
            )}

            {/* Action Buttons: Functional Color Coding */}
            <div className={`space-y-2.5 pt-1 ${!canControlQueue ? 'opacity-55' : ''}`}>
              {/* Primary: Selesai & Panggil Berikutnya (Teal) */}
              <button
                onClick={handleFinishAndNext}
                disabled={!canControlQueue}
                className="w-full min-h-[50px] bg-teal-600 hover:bg-teal-700 active:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-bold rounded-xl text-sm transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer focus:ring-2 focus:ring-teal-500"
                title={canControlQueue ? "Selesaikan kunjungan aktif dan panggil pasien berikutnya" : "Hanya dokter unit yang dapat memanggil antrean"}
              >
                <CheckCircle className="w-5 h-5" />
                <span>Selesai & Panggil Berikutnya</span>
              </button>

              {/* Functional Secondary Buttons */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {/* Panggil Berikutnya (Emerald) */}
                <button
                  onClick={handleCallNext}
                  disabled={!canControlQueue}
                  className="min-h-[46px] bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  title={canControlQueue ? "Panggil pasien urutan berikutnya" : "Hanya dokter unit"}
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Panggil Lanjut</span>
                </button>

                {/* Ulangi Suara (Amber) */}
                <button
                  onClick={handleRecall}
                  disabled={!canControlQueue || !myUnit?.current}
                  className="min-h-[46px] bg-amber-500 hover:bg-amber-600 active:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  title={canControlQueue ? "Ulangi panggilan suara ke TV display" : "Hanya dokter unit"}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Ulangi</span>
                </button>

                {/* Mulai Perawatan (Sky Blue) */}
                <button
                  onClick={handleStart}
                  disabled={!canControlQueue || !myUnit?.current || myUnit.current.status === 'in_treatment'}
                  className="min-h-[46px] bg-sky-600 hover:bg-sky-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  title={canControlQueue ? "Mulai perawatan di kursi gigi" : "Hanya dokter unit"}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Mulai</span>
                </button>

                {/* Lewati (Orange) */}
                <button
                  onClick={handleSkip}
                  disabled={!canControlQueue || !myUnit?.current}
                  className="min-h-[46px] bg-orange-500 hover:bg-orange-600 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                  title={canControlQueue ? "Lewati pasien saat ini bila belum hadir" : "Hanya dokter unit"}
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Lewati</span>
                </button>
              </div>
            </div>
          </div>

          {/* Unit Lainnya (Sky/Teal Complement Card) */}
          {otherUnit && (
            <div className="bg-white rounded-xl border border-slate-200/90 p-3.5 flex items-center justify-between shadow-2xs">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-2.5 h-2.5 rounded-full ${
                    otherUnit.id === 1 ? 'bg-teal-500' : 'bg-sky-500'
                  }`}
                />
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">
                    PEMATAUAN UNIT REKAN
                  </span>
                  <div className="text-xs font-bold text-slate-800">
                    {otherUnit.name} ({otherUnit.doctorName || 'drg. Yeyeh Nurwanti'})
                  </div>
                </div>
              </div>
              <div className="text-right">
                {otherUnit.current ? (
                  <div className="flex items-center gap-2">
                    <span className="text-base font-extrabold font-mono text-sky-700 tabular-nums">
                      {otherUnit.current.queueNo}
                    </span>
                    <span className="text-xs font-medium text-slate-700 truncate max-w-[130px]">
                      {otherUnit.current.patientName}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400 font-medium">Kosong / Tersedia</span>
                )}
              </div>
            </div>
          )}

          {/* Daftar Antrean Sesi Berjalan (Pure White Card) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Daftar Antrean Sesi {activeSession}
                </h3>
                <p className="text-xs text-slate-500">
                  Total {queue.length} pasien ({queue.filter((q) => q.status === 'scheduled' || q.status === 'arrived').length} menunggu)
                </p>
              </div>

              {/* Session Filter Tabs (A / B / C) */}
              <div className="flex items-center p-1 bg-slate-100 border border-slate-200 rounded-lg">
                {(['A', 'B', 'C'] as SessionCode[]).map((sess) => {
                  const waitingInSess = allDailyQueue.filter(
                    (q) => q.session === sess && (q.status === 'scheduled' || q.status === 'arrived')
                  ).length;
                  return (
                    <button
                      key={sess}
                      onClick={() => {
                        sessionManuallyPickedRef.current = true;
                        setActiveSession(sess);
                      }}
                      className={`px-3 py-1 text-xs font-bold rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                        activeSession === sess
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>Sesi {sess}</span>
                      {waitingInSess > 0 && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                            activeSession === sess
                              ? 'bg-white/20 text-white'
                              : 'bg-teal-100 text-teal-800'
                          }`}
                        >
                          {waitingInSess}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Queue Table */}
            <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
              {queue.map((item) => {
                const isCurrentInMyUnit = myUnit?.current?.id === item.id;
                const statusMeta = getStatusMeta(item.status, item.urgent);

                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                      isCurrentInMyUnit
                        ? 'bg-teal-50 border-teal-400 ring-2 ring-teal-500/20 shadow-xs'
                        : item.urgent
                        ? 'bg-rose-50 border-rose-300'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {/* Left: Queue No & Patient info */}
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xl font-black font-mono text-slate-900 tabular-nums w-12 shrink-0">
                        {item.queueNo}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs text-slate-900 truncate">
                            {item.patientName}
                          </span>
                          {item.urgent && (
                            <span className="text-[10px] bg-rose-600 text-white px-2 py-0.5 rounded-full font-extrabold uppercase shrink-0">
                              DARURAT
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {item.service.name} · {item.service.durationMin} mnt
                        </p>
                      </div>
                    </div>

                    {/* Right: Status badge & Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      {/* Tandai Hadir action (scheduled -> arrived) */}
                      {item.status === 'scheduled' && (
                        <button
                          onClick={() => handleMarkArrived(item)}
                          className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold rounded-lg text-[11px] flex items-center gap-1 transition-colors cursor-pointer shadow-2xs"
                          title="Tandai pasien telah hadir di ruang tunggu klinik"
                        >
                          <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Tandai Hadir</span>
                        </button>
                      )}

                      <span
                        className={`text-[11px] px-2.5 py-0.5 rounded-full border ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>

                      {/* Doctor/Admin quick urgent toggle (Rose color) */}
                      {(isAdmin || canControlQueue) && item.status !== 'done' && item.status !== 'cancelled' && (
                        <button
                          onClick={() => handleToggleUrgent(item)}
                          className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                            item.urgent
                              ? 'bg-rose-600 text-white border-rose-600 shadow-2xs'
                              : 'text-slate-400 border-slate-200 hover:text-rose-600 hover:border-rose-300'
                          }`}
                          title={item.urgent ? 'Hapus tanda darurat' : 'Jadikan prioritas darurat (naik antrean)'}
                        >
                          <Flame className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {/* Cancel button (Rose hover) */}
                      {(isAdmin || canControlQueue) && item.status !== 'done' && item.status !== 'cancelled' && (
                        <button
                          onClick={() => handleCancelVisit(item)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Batalkan antrean ini"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {queue.length === 0 && (
                <div className="text-center py-8 text-slate-400 text-xs">
                  Tidak ada antrean pada Sesi {activeSession}.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* KOLOM 2: PENDAFTARAN MASUK (PENDING) (Span 3 on Desktop) */}
        {/* ========================================================= */}
        <div
          className={`xl:col-span-3 min-w-0 w-full space-y-4 ${
            mobileTab === 'incoming' ? 'block' : 'hidden xl:block'
          }`}
        >
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Pendaftaran Masuk
                </h3>
                <p className="text-xs text-slate-500">
                  Menunggu Konfirmasi ({appointments.length})
                </p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                {appointments.length} Baru
              </span>
            </div>

            {/* Sisa Kapasitas Sesi Indicator */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5 text-xs">
              <div className="flex justify-between font-bold text-slate-700">
                <span>Kapasitas Sesi {activeSession}</span>
                <span className="text-teal-700 font-mono">Tersedia ~60 mnt</span>
              </div>
              <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                <div className="bg-teal-500 h-full w-[70%]" />
              </div>
            </div>

            {/* Trigger Button: Walk-in (Offline) or WA Simulation */}
            <button
              onClick={() => setWaSimModalOpen(true)}
              className={`w-full py-2 border rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs ${
                offlineOnlyMode
                  ? 'bg-teal-50 hover:bg-teal-100 border-teal-300 text-teal-800'
                  : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800'
              }`}
            >
              {offlineOnlyMode ? (
                <>
                  <UserPlus className="w-3.5 h-3.5 text-teal-600" />
                  <span>+ Pendaftaran Pasien Walk-in Baru</span>
                </>
              ) : (
                <>
                  <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                  <span>+ Tes Pasien Chat WA Masuk</span>
                </>
              )}
            </button>

            {/* List of Pending Appointments */}
            <div className="space-y-3 max-h-[580px] overflow-y-auto pr-1">
              {appointments.map((app) => (
                <div
                  key={app.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-white shadow-2xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-xs text-slate-900">
                        {app.patientName} ({app.age} th)
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                        {app.phone || 'Walk-in langsung'}
                      </p>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-md font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                      {app.source === 'wa' ? 'WhatsApp' : 'Walk-in'}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 space-y-0.5">
                    <p className="font-semibold text-teal-700">
                      {app.service.name}
                    </p>
                    <p className="text-slate-500 text-[11px]">
                      Diminta: {app.date} · Sesi {app.requestedSession}
                    </p>
                  </div>

                  {/* Returning patient badge (Emerald) */}
                  {app.isReturning && (
                    <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Pasien lama (kunjungan ke-{app.visitCount})</span>
                    </div>
                  )}

                  {/* Action Buttons: Functional Color */}
                  <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => handleConfirmAppointment(app.id)}
                      className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer shadow-2xs"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Fix</span>
                    </button>

                    {!offlineOnlyMode && app.source === 'wa' && (
                      <button
                        onClick={() => handleOpenWA(app)}
                        className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg transition-colors cursor-pointer"
                        title="Buka Chat WhatsApp Pasien & Salin Draf Balasan"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      onClick={() =>
                        setOfferModal({
                          open: true,
                          appointmentId: app.id,
                          patientName: app.patientName,
                          newDate: app.date,
                          newSession: 'C',
                        })
                      }
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg text-xs transition-colors cursor-pointer border border-slate-200"
                      title="Tawarkan sesi/hari lain"
                    >
                      Tawarkan
                    </button>

                    <button
                      onClick={() =>
                        setRejectModal({
                          open: true,
                          appointmentId: app.id,
                          patientName: app.patientName,
                          reason: 'Kapasitas sesi penuh',
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      title="Tolak pendaftaran"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              {appointments.length === 0 && (
                <div className="text-center py-10 text-slate-400 text-xs">
                  Semua pendaftaran masuk sudah dikonfirmasi.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* KOLOM 3: RIWAYAT PASIEN / PANEL FRONT OFFICE (Span 4)     */}
        {/* ========================================================= */}
        <div
          className={`xl:col-span-4 min-w-0 w-full space-y-4 ${
            mobileTab === 'patient' ? 'block' : 'hidden xl:block'
          }`}
        >
          {!canAccessClinical ? (
            /* Panel Non-Dokter: Owner/Super Admin Monitoring atau Front Office Staf */
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-teal-600" />
                    <span>
                      {isSuperAdmin || isAdmin ? 'Panel Pemantauan Owner' : 'Panel Front Office / Staf'}
                    </span>
                  </h3>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                      isSuperAdmin || isAdmin
                        ? 'bg-purple-50 text-purple-900 border-purple-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {isSuperAdmin ? 'Super Admin (Owner)' : isAdmin ? 'Admin Klinik' : 'Staf Pendaftaran'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pemantauan alur kedatangan dan ruang tunggu klinik
                </p>
              </div>

              {/* Privacy Notice Banner */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1.5 text-slate-700">
                <div className="font-bold flex items-center gap-1.5 text-slate-900">
                  <ShieldCheck className="w-4 h-4 text-teal-600" />
                  <span>
                    {isSuperAdmin || isAdmin
                      ? 'Pemisahan Tugas Klinis & Manajemen'
                      : 'Kerahasiaan Rekam Medis (Permenkes 24/2022)'}
                  </span>
                </div>
                <p className="text-slate-600 text-[11px] leading-relaxed">
                  {isSuperAdmin || isAdmin
                    ? 'Pengisian catatan klinis, odontogram 5-bidang, dan resep obat dilakukan khusus melalui akun Dokter Gigi. Akun Owner/Super Admin fokus memantau operasional, kasir, pengguna, dan database klinik.'
                    : 'Catatan klinis dokter, odontogram nomor gigi, dan riwayat tindakan hanya dapat diakses oleh dokter pemeriksa. Staf pendaftaran bertugas mengelola alur kedatangan pasien.'}
                </p>
              </div>

              {/* Daftar Pasien Belum Hadir di Sesi Berjalan */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
                    Pasien Terjadwal (Sesi {activeSession})
                  </h4>
                  <span className="text-[11px] font-bold text-teal-700">
                    {queue.filter((q) => q.status === 'scheduled').length} Belum Hadir
                  </span>
                </div>

                <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                  {queue
                    .filter((q) => q.status === 'scheduled')
                    .map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2 shadow-2xs hover:border-slate-300 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-slate-900 text-sm">
                              {item.queueNo}
                            </span>
                            <span className="font-bold text-xs text-slate-800 truncate">
                              {item.patientName}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {item.service.name} · Est: {formatWIBTime(item.estCallAt)}
                          </div>
                        </div>

                        <button
                          onClick={() => handleMarkArrived(item)}
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold rounded-lg text-xs flex items-center gap-1 shadow-2xs cursor-pointer transition-colors shrink-0"
                          title="Tandai pasien telah hadir di ruang tunggu"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Tandai Hadir</span>
                        </button>
                      </div>
                    ))}

                  {queue.filter((q) => q.status === 'scheduled').length === 0 && (
                    <div className="p-4 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
                      Semua pasien terjadwal pada Sesi {activeSession} sudah hadir di ruang tunggu.
                    </div>
                  )}
                </div>
              </div>

              {/* Panduan Petugas */}
              <div className="border-t border-slate-100 pt-3 space-y-2 text-xs">
                <h4 className="font-bold text-slate-800">Panduan Operasional Front Office:</h4>
                <ul className="space-y-1.5 text-slate-600 text-[11px] list-disc list-inside leading-relaxed">
                  <li>Sambut pasien dengan ramah dan konfirmasi nama serta nomor kontak.</li>
                  <li>Tekan tombol <strong>"Tandai Hadir"</strong> saat pasien tiba agar dokter di Dental Unit mengetahui kesiapan pasien.</li>
                  <li>Periksa apakah nomor antrean di Display TV telah cocok dengan panggilan dokter.</li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <FileEdit className="w-4 h-4 text-teal-600" />
                    <span>Riwayat & Rekam Medis</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Otomatis untuk pasien yang sedang dirawat
                  </p>
                </div>

                {activePatientDetail && (
                  <span className="text-xs font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
                    Kunjungan ke-{activePatientDetail.visitCount}
                  </span>
                )}
              </div>

              {activePatientDetail ? (
                <div className="space-y-4">
                  {/* Patient Summary Header */}
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-extrabold text-sm text-slate-900">
                          {activePatientDetail.name}
                        </h4>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {activePatientDetail.age} tahun · {activePatientDetail.phone || 'Tanpa telepon'}
                        </p>
                      </div>
                      <span className="text-xs text-slate-500 font-medium">
                        Terakhir: <strong>{activePatientDetail.lastVisitAt ? activePatientDetail.lastVisitAt.slice(0, 10) : 'Pasien baru'}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Form Catatan Perawatan */}
                  <div className="space-y-3 border-t border-slate-100 pt-3">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                      Catatan Rekam Medis Kunjungan Ini
                    </h4>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Keluhan Utama Pasien
                      </label>
                      <textarea
                        rows={2}
                        value={noteForm.chiefComplaint}
                        onChange={(e) => setNoteForm({ ...noteForm, chiefComplaint: e.target.value })}
                        placeholder="Contoh: Gigi ngilu saat minum air es, gusi sering berdarah..."
                        className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-700">
                          Tindakan Klinis Dilakukan
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowToothPicker(!showToothPicker)}
                          className="text-[11px] font-bold text-teal-700 hover:text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-2.5 py-1 rounded-lg cursor-pointer transition-colors flex items-center gap-1.5"
                        >
                          <span>🦷</span>
                          <span>{showToothPicker ? 'Tutup Odontogram' : 'Buka Odontogram Interaktif (FDI)'}</span>
                        </button>
                      </div>

                      {showToothPicker && (
                        <div className="mb-3 animate-in fade-in zoom-in-95">
                          <Odontogram
                            selectedTeeth={noteForm.teeth}
                            onSelectTeeth={handleOdontogramTeethChange}
                            conditions={toothConditions}
                            onChangeConditions={setToothConditions}
                            compact={true}
                          />
                        </div>
                      )}

                      <input
                        type="text"
                        value={noteForm.treatment}
                        onChange={(e) => setNoteForm({ ...noteForm, treatment: e.target.value })}
                        placeholder="Contoh: Scaling rahang atas & bawah, penambalan komposit..."
                        className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Catatan Dokter & Resep Obat
                      </label>
                      <textarea
                        rows={2}
                        value={noteForm.notes}
                        onChange={(e) => setNoteForm({ ...noteForm, notes: e.target.value })}
                        placeholder="Resep obat, anjuran sikat gigi bulu halus..."
                        className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Anjuran Kontrol Kembali
                      </label>
                      <input
                        type="text"
                        value={noteForm.followUp}
                        onChange={(e) => setNoteForm({ ...noteForm, followUp: e.target.value })}
                        placeholder="Contoh: Kontrol evaluasi 2 minggu lagi"
                        className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
                      />
                    </div>

                    <div className="flex gap-2 pt-2">
                      <button
                        onClick={handleSaveNote}
                        className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs transition-colors cursor-pointer border border-slate-200"
                      >
                        Simpan Catatan
                      </button>
                      <button
                        onClick={handleFinish}
                        className="flex-1 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl text-xs transition-colors cursor-pointer shadow-sm"
                      >
                        Simpan & Selesai
                      </button>
                    </div>

                    {/* Quick Tools: Cetak Resep & WhatsApp / Resume Medis */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setPrescriptionModalOpen(true)}
                        className="py-2 px-2.5 rounded-xl border border-teal-200 bg-teal-50/70 hover:bg-teal-100 text-teal-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        title="Buat & Cetak Lembar Resep Dokter Gigi (R/)"
                      >
                        <Pill className="w-3.5 h-3.5 text-teal-600" />
                        <span>Cetak Resep (R/)</span>
                      </button>

                      {!offlineOnlyMode ? (
                        <button
                          type="button"
                          onClick={() => setWhatsappModalOpen(true)}
                          className="py-2 px-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          title="Kirim evaluasi pasca perawatan atau pengingat kontrol via WhatsApp"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                          <span>WhatsApp Pasien</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const summaryText = `RESUME MEDIS:\nPasien: ${activePatientDetail?.name || '-'} (${activePatientDetail?.age || '-'} th)\nKeluhan: ${noteForm.chiefComplaint || '-'}\nTindakan: ${noteForm.treatment || '-'}\nCatatan: ${noteForm.notes || '-'}\nInstruksi Kontrol: ${noteForm.followUp || '-'}`;
                            navigator.clipboard?.writeText(summaryText);
                            success('Ringkasan resume tindakan disalin ke clipboard!');
                          }}
                          className="py-2 px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          title="Salin ringkasan tindakan periksa gigi ini"
                        >
                          <Copy className="w-3.5 h-3.5 text-slate-600" />
                          <span>Salin Resume Medis</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Timeline Kunjungan Sebelumnya */}
                  <div className="border-t border-slate-100 pt-3 space-y-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                      Histori Kunjungan Sebelumnya
                    </h4>

                    {activePatientDetail.visits && activePatientDetail.visits.length > 0 ? (
                      <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                        {activePatientDetail.visits.map((v, i) => (
                          <div
                            key={v.visitId || i}
                            className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1"
                          >
                            <div className="flex justify-between font-bold text-slate-800">
                              <span>{v.date} · Sesi {v.session}</span>
                              <span className="text-teal-700 font-semibold">{v.service.name}</span>
                            </div>
                            {v.note && (
                              <p className="text-slate-600 text-[11px] leading-relaxed">
                                {v.note.treatment || v.note.chiefComplaint}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 py-2">
                        Belum ada riwayat kunjungan lampau (pasien baru).
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 text-slate-400 text-sm">
                  <Users className="w-9 h-9 mx-auto text-slate-300 mb-2" />
                  <p className="font-semibold text-slate-600">Belum ada pasien yang sedang ditangani</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Panggil pasien pada Dental Unit untuk menampilkan riwayat medis secara otomatis.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal Tawarkan Sesi / Hari Lain */}
      {offerModal?.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              Tawarkan Jadwal Lain: {offerModal.patientName}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tanggal Baru
                </label>
                <input
                  type="date"
                  value={offerModal.newDate}
                  onChange={(e) => setOfferModal({ ...offerModal, newDate: e.target.value })}
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Pilihan Sesi
                </label>
                <select
                  aria-label="Pilih Sesi Pengganti"
                  value={offerModal.newSession}
                  onChange={(e) => setOfferModal({ ...offerModal, newSession: e.target.value as SessionCode })}
                  className="w-full text-xs p-2.5 rounded-lg border border-slate-200 bg-white text-slate-900"
                >
                  <option value="A">Sesi A (09:00 - 12:00 WIB)</option>
                  <option value="B">Sesi B (13:00 - 17:00 WIB)</option>
                  <option value="C">Sesi C (18:30 - 21:00 WIB)</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <button
                onClick={() => setOfferModal(null)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={async () => {
                  try {
                    await api.offerAppointment(offerModal.appointmentId, {
                      date: offerModal.newDate,
                      session: offerModal.newSession,
                    });
                    success(`Jadwal alternatif berhasil ditawarkan.`);
                    setOfferModal(null);
                    fetchData();
                  } catch (e: unknown) {
                    error(e instanceof Error ? e.message : 'Gagal mengirim penawaran');
                  }
                }}
                className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
              >
                Kirim Penawaran
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tolak Pendaftaran */}
      {rejectModal?.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              Tolak Pendaftaran: {rejectModal.patientName}
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Alasan Penolakan
              </label>
              <textarea
                rows={3}
                value={rejectModal.reason}
                onChange={(e) => setRejectModal({ ...rejectModal, reason: e.target.value })}
                className="w-full text-xs p-2.5 rounded-lg border border-slate-200 bg-white text-slate-900"
              />
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <button
                onClick={() => setRejectModal(null)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Kembali
              </button>
              <button
                onClick={async () => {
                  try {
                    await api.rejectAppointment(rejectModal.appointmentId, rejectModal.reason);
                    info('Pendaftaran telah ditolak.');
                    setRejectModal(null);
                    fetchData();
                  } catch (e: unknown) {
                    error(e instanceof Error ? e.message : 'Gagal menolak pendaftaran');
                  }
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs cursor-pointer shadow-xs"
              >
                Konfirmasi Tolak
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Simulasi Pesan WA Masuk */}
      {waSimModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                  offlineOnlyMode ? 'bg-teal-100 text-teal-700' : 'bg-emerald-100 text-emerald-700'
                }`}>
                  {offlineOnlyMode ? <UserPlus className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
                </div>
                <span>{offlineOnlyMode ? 'Pendaftaran Pasien Walk-in Baru' : 'Simulasi Pendaftaran Pasien via WhatsApp'}</span>
              </h3>
              <button
                onClick={() => setWaSimModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              {offlineOnlyMode
                ? 'Catat pendaftaran pasien yang datang langsung (walk-in) ke klinik. Data langsung masuk ke antrean untuk diverifikasi sesi periksanya.'
                : 'Form ini mensimulasikan data yang masuk saat pasien mengirim chat ke nomor WhatsApp resmi klinik (terkoneksi ke n8n webhook / backend).'}
            </p>

            <form onSubmit={handleSimulateWaSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Pasien (Chat Pengirim) *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Farhan Nugraha"
                  value={waSimForm.patientName}
                  onChange={(e) => setWaSimForm({ ...waSimForm, patientName: e.target.value })}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Umur
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={waSimForm.age}
                    onChange={(e) => setWaSimForm({ ...waSimForm, age: e.target.value })}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nomor WhatsApp Pasien
                  </label>
                  <input
                    type="tel"
                    value={waSimForm.phone}
                    onChange={(e) => setWaSimForm({ ...waSimForm, phone: e.target.value })}
                    placeholder="0812-xxxx-xxxx"
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Pilihan Sesi yang Diminta
                </label>
                <select
                  aria-label="Pilih sesi pendaftaran WA"
                  value={waSimForm.session}
                  onChange={(e) => setWaSimForm({ ...waSimForm, session: e.target.value as SessionCode })}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                >
                  <option value="A">Sesi A (09:00 - 12:00 WIB - Pagi)</option>
                  <option value="B">Sesi B (13:00 - 17:00 WIB - Siang/Sore)</option>
                  <option value="C">Sesi C (18:30 - 21:00 WIB - Malam)</option>
                </select>
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setWaSimModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs"
                >
                  Kirim Pesan Simulasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lembar Resep Dokter Modal */}
      {activePatientDetail && (
        <PrescriptionModal
          isOpen={prescriptionModalOpen}
          onClose={() => setPrescriptionModalOpen(false)}
          patientName={activePatientDetail.name}
          patientAge={activePatientDetail.age}
          patientPhone={activePatientDetail.phone}
          allergies={activePatientDetail.allergies}
          doctorName={user?.name || noteForm.doctorName}
          defaultNotes={noteForm.notes}
        />
      )}

      {/* WhatsApp Follow-up & Recall Modal */}
      {activePatientDetail && (
        <WhatsAppRecallModal
          isOpen={whatsappModalOpen}
          onClose={() => setWhatsappModalOpen(false)}
          patientName={activePatientDetail.name}
          patientPhone={activePatientDetail.phone}
          lastService={noteForm.treatment || myUnit?.current?.service.name || 'Perawatan Gigi'}
          lastDate="hari ini"
          doctorName={user?.name || noteForm.doctorName}
          followUpPlan={noteForm.followUp || 'Kontrol evaluasi kondisi gigi'}
        />
      )}
    </div>
  );
};
