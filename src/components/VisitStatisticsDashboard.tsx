import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  BarChart,
  Bar,
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from 'recharts';
import {
  CalendarDays,
  CalendarRange,
  TrendingUp,
  Users,
  UserCheck,
  UserPlus,
  Activity,
  Clock,
  Layers,
  Filter,
} from 'lucide-react';
import { Appointment, PatientDetail, QueueItem, SessionCode } from '../api/types';
import { getWibNowInfo } from '../utils/schedule';

interface VisitStatisticsDashboardProps {
  patients: PatientDetail[];
  queue: QueueItem[];
  appointments: Appointment[];
  compact?: boolean;
}

interface NormalizedVisitEvent {
  id: string;
  date: string; // YYYY-MM-DD
  session: SessionCode;
  serviceName: string;
  doctorName: string;
  patientId: string;
  outcome: 'attended' | 'scheduled' | 'missed';
  isReturning: boolean;
}

interface VisitSeriesPoint {
  periodKey: string;
  label: string;
  hadir: number;
  terjadwal: number;
  batal: number;
  totalKunjungan: number;
  baru: number;
  kontrol: number;
}

const MONTH_NAMES_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function shiftWibDate(baseDateStr: string, deltaDays: number): string {
  const dt = new Date(`${baseDateStr}T12:00:00+07:00`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDayLabel(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  const monthIdx = Math.max(0, Math.min(11, parseInt(m, 10) - 1));
  return `${parseInt(d, 10)} ${MONTH_NAMES_ID[monthIdx]}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  const monthIdx = Math.max(0, Math.min(11, parseInt(m, 10) - 1));
  return `${MONTH_NAMES_ID[monthIdx]} '${y.slice(-2)}`;
}

export const VisitStatisticsDashboard: React.FC<VisitStatisticsDashboardProps> = ({
  patients,
  queue,
  appointments,
  compact = false,
}) => {
  const [granularity, setGranularity] = useState<'daily' | 'monthly'>('daily');
  const [dailyRange, setDailyRange] = useState<14 | 30>(14);
  const [monthlyRange, setMonthlyRange] = useState<6 | 12>(6);
  const [sessionFilter, setSessionFilter] = useState<'ALL' | SessionCode>('ALL');
  const [doctorFilter, setDoctorFilter] = useState<string>('ALL');

  const todayStr = useMemo(() => getWibNowInfo().dateStr, []);

  // Build unified, deduplicated visit events from patient histories + active queue + appointments
  const { allEvents, doctorOptions } = useMemo(() => {
    const events: NormalizedVisitEvent[] = [];
    const recordedVisitIds = new Set<string>();
    const recordedPatientDateKeys = new Set<string>();
    const doctorsSet = new Set<string>();

    // 1. Historical visits from PatientDetail.visits
    for (const pat of patients) {
      const sortedVisits = [...(pat.visits || [])].sort((a, b) => a.date.localeCompare(b.date));
      sortedVisits.forEach((v, idx) => {
        const docName = v.note?.doctorName || 'Dokter Klinik';
        if (v.note?.doctorName) doctorsSet.add(v.note.doctorName);
        recordedVisitIds.add(v.visitId);
        recordedPatientDateKeys.add(`${pat.id}|${v.date}|${v.session}`);

        events.push({
          id: v.visitId,
          date: v.date,
          session: v.session || 'B',
          serviceName: v.service?.name || 'Pemeriksaan Gigi',
          doctorName: docName,
          patientId: pat.id,
          outcome: 'attended',
          isReturning: idx > 0 || (pat.visitCount > sortedVisits.length && idx === 0),
        });
      });
    }

    // 2. Active Queue items for today (skip if already recorded in patient.visits)
    for (const q of queue) {
      if (recordedVisitIds.has(q.id)) continue;
      const key = `${q.patientId}|${todayStr}|${q.session}`;
      if (q.status === 'done' && recordedPatientDateKeys.has(key)) continue;

      const docName =
        q.unitId === 1
          ? 'drg. Miftah Nuralamsyah'
          : q.unitId === 2
          ? 'drg. Yeyeh Nurwanti'
          : 'Dokter Klinik';
      if (q.unitId) doctorsSet.add(docName);

      let outcome: NormalizedVisitEvent['outcome'] = 'scheduled';
      if (
        q.status === 'arrived' ||
        q.status === 'called' ||
        q.status === 'in_treatment' ||
        q.status === 'done'
      ) {
        outcome = 'attended';
      } else if (q.status === 'skipped' || q.status === 'cancelled') {
        outcome = 'missed';
      }

      events.push({
        id: q.id,
        date: todayStr,
        session: q.session,
        serviceName: q.service?.name || 'Pemeriksaan Gigi',
        doctorName: docName,
        patientId: q.patientId,
        outcome,
        isReturning: (q.visitCount || 1) > 1,
      });
    }

    // 3. Pending / Upcoming Appointments
    for (const app of appointments) {
      const appDate = app.date || todayStr;
      events.push({
        id: app.id,
        date: appDate,
        session: app.requestedSession || 'B',
        serviceName: app.service?.name || 'Konsultasi Gigi',
        doctorName: 'Dokter Klinik',
        patientId: app.id,
        outcome: 'scheduled',
        isReturning: !!app.isReturning || (app.visitCount || 1) > 1,
      });
    }

    return {
      allEvents: events,
      doctorOptions: Array.from(doctorsSet).sort(),
    };
  }, [patients, queue, appointments, todayStr]);

  // Apply session & doctor filters
  const filteredEvents = useMemo(() => {
    return allEvents.filter((ev) => {
      if (sessionFilter !== 'ALL' && ev.session !== sessionFilter) return false;
      if (doctorFilter !== 'ALL' && ev.doctorName !== doctorFilter) return false;
      return true;
    });
  }, [allEvents, sessionFilter, doctorFilter]);

  // Daily chart series (last 14 or 30 days)
  const dailyChartData = useMemo<VisitSeriesPoint[]>(() => {
    const days: string[] = [];
    for (let i = dailyRange - 1; i >= 0; i--) {
      days.push(shiftWibDate(todayStr, -i));
    }

    return days.map((dateStr) => {
      const dayEvents = filteredEvents.filter((e) => e.date === dateStr);
      const hadir = dayEvents.filter((e) => e.outcome === 'attended').length;
      const terjadwal = dayEvents.filter((e) => e.outcome === 'scheduled').length;
      const batal = dayEvents.filter((e) => e.outcome === 'missed').length;
      const baru = dayEvents.filter((e) => e.outcome === 'attended' && !e.isReturning).length;
      const kontrol = dayEvents.filter((e) => e.outcome === 'attended' && e.isReturning).length;

      return {
        periodKey: dateStr,
        label: formatShortDayLabel(dateStr),
        hadir,
        terjadwal,
        batal,
        totalKunjungan: hadir + terjadwal,
        baru,
        kontrol,
      };
    });
  }, [filteredEvents, dailyRange, todayStr]);

  // Monthly chart series (last 6 or 12 months)
  const monthlyChartData = useMemo<VisitSeriesPoint[]>(() => {
    const [nowYearStr, nowMonthStr] = todayStr.split('-');
    const nowYear = parseInt(nowYearStr, 10);
    const nowMonth = parseInt(nowMonthStr, 10); // 1-12

    const months: string[] = [];
    for (let i = monthlyRange - 1; i >= 0; i--) {
      const dt = new Date(Date.UTC(nowYear, nowMonth - 1 - i, 15));
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      months.push(`${y}-${m}`);
    }

    return months.map((monthKey) => {
      const monthEvents = filteredEvents.filter((e) => e.date.startsWith(monthKey));
      const hadir = monthEvents.filter((e) => e.outcome === 'attended').length;
      const terjadwal = monthEvents.filter((e) => e.outcome === 'scheduled').length;
      const batal = monthEvents.filter((e) => e.outcome === 'missed').length;
      const baru = monthEvents.filter((e) => e.outcome === 'attended' && !e.isReturning).length;
      const kontrol = monthEvents.filter((e) => e.outcome === 'attended' && e.isReturning).length;

      return {
        periodKey: monthKey,
        label: formatMonthLabel(monthKey),
        hadir,
        terjadwal,
        batal,
        totalKunjungan: hadir + terjadwal,
        baru,
        kontrol,
      };
    });
  }, [filteredEvents, monthlyRange, todayStr]);

  const activeSeries: VisitSeriesPoint[] =
    granularity === 'daily' ? dailyChartData : monthlyChartData;

  // Period events for KPIs, session breakdown, and top services
  const periodEvents = useMemo(() => {
    if (granularity === 'daily') {
      const minDate = dailyChartData[0]?.periodKey || todayStr;
      const maxDate = dailyChartData[dailyChartData.length - 1]?.periodKey || todayStr;
      return filteredEvents.filter((e) => e.date >= minDate && e.date <= maxDate);
    }
    const monthKeys = new Set(monthlyChartData.map((m) => m.periodKey));
    return filteredEvents.filter((e) => monthKeys.has(e.date.slice(0, 7)));
  }, [filteredEvents, granularity, dailyChartData, monthlyChartData, todayStr]);

  const kpis = useMemo(() => {
    const attendedList = periodEvents.filter((e) => e.outcome === 'attended');
    const scheduledList = periodEvents.filter((e) => e.outcome === 'scheduled');
    const missedList = periodEvents.filter((e) => e.outcome === 'missed');

    const totalAttended = attendedList.length;
    const totalMissed = missedList.length;
    const totalProcessed = totalAttended + totalMissed;
    const attendanceRate =
      totalProcessed > 0 ? Math.round((totalAttended / totalProcessed) * 100) : 100;

    const returningCount = attendedList.filter((e) => e.isReturning).length;
    const newPatientCount = totalAttended - returningCount;
    const retentionRate =
      totalAttended > 0 ? Math.round((returningCount / totalAttended) * 100) : 0;

    const bucketCount = activeSeries.length || 1;
    const avgPerBucket = Number((totalAttended / bucketCount).toFixed(1));

    const peakBucket = activeSeries.reduce(
      (best, cur) => (cur.hadir > best.hadir ? cur : best),
      { label: '-', hadir: 0 }
    );

    return {
      totalAttended,
      totalScheduled: scheduledList.length,
      totalMissed,
      attendanceRate,
      returningCount,
      newPatientCount,
      retentionRate,
      avgPerBucket,
      peakBucket,
    };
  }, [periodEvents, activeSeries]);

  // Session breakdown in selected period
  const sessionStats = useMemo(() => {
    const counts = {
      A: periodEvents.filter((e) => e.session === 'A' && e.outcome !== 'missed').length,
      B: periodEvents.filter((e) => e.session === 'B' && e.outcome !== 'missed').length,
      C: periodEvents.filter((e) => e.session === 'C' && e.outcome !== 'missed').length,
    };
    return [
      { session: 'Sesi A (Pagi)', total: counts.A, color: '#0d9488' },
      { session: 'Sesi B (Siang-Sore)', total: counts.B, color: '#0284c7' },
      { session: 'Sesi C (Malam)', total: counts.C, color: '#6366f1' },
    ];
  }, [periodEvents]);

  // Top dental services in selected period
  const topServices = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of periodEvents) {
      if (ev.outcome === 'missed') continue;
      map.set(ev.serviceName, (map.get(ev.serviceName) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [periodEvents]);

  return (
    <div className="space-y-4 w-full min-w-0">
      {/* Control Toolbar: Harian vs Bulanan, Rentang Waktu, Filter Sesi & Dokter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/80 border border-slate-200/80 rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Granularity Switcher */}
          <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">
            <button
              type="button"
              onClick={() => setGranularity('daily')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                granularity === 'daily'
                  ? 'bg-teal-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Statistik Harian</span>
            </button>
            <button
              type="button"
              onClick={() => setGranularity('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                granularity === 'monthly'
                  ? 'bg-teal-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span>Statistik Bulanan</span>
            </button>
          </div>

          {/* Sub-range Selector */}
          <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200 text-[11px]">
            {granularity === 'daily' ? (
              <>
                <button
                  type="button"
                  onClick={() => setDailyRange(14)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                    dailyRange === 14
                      ? 'bg-teal-50 text-teal-800 border border-teal-200'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  14 Hari Terakhir
                </button>
                <button
                  type="button"
                  onClick={() => setDailyRange(30)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                    dailyRange === 30
                      ? 'bg-teal-50 text-teal-800 border border-teal-200'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  30 Hari Terakhir
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setMonthlyRange(6)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                    monthlyRange === 6
                      ? 'bg-teal-50 text-teal-800 border border-teal-200'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  6 Bulan Terakhir
                </button>
                <button
                  type="button"
                  onClick={() => setMonthlyRange(12)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                    monthlyRange === 12
                      ? 'bg-teal-50 text-teal-800 border border-teal-200'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  12 Bulan Terakhir
                </button>
              </>
            )}
          </div>
        </div>

        {/* Session & Doctor Filters */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 font-semibold flex items-center gap-1">
            <Filter className="w-3.5 h-3.5 text-teal-600" />
            <span>Filter:</span>
          </span>
          <select
            aria-label="Filter sesi kunjungan"
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value as 'ALL' | SessionCode)}
            className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Semua Sesi (A, B, C)</option>
            <option value="A">Sesi A (Pagi)</option>
            <option value="B">Sesi B (Siang-Sore)</option>
            <option value="C">Sesi C (Malam)</option>
          </select>

          <select
            aria-label="Filter dokter pemeriksa"
            value={doctorFilter}
            onChange={(e) => setDoctorFilter(e.target.value)}
            className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Semua Dokter</option>
            {doctorOptions.map((doc) => (
              <option key={doc} value={doc}>
                {doc}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl border border-slate-200/90 bg-white shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Kunjungan Hadir
            </span>
            <UserCheck className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 font-mono">
            {kpis.totalAttended} <span className="text-xs font-semibold text-slate-500 font-sans">Kunjungan</span>
          </p>
          <p className="text-[11px] text-slate-500">
            +{kpis.totalScheduled} masih terjadwal dalam periode ini
          </p>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200/90 bg-white shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Tingkat Kehadiran
            </span>
            <Activity className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-emerald-700 font-mono">
            {kpis.attendanceRate}%
          </p>
          <p className="text-[11px] text-slate-500">
            {kpis.totalMissed > 0
              ? `${kpis.totalMissed} kunjungan batal/terlewat`
              : 'Belum ada pasien batal / no-show'}
          </p>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200/90 bg-white shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Rata-Rata {granularity === 'daily' ? 'Harian' : 'Bulanan'}
            </span>
            <TrendingUp className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 font-mono">
            {kpis.avgPerBucket}{' '}
            <span className="text-xs font-semibold text-slate-500 font-sans">
              /{granularity === 'daily' ? 'hari' : 'bulan'}
            </span>
          </p>
          <p className="text-[11px] text-slate-500">
            Puncak: <strong className="text-slate-700">{kpis.peakBucket.label}</strong> ({kpis.peakBucket.hadir} hadir)
          </p>
        </div>

        <div className="p-3.5 rounded-xl border border-slate-200/90 bg-white shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Pasien Kontrol Ulang
            </span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-black text-indigo-700 font-mono">
            {kpis.retentionRate}%
          </p>
          <p className="text-[11px] text-slate-500">
            {kpis.newPatientCount} baru · {kpis.returningCount} kontrol ulang
          </p>
        </div>
      </div>

      {/* Main Recharts Visualization: Tren Kunjungan & Kehadiran (Harian / Bulanan) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-3 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-teal-600" />
              <span>
                {granularity === 'daily'
                  ? `Grafik Tren Kehadiran & Kunjungan Harian (${dailyRange} Hari Terakhir)`
                  : `Grafik Tren Kehadiran & Kunjungan Bulanan (${monthlyRange} Bulan Terakhir)`}
              </span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Perbandingan pasien hadir/selesai, jadwal menunggu, dan pasien batal/tidak hadir beserta garis tren kumulatif
            </p>
          </div>
          <span className="text-[10px] font-bold text-teal-800 bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-lg self-start sm:self-auto">
            Zona Waktu: WIB
          </span>
        </div>

        <div className={`w-full min-w-0 ${compact ? 'h-[230px]' : 'h-[280px]'}`}>
          <ResponsiveContainer width="100%" height={compact ? 230 : 280}>
            <ComposedChart data={activeSeries} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                interval={granularity === 'daily' && dailyRange === 30 ? 2 : 0}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 10, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '0.75rem',
                  color: '#fff',
                  fontSize: '11px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
              <Bar
                dataKey="hadir"
                name="Hadir / Selesai"
                stackId="visit"
                fill="#0d9488"
                radius={[0, 0, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="terjadwal"
                name="Terjadwal"
                stackId="visit"
                fill="#0284c7"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="batal"
                name="Batal / Terlewat"
                fill="#f43f5e"
                radius={[4, 4, 0, 0]}
                maxBarSize={20}
              />
              <Line
                type="monotone"
                dataKey="totalKunjungan"
                name="Garis Tren Kunjungan"
                stroke="#f59e0b"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#f59e0b' }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bottom 2-Column Analytical Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
        {/* Left: Pasien Baru vs Kontrol Ulang (AreaChart) */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-3 min-w-0">
          <div className="border-b border-slate-100 pb-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-teal-600" />
              <span>Tren Pasien Baru vs Kontrol Ulang</span>
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Membantu dokter memantau pertumbuhan pasien baru & retensi kontrol berkala
            </p>
          </div>

          <div className="w-full h-[190px] min-w-0">
            <ResponsiveContainer width="100%" height={190}>
              <AreaChart data={activeSeries} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradKontrol" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="gradBaru" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284c7" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  interval={granularity === 'daily' && dailyRange === 30 ? 3 : 0}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.75rem',
                    color: '#fff',
                    fontSize: '11px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="kontrol"
                  name="Pasien Kontrol Ulang"
                  stroke="#0d9488"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#gradKontrol)"
                />
                <Area
                  type="monotone"
                  dataKey="baru"
                  name="Pasien Baru"
                  stroke="#0284c7"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#gradBaru)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Sebaran Sesi Praktek & Tindakan Terbanyak */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-3 min-w-0">
          <div className="border-b border-slate-100 pb-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-teal-600" />
              <span>Beban Kunjungan per Sesi & Layanan Teratas</span>
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Distribusi waktu kedatangan pasien dan prosedur klinis terbanyak
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div className="w-full h-[180px] min-w-0">
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={sessionStats} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <XAxis
                    dataKey="session"
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '0.5rem',
                      color: '#fff',
                      fontSize: '11px',
                    }}
                    formatter={(val: unknown) => [`${Number(val) || 0} Kunjungan`, 'Jumlah']}
                  />
                  <Bar dataKey="total" radius={[6, 6, 0, 0]} maxBarSize={36}>
                    {sessionStats.map((entry, idx) => (
                      <Cell key={`sess-${idx}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2 text-xs">
              <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-teal-600" />
                <span>Layanan Terbanyak</span>
              </div>
              {topServices.length > 0 ? (
                <div className="space-y-1.5">
                  {topServices.map((svc, idx) => (
                    <div
                      key={svc.name}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200/70"
                    >
                      <span className="truncate text-[11px] font-semibold text-slate-800">
                        {idx + 1}. {svc.name}
                      </span>
                      <span className="font-mono font-bold text-[11px] text-teal-700 shrink-0">
                        {svc.count}x
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-400">
                  Belum ada catatan kunjungan pada periode yang dipilih. Data akan terisi otomatis seiring pasien dilayani.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
