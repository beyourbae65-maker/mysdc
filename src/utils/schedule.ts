import { ClinicConfig, QueueItem, SessionCode } from '../api/types';

const DAY_KEYS = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'] as const;

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = (hhmm || '09:00').split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h) || isNaN(m)) return 9 * 60;
  return h * 60 + m;
}

export function minutesToHHMM(totalMinutes: number): string {
  const normalized = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getWibNowInfo(refDate: Date = new Date()): {
  dateStr: string;
  dayKey: string;
  isWeekend: boolean;
  currentMinutes: number;
} {
  // Convert to Asia/Jakarta (WIB, UTC+7)
  const wibFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = wibFormatter.formatToParts(refDate);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  let hour = parseInt(get('hour'), 10);
  if (hour === 24) hour = 0;
  const minute = parseInt(get('minute'), 10);

  const dateStr = `${year}-${month}-${day}`;
  const wibDate = new Date(`${dateStr}T12:00:00+07:00`);
  const dayIndex = wibDate.getUTCDay(); // safe noon UTC check -> exact day
  const dayKey = DAY_KEYS[dayIndex] || 'senin';
  const isWeekend = dayIndex === 0 || dayIndex === 6;

  return {
    dateStr,
    dayKey,
    isWeekend,
    currentMinutes: hour * 60 + minute,
  };
}

export function getSessionsForDate(config: ClinicConfig, dateStr?: string) {
  let isWeekend = false;
  let dayKey = 'senin';

  if (dateStr) {
    const d = new Date(`${dateStr}T12:00:00+07:00`);
    const dayIdx = d.getUTCDay();
    dayKey = DAY_KEYS[dayIdx] || 'senin';
    isWeekend = dayIdx === 0 || dayIdx === 6;
  } else {
    const nowInfo = getWibNowInfo();
    isWeekend = nowInfo.isWeekend;
    dayKey = nowInfo.dayKey;
  }

  const sessions = isWeekend ? config.sessionsWeekend : config.sessionsWeekday;
  const activeUnits = Math.max(1, config.activeUnitsPerDay?.[dayKey] || 1);

  return { sessions, isWeekend, dayKey, activeUnits };
}

export function getSessionDetail(
  config: ClinicConfig,
  sessionCode: SessionCode,
  dateStr?: string
): { session: SessionCode; name: string; startsAt: string; endsAt: string } {
  const { sessions } = getSessionsForDate(config, dateStr);
  const found =
    sessions.find((s) => s.session === sessionCode) ||
    config.sessionsWeekday.find((s) => s.session === sessionCode) ||
    sessions[0] ||
    { session: sessionCode, name: `Sesi ${sessionCode}`, startsAt: '13:00', endsAt: '17:00' };
  return found;
}

export function detectActiveSession(config: ClinicConfig): {
  session: SessionCode;
  name: string;
  startsAt: string;
  endsAt: string;
  isOpenNow: boolean;
  isAllClosedToday: boolean;
} {
  const { dateStr, currentMinutes } = getWibNowInfo();
  const { sessions } = getSessionsForDate(config, dateStr);
  const bufferMin = Math.max(0, config.bufferEndSessionMin || 0);

  if (!sessions || sessions.length === 0) {
    return {
      session: 'B',
      name: 'Sesi Siang-Sore (B)',
      startsAt: '13:00',
      endsAt: '17:00',
      isOpenNow: true,
      isAllClosedToday: false,
    };
  }

  // 1. Check if currently inside an open session window (with buffer before closing)
  for (const s of sessions) {
    const startMin = parseTimeToMinutes(s.startsAt);
    const endMin = parseTimeToMinutes(s.endsAt);
    const effectiveEnd = Math.max(startMin, endMin - bufferMin);
    if (currentMinutes >= startMin && currentMinutes <= effectiveEnd) {
      return {
        ...s,
        isOpenNow: true,
        isAllClosedToday: false,
      };
    }
  }

  // 2. Check if before or between sessions -> pick the next upcoming session
  for (const s of sessions) {
    const endMin = parseTimeToMinutes(s.endsAt);
    const effectiveEnd = Math.max(parseTimeToMinutes(s.startsAt), endMin - bufferMin);
    if (currentMinutes < effectiveEnd) {
      return {
        ...s,
        isOpenNow: false,
        isAllClosedToday: false,
      };
    }
  }

  // 3. Past all closing hours today -> return last session marked closed
  const last = sessions[sessions.length - 1];
  return {
    ...last,
    isOpenNow: false,
    isAllClosedToday: true,
  };
}

export function calculateEstimatedCallTime(params: {
  config: ClinicConfig;
  queue: QueueItem[];
  targetSession: SessionCode;
  serviceDurationMin?: number;
  dateStr?: string;
}): {
  estCallAt: string;
  isOverflow: boolean;
  effectiveEndHHMM: string;
  sessionWindow: string;
} {
  const { config, queue, targetSession, dateStr } = params;
  const nowInfo = getWibNowInfo();
  const targetDate = dateStr || nowInfo.dateStr;
  const isToday = targetDate === nowInfo.dateStr;

  const { activeUnits } = getSessionsForDate(config, targetDate);
  const sessionInfo = getSessionDetail(config, targetSession, targetDate);

  const startMin = parseTimeToMinutes(sessionInfo.startsAt);
  const endMin = parseTimeToMinutes(sessionInfo.endsAt);
  const bufferMin = Math.max(0, config.bufferEndSessionMin || 0);
  const effectiveEndMin = Math.max(startMin, endMin - bufferMin);

  // Sum duration of active patients ahead in the target session
  const activeAhead = queue.filter(
    (q) =>
      q.session === targetSession &&
      (q.status === 'scheduled' ||
        q.status === 'arrived' ||
        q.status === 'called' ||
        q.status === 'in_treatment')
  );

  const totalAheadMinutes = activeAhead.reduce(
    (sum, q) => sum + (q.service?.durationMin || 15),
    0
  );

  const parallelWaitMinutes = Math.floor(totalAheadMinutes / Math.max(1, activeUnits));

  // If today and session has already started (and not yet closed), anchor from current WIB time
  let baseStartMin = startMin;
  if (isToday && nowInfo.currentMinutes > startMin && nowInfo.currentMinutes <= effectiveEndMin) {
    baseStartMin = nowInfo.currentMinutes;
  }

  const rawEstMin = baseStartMin + parallelWaitMinutes;
  const isOverflow = rawEstMin > effectiveEndMin;
  const clampedEstMin = Math.min(Math.max(rawEstMin, startMin), effectiveEndMin);

  return {
    estCallAt: minutesToHHMM(clampedEstMin),
    isOverflow,
    effectiveEndHHMM: minutesToHHMM(effectiveEndMin),
    sessionWindow: `${sessionInfo.startsAt} - ${sessionInfo.endsAt} WIB`,
  };
}

export function getSessionQuotaSummary(
  config: ClinicConfig,
  queue: QueueItem[],
  targetSession: SessionCode,
  dateStr?: string
) {
  const nowInfo = getWibNowInfo();
  const targetDate = dateStr || nowInfo.dateStr;
  const { activeUnits } = getSessionsForDate(config, targetDate);
  const sessionInfo = getSessionDetail(config, targetSession, targetDate);

  const startMin = parseTimeToMinutes(sessionInfo.startsAt);
  const endMin = parseTimeToMinutes(sessionInfo.endsAt);
  const bufferMin = Math.max(0, config.bufferEndSessionMin || 0);

  const rawDurationMin = Math.max(0, endMin - startMin);
  const effectiveMinutesPerUnit = Math.max(0, rawDurationMin - bufferMin);
  const totalUnitMinutes = effectiveMinutesPerUnit * activeUnits;

  const avgServiceMin =
    config.services.length > 0
      ? Math.max(
          10,
          Math.round(
            config.services.reduce((s, svc) => s + (svc.durationMin || 20), 0) /
              config.services.length
          )
        )
      : 20;

  const totalEstimatedSlots = Math.max(1, Math.floor(totalUnitMinutes / avgServiceMin));
  const walkInPercent = Math.min(100, Math.max(0, config.walkInQuotaPercent || 0));
  const walkInSlots = Math.round((totalEstimatedSlots * walkInPercent) / 100);
  const onlineSlots = Math.max(0, totalEstimatedSlots - walkInSlots);

  const sessionItems = queue.filter(
    (q) => q.session === targetSession && q.status !== 'cancelled'
  );
  const usedWalkIn = sessionItems.filter((q) => q.source === 'walkin').length;
  const usedOnline = sessionItems.filter((q) => q.source !== 'walkin').length;

  return {
    sessionInfo,
    activeUnits,
    rawDurationMin,
    effectiveMinutesPerUnit,
    effectiveEndHHMM: minutesToHHMM(Math.max(startMin, endMin - bufferMin)),
    totalUnitMinutes,
    avgServiceMin,
    totalEstimatedSlots,
    walkInPercent,
    walkInSlots,
    onlineSlots,
    usedWalkIn,
    usedOnline,
    remainingWalkInSlots: Math.max(0, walkInSlots - usedWalkIn),
    remainingOnlineSlots: Math.max(0, onlineSlots - usedOnline),
  };
}
