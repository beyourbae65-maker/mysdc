import {
  Appointment,
  ClinicConfig,
  PatientDetail,
  QueueItem,
  SessionCode,
  WhatsAppNotificationLog,
  WhatsAppReminderConfig,
} from '../api/types';
import { getSessionDetail, getWibNowInfo, parseTimeToMinutes } from './schedule';

export const DEFAULT_WA_TEMPLATE =
  'Halo Kak *{nama}* 👋\n\nIni adalah pengingat otomatis dari *{klinik}*.\nJadwal janji temu pemeriksaan gigi Kakak untuk layanan *{layanan}* akan dimulai sekitar *1 jam lagi* (pukul *{jam} WIB*, {sesi}).\n\nMohon datang 10–15 menit lebih awal. Jika berhalangan hadir atau ingin ubah jadwal, silakan balas pesan ini ya Kak. Terima kasih! 🦷✨';

export function getDefaultWhatsAppConfig(): WhatsAppReminderConfig {
  return {
    enabled: false,
    leadTimeMinutes: 60,
    provider: 'n8n_webhook',
    endpointUrl: '',
    apiToken: '',
    senderPhone: '',
    messageTemplate: DEFAULT_WA_TEMPLATE,
  };
}

export function normalizeIndoPhone(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function renderWhatsAppTemplate(
  template: string,
  vars: {
    nama: string;
    klinik: string;
    layanan: string;
    jam: string;
    sesi: string;
    tanggal: string;
    antrean?: string;
  }
): string {
  return (template || DEFAULT_WA_TEMPLATE)
    .replace(/\{nama\}/gi, vars.nama)
    .replace(/\{klinik\}/gi, vars.klinik)
    .replace(/\{layanan\}/gi, vars.layanan)
    .replace(/\{jam\}/gi, vars.jam)
    .replace(/\{sesi\}/gi, vars.sesi)
    .replace(/\{tanggal\}/gi, vars.tanggal)
    .replace(/\{antrean\}/gi, vars.antrean || '-');
}

export interface ReminderCandidate {
  targetId: string;
  targetType: 'appointment' | 'queue';
  patientName: string;
  phone: string;
  normalizedPhone: string;
  serviceName: string;
  session: SessionCode;
  sessionLabel: string;
  queueNo?: string;
  date: string;
  arrivalTimeHHMM: string;
  minutesRemaining: number;
  status: 'sent' | 'due' | 'upcoming' | 'passed' | 'no_phone';
  reminderSentAt?: string | null;
  renderedMessage: string;
}

export function evaluateArrivalWindow(params: {
  config: ClinicConfig;
  dateStr: string;
  session: SessionCode;
  estCallAt?: string | null;
  leadTimeMinutes?: number;
}) {
  const { config, dateStr, session, estCallAt, leadTimeMinutes = 60 } = params;
  const nowInfo = getWibNowInfo();
  const sessInfo = getSessionDetail(config, session, dateStr);

  // Use estCallAt if provided for queue items; otherwise use session start time for appointments
  const cleanedEst = estCallAt ? estCallAt.replace(/\s*WIB/i, '').trim() : '';
  const arrivalHHMM = /^\d{2}:\d{2}/.test(cleanedEst) ? cleanedEst.slice(0, 5) : sessInfo.startsAt;
  const arrivalMinutes = parseTimeToMinutes(arrivalHHMM);

  let minutesRemaining = 9999;
  if (dateStr === nowInfo.dateStr) {
    minutesRemaining = arrivalMinutes - nowInfo.currentMinutes;
  } else {
    const targetMs = new Date(`${dateStr}T${arrivalHHMM}:00+07:00`).getTime();
    const nowMs = Date.now();
    minutesRemaining = Math.round((targetMs - nowMs) / 60000);
  }

  const dueNow = minutesRemaining > 0 && minutesRemaining <= leadTimeMinutes;
  const isPassed = minutesRemaining <= 0;

  return {
    arrivalHHMM,
    sessInfo,
    minutesRemaining,
    dueNow,
    isPassed,
  };
}

export function buildReminderCandidates(
  config: ClinicConfig,
  appointments: Appointment[],
  queue: QueueItem[],
  patients: { id: string; phone: string | null }[],
  logs: WhatsAppNotificationLog[]
): ReminderCandidate[] {
  const waCfg = config.whatsappReminder || getDefaultWhatsAppConfig();
  const leadMin = waCfg.leadTimeMinutes || 60;
  const clinicName = config.profile?.name || 'Praktek Mandiri Dokter Gigi MYDSC';
  const nowInfo = getWibNowInfo();
  const list: ReminderCandidate[] = [];

  // 1. Scheduled queue items (belum hadir di klinik)
  for (const q of queue) {
    if (q.status !== 'scheduled') continue;
    const pat = patients.find((p) => p.id === q.patientId);
    const phone = pat?.phone || '';
    const norm = normalizeIndoPhone(phone);

    const win = evaluateArrivalWindow({
      config,
      dateStr: nowInfo.dateStr,
      session: q.session,
      estCallAt: q.estCallAt,
      leadTimeMinutes: leadMin,
    });

    const sentLog = logs.find(
      (l) => l.targetId === q.id && l.status === 'sent' && l.date === nowInfo.dateStr
    );
    const alreadySent = Boolean(q.reminderSentAt || sentLog);

    let status: ReminderCandidate['status'] = 'upcoming';
    if (!norm) status = 'no_phone';
    else if (alreadySent) status = 'sent';
    else if (win.dueNow) status = 'due';
    else if (win.isPassed) status = 'passed';

    list.push({
      targetId: q.id,
      targetType: 'queue',
      patientName: q.patientName,
      phone,
      normalizedPhone: norm,
      serviceName: q.service.name,
      session: q.session,
      sessionLabel: win.sessInfo.name,
      queueNo: q.queueNo,
      date: nowInfo.dateStr,
      arrivalTimeHHMM: win.arrivalHHMM,
      minutesRemaining: win.minutesRemaining,
      status,
      reminderSentAt: q.reminderSentAt || sentLog?.sentAt || null,
      renderedMessage: renderWhatsAppTemplate(waCfg.messageTemplate, {
        nama: q.patientName,
        klinik: clinicName,
        layanan: q.service.name,
        jam: win.arrivalHHMM,
        sesi: win.sessInfo.name,
        tanggal: nowInfo.dateStr,
        antrean: q.queueNo,
      }),
    });
  }

  // 2. Pending Appointments (janji temu terdaftar)
  for (const app of appointments) {
    const phone = app.phone || '';
    const norm = normalizeIndoPhone(phone);
    const targetDate = app.date || nowInfo.dateStr;

    const win = evaluateArrivalWindow({
      config,
      dateStr: targetDate,
      session: app.requestedSession,
      leadTimeMinutes: leadMin,
    });

    const sentLog = logs.find(
      (l) => l.targetId === app.id && l.status === 'sent' && l.date === targetDate
    );
    const alreadySent = Boolean(app.reminderSentAt || sentLog);

    let status: ReminderCandidate['status'] = 'upcoming';
    if (!norm) status = 'no_phone';
    else if (alreadySent) status = 'sent';
    else if (win.dueNow) status = 'due';
    else if (win.isPassed) status = 'passed';

    list.push({
      targetId: app.id,
      targetType: 'appointment',
      patientName: app.patientName,
      phone,
      normalizedPhone: norm,
      serviceName: app.service.name,
      session: app.requestedSession,
      sessionLabel: win.sessInfo.name,
      date: targetDate,
      arrivalTimeHHMM: win.arrivalHHMM,
      minutesRemaining: win.minutesRemaining,
      status,
      reminderSentAt: app.reminderSentAt || sentLog?.sentAt || null,
      renderedMessage: renderWhatsAppTemplate(waCfg.messageTemplate, {
        nama: app.patientName,
        klinik: clinicName,
        layanan: app.service.name,
        jam: win.arrivalHHMM,
        sesi: win.sessInfo.name,
        tanggal: targetDate,
        antrean: '-',
      }),
    });
  }

  // Sort: due first, then upcoming ascending by minutesRemaining
  return list.sort((a, b) => {
    const order = { due: 0, upcoming: 1, sent: 2, passed: 3, no_phone: 4 };
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    return a.minutesRemaining - b.minutesRemaining;
  });
}
