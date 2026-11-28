import {
  Appointment,
  AuthUser,
  AppUser,
  ClinicConfig,
  DisplayResponse,
  DisplayPayload,
  DisplayUnit,
  DisplaySettings,
  LoginResponse,
  PatientDetail,
  PatientSummary,
  QueueItem,
  Service,
  SessionAvailability,
  SessionCode,
  Unit,
  VisitNote,
  AccessLogEntry,
  Role,
  BillingInvoice,
  TreatmentPlanItem,
  InformedConsent,
  PrescriptionItem,
  DatabaseStats,
  WhatsAppNotificationLog,
  WhatsAppReminderConfig,
} from './types';
import {
  INITIAL_APPOINTMENTS,
  INITIAL_CONFIG,
  INITIAL_PATIENTS,
  INITIAL_QUEUE,
  INITIAL_SERVICES,
  INITIAL_UNITS,
  INITIAL_USERS,
  INITIAL_APP_USERS,
  DEFAULT_DISPLAY_SETTINGS,
  INITIAL_ACCESS_LOGS,
  INITIAL_INVOICES,
} from './mockData';
import {
  calculateEstimatedCallTime,
  detectActiveSession,
  getSessionsForDate,
  getWibNowInfo,
  parseTimeToMinutes,
} from '../utils/schedule';
import {
  buildReminderCandidates,
  getDefaultWhatsAppConfig,
  normalizeIndoPhone,
} from '../utils/whatsappReminder';

// Configuration
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
export const POLL_INTERVAL_MS = Number(import.meta.env.VITE_POLL_MS) || 3000;

const STORAGE_KEY = 'mydsc_mock_state_v1';

// In-memory session state (tokens never stored in localStorage/sessionStorage)
let inMemoryAuthToken: string | null = null;
let inMemoryAuthUser: AuthUser | null = null;
let inMemoryMockAdminPass: string | null = null;
const inMemoryMockPasswords = new Map<string, string>();
let onUnauthorizedCallback: (() => void) | null = null;

export function setClientAuthSession(token: string | null, user: AuthUser | null) {
  inMemoryAuthToken = token;
  inMemoryAuthUser = user;
}

export function setOnUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorizedCallback = handler;
}

interface MockState {
  queue: QueueItem[];
  units: Unit[];
  appointments: Appointment[];
  patients: PatientDetail[];
  config: ClinicConfig;
  displaySettings: DisplaySettings;
  appUsers: (AppUser & { pin: string })[];
  accessLogs: AccessLogEntry[];
  invoices: BillingInvoice[];
  whatsappLogs: WhatsAppNotificationLog[];
  lastCall: DisplayResponse['lastCall'];
}

function loadMockState(): MockState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Clean out any legacy demo patients if present
      if (parsed.patients?.some((p: { id: string }) => p.id === 'pat-1' || p.id === 'pat-2')) {
        parsed.patients = [];
        parsed.queue = [];
        parsed.appointments = [];
        parsed.invoices = [];
        parsed.whatsappLogs = [];
        parsed.lastCall = null;
      }

      if (!parsed.config?.profile) {
        parsed.config = {
          ...(parsed.config || INITIAL_CONFIG),
          profile: INITIAL_CONFIG.profile,
        };
      }
      if (!parsed.config?.whatsappReminder) {
        parsed.config = {
          ...(parsed.config || INITIAL_CONFIG),
          whatsappReminder: INITIAL_CONFIG.whatsappReminder || getDefaultWhatsAppConfig(),
        };
      }
      return {
        ...parsed,
        displaySettings: parsed.displaySettings || DEFAULT_DISPLAY_SETTINGS,
        appUsers: parsed.appUsers || INITIAL_APP_USERS,
        accessLogs: parsed.accessLogs || INITIAL_ACCESS_LOGS,
        invoices: parsed.invoices || INITIAL_INVOICES,
        whatsappLogs: parsed.whatsappLogs || [],
      };
    }
  } catch {
    // ignore
  }

  // 100% Clean Production State (Ready to Deploy)
  return {
    queue: [],
    units: INITIAL_UNITS.map((u) => ({ ...u, status: 'free', current: null })),
    appointments: [],
    patients: [],
    config: { ...INITIAL_CONFIG, offlineOnlyMode: true },
    displaySettings: DEFAULT_DISPLAY_SETTINGS,
    appUsers: INITIAL_APP_USERS,
    accessLogs: [],
    invoices: [],
    whatsappLogs: [],
    lastCall: null,
  };
}

let mockState: MockState = loadMockState();

function saveMockState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mockState));
  } catch {
    // ignore
  }
}

export function resetMockData() {
  localStorage.removeItem(STORAGE_KEY);
  mockState = {
    queue: [],
    units: INITIAL_UNITS.map((u) => ({ ...u, status: 'free', current: null })),
    appointments: [],
    patients: [],
    config: { ...INITIAL_CONFIG, offlineOnlyMode: true },
    displaySettings: DEFAULT_DISPLAY_SETTINGS,
    appUsers: INITIAL_APP_USERS,
    accessLogs: [],
    invoices: [],
    whatsappLogs: [],
    lastCall: null,
  };
  saveMockState();
}


export function isDemoDataActive(): boolean {
  if (!USE_MOCK) return false;
  return mockState.patients.some((p) => p.id === 'pat-1' || p.id === 'pat-2');
}

export async function resetToCleanProduction(): Promise<void> {
  if (!USE_MOCK) {
    await request('/database/clean-production', { method: 'POST' });
    return;
  }
  localStorage.removeItem(STORAGE_KEY);
  mockState = {
    queue: [],
    units: [
      { id: 1, name: 'Dental Unit 1', status: 'free', doctorName: 'drg. Miftah Nuralamsyah', current: null },
      { id: 2, name: 'Dental Unit 2', status: 'free', doctorName: 'drg. Yeyeh Nurwanti', current: null },
    ],
    appointments: [],
    patients: [],
    config: { ...INITIAL_CONFIG, offlineOnlyMode: true },
    displaySettings: DEFAULT_DISPLAY_SETTINGS,
    appUsers: INITIAL_APP_USERS,
    accessLogs: [],
    invoices: [],
    whatsappLogs: [],
    lastCall: null,
  };
  saveMockState();
}

export async function getDatabaseStats(): Promise<DatabaseStats> {
  if (!USE_MOCK) {
    return request<DatabaseStats>('/database/stats');
  }
  const raw = localStorage.getItem(STORAGE_KEY) || JSON.stringify(mockState);
  const bytes = new Blob([raw]).size;
  const visitsTotal = mockState.patients.reduce((acc, p) => acc + (p.visits?.length || 0), 0);
  return {
    storageBytes: bytes,
    storageKb: Number((bytes / 1024).toFixed(1)),
    patientsCount: mockState.patients.length,
    visitsCount: visitsTotal,
    invoicesCount: mockState.invoices.length,
    appointmentsCount: mockState.appointments.length,
    queueCount: mockState.queue.length,
    storageEngine: 'localstorage',
    lastUpdated: new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

export async function exportDatabaseBackup(): Promise<string> {
  if (!USE_MOCK) {
    try {
      const [patients, queue, appointments, invoices, config, displaySettings, accessLogs, users] = await Promise.all([
        api.getAllPatientDetails().catch(() => []),
        api.getQueue().catch(() => []),
        api.getAppointments().catch(() => []),
        api.getInvoices({ status: 'all' }).catch(() => []),
        api.getConfig().catch(() => null),
        api.getDisplaySettings().catch(() => null),
        api.getAccessLogs().catch(() => []),
        api.getAppUsers().catch(() => []),
      ]);

      const backupObj = {
        app: 'Praktek Mandiri Dokter Gigi MYDSC',
        version: '1.2.0',
        exportedAt: new Date().toISOString(),
        mode: 'online_api',
        summary: {
          totalPatients: Array.isArray(patients) ? patients.length : 0,
          totalQueue: Array.isArray(queue) ? queue.length : 0,
          totalAppointments: Array.isArray(appointments) ? appointments.length : 0,
          totalInvoices: Array.isArray(invoices) ? invoices.length : 0,
          totalAccessLogs: Array.isArray(accessLogs) ? accessLogs.length : 0,
        },
        database: {
          patients,
          queue,
          appointments,
          invoices,
          config,
          displaySettings,
          accessLogs,
          users,
        },
      };
      return JSON.stringify(backupObj, null, 2);
    } catch {
      // Fallback to local state if fetch fails
    }
  }

  const backupObj = {
    app: 'Praktek Mandiri Dokter Gigi MYDSC',
    version: '1.2.0',
    exportedAt: new Date().toISOString(),
    mode: 'offline_localstorage',
    summary: {
      totalPatients: mockState.patients?.length || 0,
      totalQueue: mockState.queue?.length || 0,
      totalAppointments: mockState.appointments?.length || 0,
      totalInvoices: mockState.invoices?.length || 0,
      totalAccessLogs: mockState.accessLogs?.length || 0,
    },
    database: mockState,
  };
  return JSON.stringify(backupObj, null, 2);
}

export async function importDatabaseBackup(jsonString: string): Promise<boolean> {
  try {
    const parsed = JSON.parse(jsonString);
    const db = parsed.database || parsed;
    if (!db.patients || !Array.isArray(db.patients)) {
      throw new Error('Format file cadangan tidak valid (struktur data pasien tidak ditemukan).');
    }
    if (!USE_MOCK) {
      await request('/database/restore', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      return true;
    }
    mockState = {
      ...mockState,
      ...db,
    };
    saveMockState();
    return true;
  } catch (err: unknown) {
    throw new Error(err instanceof Error ? err.message : 'Gagal memulihkan database.');
  }
}


function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    cache: 'no-store',
    credentials: 'include',
    headers,
  });

  if (!res.ok) {
    const errText = await res.text();
    let parsedMessage = errText || res.statusText;
    try {
      const parsed = JSON.parse(errText);
      if (parsed && typeof parsed.message === 'string') {
        parsedMessage = parsed.message;
      }
    } catch {
      // keep raw text
    }
    if (
      res.status === 401 &&
      path !== '/auth/login' &&
      path !== '/auth/claim-admin-password' &&
      path !== '/auth/me'
    ) {
      inMemoryAuthToken = null;
      inMemoryAuthUser = null;
      onUnauthorizedCallback?.();
    }
    throw new Error(parsedMessage);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json();
}

// -------------------------------------------------------------
// API CLIENT
// -------------------------------------------------------------
export const api = {
  // Auth
  async getAuthUsers(): Promise<AuthUser[]> {
    if (!USE_MOCK) {
      return request<AuthUser[]>('/auth/users');
    }
    return INITIAL_USERS.map((u) => ({
      id: u.id,
      name: u.name,
      title: u.title,
      roles: u.roles,
      unitId: u.unitId,
    }));
  },

  async getAuthStatus(): Promise<{ emailPasswordConfigured: boolean; adminClaimRequired: boolean }> {
    if (!USE_MOCK) {
      return request('/auth/status');
    }
    return {
      emailPasswordConfigured: Boolean(inMemoryMockAdminPass),
      adminClaimRequired: !inMemoryMockAdminPass,
    };
  },

  async getCurrentUser(): Promise<{ user: AuthUser } | null> {
    if (USE_MOCK) return null;
    try {
      return await request<{ user: AuthUser }>('/auth/me');
    } catch {
      return null;
    }
  },

  async pingHealth(): Promise<{ status: string; service: string; serverTime: string }> {
    if (USE_MOCK) {
      return {
        status: 'ok',
        service: 'Mode Offline Browser (VITE_USE_MOCK=true)',
        serverTime: new Date().toISOString(),
      };
    }
    return request<{ status: string; service: string; serverTime: string }>('/health');
  },

  async claimAdminPassword(password: string, identifier?: string): Promise<LoginResponse> {
    if (!USE_MOCK) {
      const cleanId = identifier?.trim();
      const payload = cleanId?.includes('@')
        ? { password, email: cleanId }
        : { password, username: cleanId };
      const res = await request<LoginResponse>('/auth/claim-admin-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setClientAuthSession(res.token, res.user);
      return res;
    }

    if (!password || password.length < 8) {
      throw new Error('Kata sandi Admin minimal 8 karakter.');
    }
    inMemoryMockAdminPass = password;
    const found =
      INITIAL_USERS.find((u) => u.roles.includes('super_admin') || u.roles.includes('admin')) ||
      INITIAL_USERS[0];
    inMemoryMockPasswords.set(found.id, password);
    const token = `mock-token-${found.id}-${Date.now()}`;
    const user: AuthUser = {
      id: found.id,
      name: found.name,
      username: found.username,
      email: found.email,
      title: found.title,
      roles: found.roles,
      unitId: found.unitId,
    };
    setClientAuthSession(token, user);
    return { token, user };
  },

  async login(payload: {
    doctorId?: string;
    userId?: string;
    pin?: string;
    username?: string;
    email?: string;
    password?: string;
  }): Promise<LoginResponse> {
    if (!USE_MOCK) {
      const res = await request<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setClientAuthSession(res.token, res.user);
      return res;
    }

    await new Promise((r) => setTimeout(r, 150));

    const targetId = payload.userId || payload.doctorId;

    // PIN Login for doctor, admin, or staff
    if (targetId && payload.pin) {
      const found = INITIAL_USERS.find(
        (u) => u.id === targetId && u.pin === payload.pin
      );
      if (!found) {
        throw new Error('PIN tidak cocok untuk pengguna ini.');
      }
      const token = `mock-token-${found.id}-${Date.now()}`;
      const user: AuthUser = {
        id: found.id,
        name: found.name,
        username: found.username,
        email: found.email,
        title: found.title,
        roles: found.roles,
        unitId: found.unitId,
      };
      setClientAuthSession(token, user);
      return { token, user };
    }

    // Username or Email + Password login (in-memory only in mock mode)
    const identifier = (payload.username || payload.email || '').trim().toLowerCase();
    if (identifier && payload.password) {
      const found =
        INITIAL_USERS.find(
          (u) =>
            (u.username && u.username.toLowerCase() === identifier) ||
            (u.email && u.email.toLowerCase() === identifier)
        ) ||
        (identifier === 'admin' || identifier === 'admin@dentalmysdc.web.id'
          ? INITIAL_USERS.find((u) => u.roles.includes('super_admin') || u.roles.includes('admin'))
          : undefined);

      const expectedPass = found
        ? inMemoryMockPasswords.get(found.id) ??
          (found.roles.includes('super_admin') || found.roles.includes('admin') ? inMemoryMockAdminPass : undefined)
        : undefined;

      if (!found || !expectedPass || payload.password !== expectedPass) {
        throw new Error('Username/email atau kata sandi tidak cocok.');
      }
      const token = `mock-token-${found.id}-${Date.now()}`;
      const user: AuthUser = {
        id: found.id,
        name: found.name,
        username: found.username,
        email: found.email,
        title: found.title,
        roles: found.roles,
        unitId: found.unitId,
      };
      setClientAuthSession(token, user);
      return { token, user };
    }

    throw new Error('Parameter login tidak lengkap.');
  },

  async logout(): Promise<void> {
    try {
      if (!USE_MOCK) {
        await request('/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore network error on logout
    } finally {
      setClientAuthSession(null, null);
    }
  },

  // Queue (Authenticated) & Public Sanitized Queue
  async getQueue(params?: { date?: string; session?: SessionCode }): Promise<QueueItem[]> {
    if (!USE_MOCK) {
      const q = new URLSearchParams();
      if (params?.date) q.set('date', params.date);
      if (params?.session) q.set('session', params.session);
      return request<QueueItem[]>(`/queue?${q.toString()}`);
    }

    let items = [...mockState.queue];
    if (params?.session) {
      items = items.filter((q) => q.session === params.session);
    }
    return items;
  },

  async getPublicQueue(params?: { session?: SessionCode }): Promise<QueueItem[]> {
    if (!USE_MOCK) {
      const q = new URLSearchParams();
      if (params?.session) q.set('session', params.session);
      return request<QueueItem[]>(`/public/queue?${q.toString()}`);
    }
    let items = [...mockState.queue];
    if (params?.session) {
      items = items.filter((q) => q.session === params.session);
    }
    return items;
  },

  async lookupPublicQueue(query: string): Promise<QueueItem[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    if (!USE_MOCK) {
      return request<QueueItem[]>(`/public/queue/lookup?q=${encodeURIComponent(trimmed)}`);
    }
    const qLower = trimmed.toLowerCase();
    const cleanNum = qLower.replace(/\D/g, '');
    return mockState.queue.filter((item) => {
      const matchesQueueNo = item.queueNo.toLowerCase() === qLower;
      const matchesName = qLower.length >= 2 && item.patientName.toLowerCase().includes(qLower);
      const pat = mockState.patients.find((p) => p.id === item.patientId);
      const patPhone = pat?.phone ? pat.phone.replace(/\D/g, '') : '';
      const matchesPhone = cleanNum.length >= 4 && patPhone.includes(cleanNum);
      return matchesQueueNo || matchesName || matchesPhone;
    });
  },

  // Units
  async getUnits(): Promise<Unit[]> {
    if (!USE_MOCK) {
      return request<Unit[]>('/units');
    }
    return [...mockState.units];
  },

  async getPublicUnits(): Promise<Unit[]> {
    if (!USE_MOCK) {
      return request<Unit[]>('/public/units');
    }
    return [...mockState.units];
  },

  async updateUnitStatus(id: 1 | 2, status: 'free' | 'break' | 'closed'): Promise<Unit> {
    if (!USE_MOCK) {
      return request<Unit>(`/units/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
    }

    const unit = mockState.units.find((u) => u.id === id);
    if (!unit) throw new Error('Unit tidak ditemukan');
    unit.status = status;
    if (status === 'break' || status === 'closed') {
      unit.current = null;
    }
    saveMockState();
    return { ...unit };
  },

  async callNext(unitId: 1 | 2): Promise<QueueItem | { empty: true }> {
    if (!USE_MOCK) {
      return request<QueueItem | { empty: true }>(`/units/${unitId}/call-next`, {
        method: 'POST',
      });
    }

    // Find next eligible patient: urgent first, then scheduled/arrived in order
    const pendingList = mockState.queue.filter(
      (q) => q.session === 'B' && (q.status === 'scheduled' || q.status === 'arrived')
    );

    if (pendingList.length === 0) {
      return { empty: true };
    }

    // Sort urgent first, then queueNo
    pendingList.sort((a, b) => {
      if (a.urgent && !b.urgent) return -1;
      if (!a.urgent && b.urgent) return 1;
      return a.queueNo.localeCompare(b.queueNo);
    });

    const nextPatient = pendingList[0];
    nextPatient.status = 'called';
    nextPatient.unitId = unitId;
    nextPatient.calledAt = new Date().toISOString();

    const unit = mockState.units.find((u) => u.id === unitId);
    if (unit) {
      unit.status = 'busy';
      unit.current = nextPatient;
    }

    mockState.lastCall = {
      queueNo: nextPatient.queueNo,
      unitId,
      at: new Date().toISOString(),
      recalled: false,
      patientName: nextPatient.patientName,
    };

    saveMockState();
    return { ...nextPatient };
  },

  async finishAndNext(
    unitId: 1 | 2,
    note?: Omit<VisitNote, 'visitId' | 'createdAt'>
  ): Promise<QueueItem | { empty: true }> {
    if (!USE_MOCK) {
      return request<QueueItem | { empty: true }>(`/units/${unitId}/finish-and-next`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      });
    }

    const unit = mockState.units.find((u) => u.id === unitId);
    if (unit && unit.current) {
      const currentPatient = mockState.queue.find((q) => q.id === unit.current?.id);
      if (currentPatient) {
        currentPatient.status = 'done';
        currentPatient.finishedAt = new Date().toISOString();

        if (note) {
          const patient = mockState.patients.find((p) => p.id === currentPatient.patientId);
          if (patient) {
            patient.visitCount += 1;
            patient.lastVisitAt = currentPatient.finishedAt;
            patient.visits.unshift({
              visitId: `v-${Date.now()}`,
              date: new Date().toISOString().slice(0, 10),
              session: currentPatient.session,
              service: currentPatient.service,
              note: {
                visitId: `v-${Date.now()}`,
                chiefComplaint: note.chiefComplaint,
                treatment: note.treatment,
                notes: note.notes,
                followUp: note.followUp,
                createdAt: new Date().toISOString(),
                teeth: note.teeth || [],
                doctorName: note.doctorName || unit.doctorName || 'drg. Miftah Nuralamsyah',
              },
            });
          }
        }

        // Auto-generate invoice draft for cashier
        const existingInv = mockState.invoices.find((i) => i.visitId === currentPatient.id);
        if (!existingInv) {
          const basePrice = currentPatient.service?.price || 150000;
          mockState.invoices.unshift({
            id: `inv-${Date.now().toString().slice(-5)}`,
            visitId: currentPatient.id,
            queueNo: currentPatient.queueNo,
            patientId: currentPatient.patientId,
            patientName: currentPatient.patientName,
            date: new Date().toISOString().slice(0, 10),
            session: currentPatient.session,
            serviceName: currentPatient.service.name,
            items: [
              {
                id: `bi-${Date.now()}`,
                name: currentPatient.service.name,
                category: 'treatment',
                price: basePrice,
                qty: 1,
              },
            ],
            subtotal: basePrice,
            discount: 0,
            total: basePrice,
            paidAmount: 0,
            changeAmount: 0,
            paymentMethod: 'cash',
            paymentStatus: 'unpaid',
            cashierName: 'Menunggu Kasir',
            notes: note?.treatment ? `Tindakan: ${note.treatment}` : undefined,
            createdAt: new Date().toISOString(),
          });
        }
      }
      unit.current = null;
    }

    saveMockState();
    return this.callNext(unitId);
  },

  // Visit Actions
  async arriveVisit(id: string): Promise<QueueItem> {
    if (!USE_MOCK) {
      return request<QueueItem>(`/visits/${id}/arrive`, { method: 'POST' });
    }

    const item = mockState.queue.find((q) => q.id === id);
    if (!item) throw new Error('Pasien tidak ditemukan');
    item.status = 'arrived';
    saveMockState();
    return { ...item };
  },

  async recallVisit(id: string): Promise<QueueItem> {
    if (!USE_MOCK) {
      return request<QueueItem>(`/visits/${id}/recall`, { method: 'POST' });
    }

    const item = mockState.queue.find((q) => q.id === id);
    if (!item) throw new Error('Pasien tidak ditemukan');
    item.status = 'called';
    item.calledAt = new Date().toISOString();

    if (item.unitId) {
      mockState.lastCall = {
        queueNo: item.queueNo,
        unitId: item.unitId,
        at: new Date().toISOString(),
        recalled: true,
        patientName: item.patientName,
      };
    }
    saveMockState();
    return { ...item };
  },

  async skipVisit(id: string): Promise<QueueItem> {
    if (!USE_MOCK) {
      return request<QueueItem>(`/visits/${id}/skip`, { method: 'POST' });
    }

    const item = mockState.queue.find((q) => q.id === id);
    if (!item) throw new Error('Pasien tidak ditemukan');
    item.status = 'skipped';
    if (item.unitId) {
      const unit = mockState.units.find((u) => u.id === item.unitId);
      if (unit && unit.current?.id === item.id) {
        unit.current = null;
        unit.status = 'free';
      }
    }
    saveMockState();
    return { ...item };
  },

  async startVisit(id: string): Promise<QueueItem> {
    if (!USE_MOCK) {
      return request<QueueItem>(`/visits/${id}/start`, { method: 'POST' });
    }

    const item = mockState.queue.find((q) => q.id === id);
    if (!item) throw new Error('Pasien tidak ditemukan');
    item.status = 'in_treatment';
    item.startedAt = new Date().toISOString();

    if (item.unitId) {
      const unit = mockState.units.find((u) => u.id === item.unitId);
      if (unit) {
        unit.status = 'busy';
        unit.current = item;
      }
    }
    saveMockState();
    return { ...item };
  },

  async finishVisit(
    id: string,
    note?: Omit<VisitNote, 'visitId' | 'createdAt'>
  ): Promise<QueueItem> {
    if (!USE_MOCK) {
      return request<QueueItem>(`/visits/${id}/finish`, {
        method: 'POST',
        body: JSON.stringify({ note }),
      });
    }

    const item = mockState.queue.find((q) => q.id === id);
    if (!item) throw new Error('Pasien tidak ditemukan');
    item.status = 'done';
    item.finishedAt = new Date().toISOString();

    if (item.unitId) {
      const unit = mockState.units.find((u) => u.id === item.unitId);
      if (unit && unit.current?.id === item.id) {
        unit.current = null;
        unit.status = 'free';
      }
    }

    if (note) {
      const patient = mockState.patients.find((p) => p.id === item.patientId);
      if (patient) {
        patient.visitCount += 1;
        patient.lastVisitAt = item.finishedAt;
        patient.visits.unshift({
          visitId: `v-${Date.now()}`,
          date: new Date().toISOString().slice(0, 10),
          session: item.session,
          service: item.service,
          note: {
            visitId: `v-${Date.now()}`,
            chiefComplaint: note.chiefComplaint,
            treatment: note.treatment,
            notes: note.notes,
            followUp: note.followUp,
            createdAt: new Date().toISOString(),
            teeth: note.teeth || [],
            doctorName: note.doctorName || 'drg. Miftah Nuralamsyah',
          },
        });
      }
    }

    // Auto-generate invoice draft for cashier
    const existingInv = mockState.invoices.find((i) => i.visitId === item.id);
    if (!existingInv) {
      const basePrice = item.service?.price || 150000;
      mockState.invoices.unshift({
        id: `inv-${Date.now().toString().slice(-5)}`,
        visitId: item.id,
        queueNo: item.queueNo,
        patientId: item.patientId,
        patientName: item.patientName,
        date: new Date().toISOString().slice(0, 10),
        session: item.session,
        serviceName: item.service.name,
        items: [
          {
            id: `bi-${Date.now()}`,
            name: item.service.name,
            category: 'treatment',
            price: basePrice,
            qty: 1,
          },
        ],
        subtotal: basePrice,
        discount: 0,
        total: basePrice,
        paidAmount: 0,
        changeAmount: 0,
        paymentMethod: 'cash',
        paymentStatus: 'unpaid',
        cashierName: 'Menunggu Kasir',
        notes: note?.treatment ? `Tindakan: ${note.treatment}` : undefined,
        createdAt: new Date().toISOString(),
      });
    }

    saveMockState();
    return { ...item };
  },

  async setUrgent(id: string, urgent: boolean): Promise<QueueItem> {
    if (!USE_MOCK) {
      return request<QueueItem>(`/visits/${id}/urgent`, {
        method: 'POST',
        body: JSON.stringify({ urgent }),
      });
    }

    const item = mockState.queue.find((q) => q.id === id);
    if (!item) throw new Error('Pasien tidak ditemukan');
    item.urgent = urgent;
    saveMockState();
    return { ...item };
  },

  async cancelVisit(id: string, reason?: string): Promise<QueueItem> {
    if (!USE_MOCK) {
      return request<QueueItem>(`/visits/${id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
    }

    const item = mockState.queue.find((q) => q.id === id);
    if (!item) throw new Error('Pasien tidak ditemukan');
    item.status = 'cancelled';
    if (item.unitId) {
      const unit = mockState.units.find((u) => u.id === item.unitId);
      if (unit && unit.current?.id === item.id) {
        unit.current = null;
        unit.status = 'free';
      }
    }
    saveMockState();
    return { ...item };
  },

  async addVisitNote(
    visitId: string,
    noteData: Omit<VisitNote, 'visitId' | 'createdAt'>
  ): Promise<VisitNote> {
    if (!USE_MOCK) {
      return request<VisitNote>(`/visits/${visitId}/note`, {
        method: 'POST',
        body: JSON.stringify(noteData),
      });
    }

    const item = mockState.queue.find((q) => q.id === visitId);
    const newNote: VisitNote = {
      visitId,
      chiefComplaint: noteData.chiefComplaint,
      treatment: noteData.treatment,
      notes: noteData.notes,
      followUp: noteData.followUp,
      createdAt: new Date().toISOString(),
      teeth: noteData.teeth || [],
      doctorName: noteData.doctorName || 'drg. Miftah Nuralamsyah',
    };

    if (item) {
      const patient = mockState.patients.find((p) => p.id === item.patientId);
      if (patient) {
        const existingVisit = patient.visits.find((v) => v.visitId === visitId);
        if (existingVisit) {
          existingVisit.note = newNote;
        } else {
          patient.visits.unshift({
            visitId,
            date: new Date().toISOString().slice(0, 10),
            session: item.session,
            service: item.service,
            note: newNote,
          });
        }
      }
    }

    saveMockState();
    return newNote;
  },

  // Appointments (Pending / Registrations)
  async getAppointments(params?: { status?: string }): Promise<Appointment[]> {
    if (!USE_MOCK) {
      const q = new URLSearchParams();
      if (params?.status) q.set('status', params.status);
      return request<Appointment[]>(`/appointments?${q.toString()}`);
    }
    return [...mockState.appointments];
  },

  async createAppointment(payload: {
    patientName: string;
    age: number;
    phone: string;
    serviceId: string;
    date: string;
    session: SessionCode;
  }): Promise<Appointment> {
    if (!USE_MOCK) {
      return request<Appointment>('/appointments', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const service =
      mockState.config.services.find((s) => s.id === payload.serviceId) ||
      INITIAL_SERVICES[0];

    const existingPatient = mockState.patients.find(
      (p) =>
        p.name.toLowerCase() === payload.patientName.toLowerCase() ||
        (payload.phone && p.phone && p.phone.replace(/\D/g, '') === payload.phone.replace(/\D/g, ''))
    );

    const newApp: Appointment = {
      id: `app-${Date.now()}`,
      patientName: payload.patientName,
      age: payload.age,
      phone: payload.phone,
      service,
      date: payload.date,
      requestedSession: payload.session,
      source: 'manual',
      isReturning: !!existingPatient,
      visitCount: existingPatient ? existingPatient.visitCount + 1 : 1,
      createdAt: new Date().toISOString(),
    };

    mockState.appointments.unshift(newApp);
    saveMockState();
    return newApp;
  },

  async confirmAppointment(id: string, session?: SessionCode): Promise<QueueItem> {
    if (!USE_MOCK) {
      return request<QueueItem>(`/appointments/${id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ session }),
      });
    }

    const appIndex = mockState.appointments.findIndex((a) => a.id === id);
    if (appIndex === -1) throw new Error('Pendaftaran tidak ditemukan');
    const app = mockState.appointments[appIndex];
    mockState.appointments.splice(appIndex, 1);

    const targetSession = session || app.requestedSession;
    const sessionCount = mockState.queue.filter((q) => q.session === targetSession).length + 1;
    const queueNo = `${targetSession}${String(sessionCount).padStart(2, '0')}`;

    let patient = mockState.patients.find(
      (p) => p.name.toLowerCase() === app.patientName.toLowerCase()
    );
    if (!patient) {
      const newPat: PatientDetail = {
        id: `pat-${Date.now()}`,
        name: app.patientName,
        age: app.age,
        phone: app.phone,
        visitCount: 1,
        lastVisitAt: null,
        allergies: null,
        medicalConditions: null,
        visits: [],
      };
      mockState.patients.push(newPat);
      patient = newPat;
    }

    const { estCallAt } = calculateEstimatedCallTime({
      config: mockState.config,
      queue: mockState.queue,
      targetSession,
      serviceDurationMin: app.service?.durationMin,
      dateStr: app.date,
    });

    const newQueueItem: QueueItem = {
      id: `q-${Date.now()}`,
      queueNo,
      session: targetSession,
      patientId: patient.id,
      patientName: app.patientName,
      age: app.age,
      service: app.service,
      status: 'scheduled',
      urgent: false,
      source: app.source,
      estCallAt,
      unitId: null,
      calledAt: null,
      startedAt: null,
      finishedAt: null,
      visitCount: app.visitCount,
    };

    mockState.queue.push(newQueueItem);
    saveMockState();
    return newQueueItem;
  },

  async offerAppointment(
    id: string,
    payload: { date: string; session: SessionCode; message?: string }
  ): Promise<Appointment> {
    if (!USE_MOCK) {
      return request<Appointment>(`/appointments/${id}/offer`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const app = mockState.appointments.find((a) => a.id === id);
    if (!app) throw new Error('Pendaftaran tidak ditemukan');
    app.date = payload.date;
    app.requestedSession = payload.session;
    saveMockState();
    return { ...app };
  },

  async rejectAppointment(id: string, reason: string): Promise<Appointment> {
    if (!USE_MOCK) {
      return request<Appointment>(`/appointments/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
    }

    const idx = mockState.appointments.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error('Pendaftaran tidak ditemukan');
    const [removed] = mockState.appointments.splice(idx, 1);
    saveMockState();
    return removed;
  },

  // Availability
  async getAvailability(date?: string): Promise<SessionAvailability[]> {
    if (!USE_MOCK) {
      const q = date ? `?date=${date}` : '';
      return request<SessionAvailability[]>(`/availability${q}`);
    }

    const { sessions, activeUnits } = getSessionsForDate(mockState.config, date);
    const bufferMin = Math.max(0, mockState.config.bufferEndSessionMin || 0);

    return sessions.map((s) => {
      const totalUnitMin = Math.max(
        0,
        (parseTimeToMinutes(s.endsAt) - parseTimeToMinutes(s.startsAt) - bufferMin) * activeUnits
      );
      const bookedMin = mockState.queue
        .filter((q) => q.session === s.session && q.status !== 'cancelled' && q.status !== 'done')
        .reduce((sum, q) => sum + (q.service?.durationMin || 20), 0);
      const remainingMin = Math.max(0, totalUnitMin - bookedMin);
      return {
        session: s.session,
        startsAt: s.startsAt,
        endsAt: s.endsAt,
        remainingMin,
        full: remainingMin < 10,
      };
    });
  },

  // Patients
  async getPatients(searchQuery?: string): Promise<PatientSummary[]> {
    if (!USE_MOCK) {
      const q = searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : '';
      return request<PatientSummary[]>(`/patients${q}`);
    }

    let list = mockState.patients.map((p) => ({
      id: p.id,
      name: p.name,
      age: p.age,
      phone: p.phone,
      visitCount: p.visitCount,
      lastVisitAt: p.lastVisitAt,
    }));

    if (searchQuery && searchQuery.trim()) {
      const term = searchQuery.toLowerCase().trim();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          (p.phone && p.phone.includes(term))
      );
    }
    return list;
  },

  async getAllPatientDetails(): Promise<PatientDetail[]> {
    if (!USE_MOCK) {
      return request<PatientDetail[]>('/patients?full=true');
    }
    return JSON.parse(JSON.stringify(mockState.patients));
  },

  async getPatientDetail(id: string): Promise<PatientDetail> {
    if (!USE_MOCK) {
      return request<PatientDetail>(`/patients/${id}`);
    }

    const patient = mockState.patients.find((p) => p.id === id);
    if (!patient) throw new Error('Pasien tidak ditemukan');

    // Role check for clinical notes redaction using in-memory session user
    let isStaffOnly = false;
    let currentUserName = 'Staf / Dokter';
    if (inMemoryAuthUser) {
      currentUserName = inMemoryAuthUser.name || currentUserName;
      const roles: Role[] = inMemoryAuthUser.roles || [];
      if (
        roles.includes('staff') &&
        !roles.includes('doctor') &&
        !roles.includes('admin') &&
        !roles.includes('super_admin')
      ) {
        isStaffOnly = true;
      }
    }

    // If staff only, completely redact clinical notes, allergies, and medical conditions
    if (isStaffOnly) {
      return {
        id: patient.id,
        name: patient.name,
        age: patient.age,
        phone: patient.phone,
        visitCount: patient.visitCount,
        lastVisitAt: patient.lastVisitAt,
        allergies: null,
        medicalConditions: null,
        visits: patient.visits.map((v) => ({
          visitId: v.visitId,
          date: v.date,
          session: v.session,
          service: v.service,
          note: null, // REDACTED FOR STAFF
        })),
      };
    }

    // If doctor or admin accesses medical records, record access log
    const logEntry: AccessLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      at: new Date().toISOString(),
      userName: currentUserName,
      action: 'view',
      patientId: patient.id,
      patientName: patient.name,
    };
    mockState.accessLogs.unshift(logEntry);
    if (mockState.accessLogs.length > 50) {
      mockState.accessLogs.pop();
    }
    saveMockState();

    return { ...patient };
  },

  async updatePatientDetail(id: string, payload: Partial<PatientSummary>): Promise<PatientDetail> {
    const patient = mockState.patients.find((p) => p.id === id);
    if (!patient) throw new Error('Pasien tidak ditemukan');
    if (payload.name) patient.name = payload.name;
    if (payload.age !== undefined) patient.age = payload.age;
    if (payload.phone !== undefined) patient.phone = payload.phone;
    saveMockState();
    return { ...patient };
  },

  async updatePatientMedical(
    id: string,
    payload: { allergies: string | null; medicalConditions: string | null }
  ): Promise<PatientDetail> {
    if (!USE_MOCK) {
      return request<PatientDetail>(`/patients/${id}/medical`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    }

    const patient = mockState.patients.find((p) => p.id === id);
    if (!patient) throw new Error('Pasien tidak ditemukan');
    patient.allergies = payload.allergies;
    patient.medicalConditions = payload.medicalConditions;
    saveMockState();
    await this.logAccess(patient.id, patient.name, 'update');
    return { ...patient };
  },

  // Config
  async getConfig(): Promise<ClinicConfig> {
    if (!USE_MOCK) {
      return request<ClinicConfig>('/config');
    }
    return { ...mockState.config };
  },

  async getPublicConfig(): Promise<ClinicConfig> {
    if (!USE_MOCK) {
      return request<ClinicConfig>('/public/config');
    }
    return { ...mockState.config };
  },

  async updateConfig(newConfig: ClinicConfig): Promise<ClinicConfig> {
    if (!USE_MOCK) {
      return request<ClinicConfig>('/config', {
        method: 'PUT',
        body: JSON.stringify(newConfig),
      });
    }
    mockState.config = newConfig;
    saveMockState();
    return { ...mockState.config };
  },

  // Display TV
  async getDisplay(key?: string): Promise<DisplayResponse> {
    if (!USE_MOCK) {
      const q = key ? `?key=${encodeURIComponent(key)}` : '';
      return request<DisplayResponse>(`/display${q}`);
    }

    // 3-5 next queue items across waiting queue
    const nextQueue = mockState.queue
      .filter((q) => q.status === 'scheduled' || q.status === 'arrived')
      .sort((a, b) => {
        if (a.urgent && !b.urgent) return -1;
        if (!a.urgent && b.urgent) return 1;
        return a.queueNo.localeCompare(b.queueNo);
      })
      .slice(0, 5);

    return {
      units: mockState.units,
      next: nextQueue,
      lastCall: mockState.lastCall,
      serverTime: new Date().toISOString(),
    };
  },

  // Walk-in / Online Booking
  async createWalkin(payload: {
    patientName: string;
    age: number;
    phone: string;
    serviceId: string;
    consent: boolean;
    hp_field?: string;
  }): Promise<{ queueNo: string; session: SessionCode; estCallAt: string }> {
    if (payload.hp_field) {
      // Honeypot spam hit
      throw new Error('Permintaan tidak valid.');
    }

    if (!USE_MOCK) {
      return request<{ queueNo: string; session: SessionCode; estCallAt: string }>(
        '/walkin',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
    }

    await new Promise((r) => setTimeout(r, 400));

    const nowInfo = getWibNowInfo();
    if (mockState.config.closedDates?.includes(nowInfo.dateStr)) {
      throw new Error('Mohon maaf, klinik sedang tutup pada tanggal hari ini.');
    }

    if ((mockState.config.walkInQuotaPercent ?? 30) <= 0) {
      throw new Error('Pendaftaran walk-in mandiri sedang ditutup sesuai kebijakan kuota klinik.');
    }

    const service =
      mockState.config.services.find((s) => s.id === payload.serviceId) ||
      INITIAL_SERVICES[0];

    const detected = detectActiveSession(mockState.config);
    const currentSession: SessionCode = detected.session;
    const sessionCount = mockState.queue.filter((q) => q.session === currentSession).length + 1;
    const queueNo = `${currentSession}${String(sessionCount).padStart(2, '0')}`;

    let patient = mockState.patients.find(
      (p) =>
        p.name.toLowerCase() === payload.patientName.toLowerCase() ||
        (payload.phone && p.phone && p.phone.replace(/\D/g, '') === payload.phone.replace(/\D/g, ''))
    );

    if (!patient) {
      const newPat: PatientDetail = {
        id: `pat-${Date.now()}`,
        name: payload.patientName,
        age: payload.age,
        phone: payload.phone,
        visitCount: 1,
        lastVisitAt: null,
        allergies: null,
        medicalConditions: null,
        visits: [],
      };
      mockState.patients.push(newPat);
      patient = newPat;
    }

    const { estCallAt } = calculateEstimatedCallTime({
      config: mockState.config,
      queue: mockState.queue,
      targetSession: currentSession,
      serviceDurationMin: service?.durationMin,
      dateStr: nowInfo.dateStr,
    });

    const newQueueItem: QueueItem = {
      id: `q-${Date.now()}`,
      queueNo,
      session: currentSession,
      patientId: patient.id,
      patientName: payload.patientName,
      age: payload.age,
      service,
      status: 'scheduled',
      urgent: false,
      source: 'walkin',
      estCallAt,
      unitId: null,
      calledAt: null,
      startedAt: null,
      finishedAt: null,
      visitCount: patient.visitCount,
    };

    mockState.queue.push(newQueueItem);
    saveMockState();

    return {
      queueNo,
      session: currentSession,
      estCallAt,
    };
  },

  // Display TV Payload (No patient names anywhere)
  async getDisplayPayload(key?: string): Promise<DisplayPayload> {
    if (!USE_MOCK) {
      const q = key ? `?key=${encodeURIComponent(key)}` : '';
      return request<DisplayPayload>(`/display${q}`);
    }

    const settings = mockState.displaySettings;
    const nextQueue = mockState.queue
      .filter((q) => q.status === 'scheduled' || q.status === 'arrived')
      .sort((a, b) => {
        if (a.urgent && !b.urgent) return -1;
        if (!a.urgent && b.urgent) return 1;
        return a.queueNo.localeCompare(b.queueNo);
      })
      .slice(0, settings.showNextCount || 3)
      .map((q) => ({ queueNo: q.queueNo }));

    const displayUnits: DisplayUnit[] = mockState.units.map((u) => {
      let initials: string | null = null;
      if (settings.privacy?.showInitials && u.current?.patientName) {
        initials = u.current.patientName
          .split(' ')
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 3);
      }

      return {
        id: u.id,
        name: u.name,
        status: u.status,
        doctorName: settings.elements.showDoctorName ? u.doctorName : null,
        currentQueueNo: u.current ? u.current.queueNo : null,
        initials,
      };
    });

    return {
      units: displayUnits,
      next: nextQueue,
      lastCall: mockState.lastCall
        ? {
            queueNo: mockState.lastCall.queueNo,
            unitId: mockState.lastCall.unitId,
            at: mockState.lastCall.at,
            recalled: !!mockState.lastCall.recalled,
          }
        : null,
      settings: mockState.displaySettings,
      serverTime: new Date().toISOString(),
    };
  },

  // Display Settings
  async getDisplaySettings(): Promise<DisplaySettings> {
    if (!USE_MOCK) {
      return request<DisplaySettings>('/display/settings');
    }
    return { ...mockState.displaySettings };
  },

  async updateDisplaySettings(settings: DisplaySettings): Promise<DisplaySettings> {
    if (!USE_MOCK) {
      return request<DisplaySettings>('/display/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
    }
    mockState.displaySettings = { ...settings, updatedAt: new Date().toISOString() };
    saveMockState();
    return { ...mockState.displaySettings };
  },

  // User Management
  async getAppUsers(): Promise<AppUser[]> {
    if (!USE_MOCK) {
      return request<AppUser[]>('/users');
    }
    return mockState.appUsers.map(({ pin, ...u }) => ({
      ...u,
      hasPassword: Boolean(u.hasPassword || inMemoryMockPasswords.has(u.id)),
    }));
  },

  async createAppUser(payload: {
    name: string;
    username?: string;
    email?: string;
    roles: Role[];
    unitId: 1 | 2 | null;
    pin?: string;
    password?: string;
  }): Promise<AppUser> {
    if (!USE_MOCK) {
      return request<AppUser>('/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const newUser: AppUser & { pin: string } = {
      id: `user-${Date.now()}`,
      name: payload.name,
      username: payload.username?.trim().toLowerCase() || undefined,
      email: payload.email?.trim().toLowerCase() || undefined,
      roles: payload.roles,
      unitId: payload.unitId,
      active: true,
      hasPassword: Boolean(payload.password && payload.password.length >= 8),
      lastLoginAt: null,
      pin: payload.pin || '',
    };
    if (payload.password && payload.password.length >= 8) {
      inMemoryMockPasswords.set(newUser.id, payload.password);
    }
    mockState.appUsers.push(newUser);
    INITIAL_USERS.push({
      id: newUser.id,
      name: newUser.name,
      username: newUser.username,
      email: newUser.email,
      roles: newUser.roles,
      unitId: newUser.unitId,
      pin: newUser.pin,
    });
    saveMockState();
    const { pin, ...res } = newUser;
    return res;
  },

  async updateAppUser(id: string, payload: Partial<AppUser>): Promise<AppUser> {
    if (!USE_MOCK) {
      return request<AppUser>(`/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    }

    const user = mockState.appUsers.find((u) => u.id === id);
    if (!user) throw new Error('Pengguna tidak ditemukan');
    if (payload.name !== undefined) user.name = payload.name;
    if (payload.username !== undefined) user.username = payload.username?.trim().toLowerCase() || undefined;
    if (payload.email !== undefined) user.email = payload.email?.trim().toLowerCase() || undefined;
    if (payload.roles !== undefined) user.roles = payload.roles;
    if (payload.unitId !== undefined) user.unitId = payload.unitId;
    if (payload.active !== undefined) user.active = payload.active;

    const authUser = INITIAL_USERS.find((u) => u.id === id);
    if (authUser) {
      if (payload.name) authUser.name = payload.name;
      if (payload.username !== undefined) authUser.username = user.username;
      if (payload.email !== undefined) authUser.email = user.email;
      if (payload.roles) authUser.roles = payload.roles;
      if (payload.unitId !== undefined) authUser.unitId = payload.unitId;
    }

    saveMockState();
    const { pin, ...res } = user;
    return { ...res, hasPassword: Boolean(user.hasPassword || inMemoryMockPasswords.has(user.id)) };
  },

  async resetUserPin(id: string, newPin: string): Promise<{ success: boolean }> {
    if (!USE_MOCK) {
      return request<{ success: boolean }>(`/users/${id}/pin`, {
        method: 'POST',
        body: JSON.stringify({ pin: newPin }),
      });
    }

    const user = mockState.appUsers.find((u) => u.id === id);
    if (!user) throw new Error('Pengguna tidak ditemukan');
    user.pin = newPin;

    const authUser = INITIAL_USERS.find((u) => u.id === id);
    if (authUser) authUser.pin = newPin;

    saveMockState();
    return { success: true };
  },

  async resetUserPassword(id: string, password: string): Promise<{ success: boolean; hasPassword?: boolean }> {
    if (!USE_MOCK) {
      return request<{ success: boolean; hasPassword?: boolean }>(`/users/${id}/password`, {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
    }

    if (!password || password.length < 8) {
      throw new Error('Kata sandi minimal 8 karakter.');
    }
    const user = mockState.appUsers.find((u) => u.id === id);
    if (!user) throw new Error('Pengguna tidak ditemukan');
    user.hasPassword = true;
    inMemoryMockPasswords.set(id, password);
    saveMockState();
    return { success: true, hasPassword: true };
  },

  // Medical Records Access Logs
  async getAccessLogs(): Promise<AccessLogEntry[]> {
    if (!USE_MOCK) {
      return request<AccessLogEntry[]>('/logs/access');
    }
    return [...mockState.accessLogs];
  },

  async logAccess(
    patientId: string,
    patientName: string,
    action: 'view' | 'create' | 'update'
  ): Promise<void> {
    const userName = inMemoryAuthUser?.name || 'Staf / Dokter';
    const entry: AccessLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      at: new Date().toISOString(),
      userName,
      action,
      patientId,
      patientName,
    };
    mockState.accessLogs.unshift(entry);
    if (mockState.accessLogs.length > 50) mockState.accessLogs.pop();
    saveMockState();
  },

  // -------------------------------------------------------------
  // R6: BILLING & KASIR KLINIK
  // -------------------------------------------------------------
  async getInvoices(params?: { status?: string; query?: string }): Promise<BillingInvoice[]> {
    if (!USE_MOCK) {
      const q = new URLSearchParams();
      if (params?.status) q.set('status', params.status);
      if (params?.query) q.set('q', params.query);
      return request<BillingInvoice[]>(`/billing/invoices?${q.toString()}`);
    }

    let list = [...mockState.invoices];
    if (params?.status && params.status !== 'all') {
      list = list.filter((inv) => inv.paymentStatus === params.status);
    }
    if (params?.query && params.query.trim()) {
      const q = params.query.toLowerCase().trim();
      list = list.filter(
        (inv) =>
          inv.patientName.toLowerCase().includes(q) ||
          inv.queueNo.toLowerCase().includes(q) ||
          inv.id.toLowerCase().includes(q)
      );
    }
    return list;
  },

  async createInvoice(payload: Omit<BillingInvoice, 'id' | 'createdAt'>): Promise<BillingInvoice> {
    if (!USE_MOCK) {
      return request<BillingInvoice>('/billing/invoices', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const newInv: BillingInvoice = {
      ...payload,
      id: `inv-${Date.now().toString().slice(-5)}`,
      createdAt: new Date().toISOString(),
    };

    mockState.invoices.unshift(newInv);
    saveMockState();
    return newInv;
  },

  async payInvoice(
    id: string,
    payload: { paidAmount: number; paymentMethod: BillingInvoice['paymentMethod']; notes?: string }
  ): Promise<BillingInvoice> {
    if (!USE_MOCK) {
      return request<BillingInvoice>(`/billing/invoices/${id}/pay`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const inv = mockState.invoices.find((i) => i.id === id);
    if (!inv) throw new Error('Tagihan invoice tidak ditemukan');

    const cashierName = inMemoryAuthUser?.name || inv.cashierName || 'Staf Kasir';

    inv.paidAmount = payload.paidAmount;
    inv.changeAmount = Math.max(0, payload.paidAmount - inv.total);
    inv.paymentMethod = payload.paymentMethod;
    inv.paymentStatus = 'paid';
    inv.cashierName = cashierName;
    if (payload.notes) inv.notes = payload.notes;

    saveMockState();
    return { ...inv };
  },

  async getInvoiceByVisit(visitId: string): Promise<BillingInvoice | null> {
    if (!USE_MOCK) {
      return request<BillingInvoice | null>(`/billing/invoices/by-visit/${visitId}`);
    }
    return mockState.invoices.find((i) => i.visitId === visitId) || null;
  },

  // Clinical: Patient Detail Alias
  async getPatient(id: string): Promise<PatientDetail> {
    return this.getPatientDetail(id);
  },

  // Clinical: Treatment Plan
  async addTreatmentPlanItem(
    patientId: string,
    item: Omit<TreatmentPlanItem, 'id' | 'createdAt'>
  ): Promise<TreatmentPlanItem> {
    if (!USE_MOCK) {
      return request<TreatmentPlanItem>(`/patients/${patientId}/treatment-plan`, {
        method: 'POST',
        body: JSON.stringify(item),
      });
    }

    const patient = mockState.patients.find((p) => p.id === patientId);
    if (!patient) throw new Error('Pasien tidak ditemukan');
    if (!patient.treatmentPlans) {
      patient.treatmentPlans = [];
    }

    const newItem: TreatmentPlanItem = {
      ...item,
      id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };

    patient.treatmentPlans.push(newItem);
    saveMockState();
    return newItem;
  },

  async updateTreatmentPlanStatus(
    patientId: string,
    itemId: string,
    status: TreatmentPlanItem['status']
  ): Promise<TreatmentPlanItem> {
    if (!USE_MOCK) {
      return request<TreatmentPlanItem>(`/patients/${patientId}/treatment-plan/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
    }

    const patient = mockState.patients.find((p) => p.id === patientId);
    if (!patient) throw new Error('Pasien tidak ditemukan');
    const planItem = (patient.treatmentPlans || []).find((i) => i.id === itemId);
    if (!planItem) throw new Error('Rencana perawatan tidak ditemukan');

    planItem.status = status;
    saveMockState();
    return planItem;
  },

  async deleteTreatmentPlanItem(patientId: string, itemId: string): Promise<void> {
    if (!USE_MOCK) {
      return request<void>(`/patients/${patientId}/treatment-plan/${itemId}`, {
        method: 'DELETE',
      });
    }

    const patient = mockState.patients.find((p) => p.id === patientId);
    if (patient && patient.treatmentPlans) {
      patient.treatmentPlans = patient.treatmentPlans.filter((i) => i.id !== itemId);
      saveMockState();
    }
  },

  // Clinical: Informed Consent
  async addInformedConsent(
    consent: Omit<InformedConsent, 'id' | 'agreedAt'>
  ): Promise<InformedConsent> {
    if (!USE_MOCK) {
      return request<InformedConsent>(`/patients/${consent.patientId}/consent`, {
        method: 'POST',
        body: JSON.stringify(consent),
      });
    }

    const patient = mockState.patients.find((p) => p.id === consent.patientId);
    if (!patient) throw new Error('Pasien tidak ditemukan');
    if (!patient.informedConsents) {
      patient.informedConsents = [];
    }

    const newConsent: InformedConsent = {
      ...consent,
      id: `ic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      agreedAt: new Date().toISOString(),
    };

    patient.informedConsents.push(newConsent);
    saveMockState();
    return newConsent;
  },

  // Clinical: Prescriptions
  async saveVisitPrescriptions(
    visitId: string,
    prescriptions: PrescriptionItem[]
  ): Promise<void> {
    if (!USE_MOCK) {
      return request<void>(`/visits/${visitId}/prescriptions`, {
        method: 'PUT',
        body: JSON.stringify({ prescriptions }),
      });
    }

    for (const p of mockState.patients) {
      const v = p.visits.find((vis) => vis.visitId === visitId);
      if (v) {
        if (!v.note) {
          v.note = {
            visitId,
            chiefComplaint: '',
            treatment: '',
            notes: '',
            followUp: null,
            createdAt: new Date().toISOString(),
            teeth: [],
            doctorName: 'drg. Miftah Nuralamsyah',
          };
        }
        v.note.prescriptions = prescriptions;
        break;
      }
    }
    saveMockState();
  },

  // Database Management (Server-backed in production, LocalStorage in mock mode)
  async getDatabaseStats(): Promise<DatabaseStats> {
    return getDatabaseStats();
  },

  async exportDatabaseBackup(): Promise<string> {
    return exportDatabaseBackup();
  },

  async importDatabaseBackup(jsonString: string): Promise<boolean> {
    return importDatabaseBackup(jsonString);
  },

  // -------------------------------------------------------------
  // INTEGRASI PENGINGAT WHATSAPP OTOMATIS (H-1 JAM)
  // -------------------------------------------------------------
  async getWhatsAppLogs(): Promise<WhatsAppNotificationLog[]> {
    if (!USE_MOCK) {
      return request<WhatsAppNotificationLog[]>('/notifications/whatsapp/logs');
    }
    return [...(mockState.whatsappLogs || [])];
  },

  async triggerWhatsAppReminderScan(): Promise<{
    checked: number;
    sentCount: number;
    failedCount: number;
    logs: WhatsAppNotificationLog[];
  }> {
    if (!USE_MOCK) {
      return request('/notifications/whatsapp/scan', { method: 'POST' });
    }

    const waCfg = mockState.config.whatsappReminder || getDefaultWhatsAppConfig();
    if (!waCfg.enabled || mockState.config.offlineOnlyMode) {
      return { checked: 0, sentCount: 0, failedCount: 0, logs: [] };
    }

    if (!Array.isArray(mockState.whatsappLogs)) {
      mockState.whatsappLogs = [];
    }

    const candidates = buildReminderCandidates(
      mockState.config,
      mockState.appointments,
      mockState.queue,
      mockState.patients,
      mockState.whatsappLogs
    );

    const dueList = candidates.filter((c) => c.status === 'due');
    let sentCount = 0;
    let failedCount = 0;
    const newLogs: WhatsAppNotificationLog[] = [];

    for (const c of dueList) {
      try {
        if (!waCfg.endpointUrl && waCfg.provider === 'n8n_webhook') {
          throw new Error('URL Webhook n8n / Gateway belum diisi di Pengaturan.');
        }
        await dispatchClientWhatsAppGateway(waCfg, c.normalizedPhone, c.renderedMessage, {
          clinicName: mockState.config.profile?.name || 'Praktek Mandiri Dokter Gigi MYDSC',
          patientName: c.patientName,
          date: c.date,
          scheduledTime: c.arrivalTimeHHMM,
          queueNo: c.queueNo || '-',
        });

        const nowIso = new Date().toISOString();
        if (c.targetType === 'appointment') {
          const appItem = mockState.appointments.find((a) => a.id === c.targetId);
          if (appItem) appItem.reminderSentAt = nowIso;
        } else {
          const qItem = mockState.queue.find((q) => q.id === c.targetId);
          if (qItem) qItem.reminderSentAt = nowIso;
        }

        const logItem: WhatsAppNotificationLog = {
          id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          targetId: c.targetId,
          targetType: c.targetType,
          patientName: c.patientName,
          phone: c.normalizedPhone,
          scheduledTime: c.arrivalTimeHHMM,
          date: c.date,
          status: 'sent',
          provider: waCfg.provider,
          message: c.renderedMessage,
          sentAt: nowIso,
        };
        mockState.whatsappLogs.unshift(logItem);
        newLogs.push(logItem);
        sentCount++;
      } catch (err: unknown) {
        const logItem: WhatsAppNotificationLog = {
          id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          targetId: c.targetId,
          targetType: c.targetType,
          patientName: c.patientName,
          phone: c.normalizedPhone,
          scheduledTime: c.arrivalTimeHHMM,
          date: c.date,
          status: 'failed',
          provider: waCfg.provider,
          message: c.renderedMessage,
          errorMessage: err instanceof Error ? err.message : 'Gagal menghubungi gateway WhatsApp',
          sentAt: new Date().toISOString(),
        };
        mockState.whatsappLogs.unshift(logItem);
        newLogs.push(logItem);
        failedCount++;
      }
    }

    if (mockState.whatsappLogs.length > 200) {
      mockState.whatsappLogs = mockState.whatsappLogs.slice(0, 200);
    }
    if (newLogs.length > 0) saveMockState();

    return {
      checked: candidates.length,
      sentCount,
      failedCount,
      logs: newLogs,
    };
  },

  async sendWhatsAppReminderNow(payload: {
    targetId: string;
    targetType: 'appointment' | 'queue';
    patientName: string;
    phone: string;
    scheduledTime: string;
    date: string;
    message: string;
    viaDirectLink?: boolean;
  }): Promise<WhatsAppNotificationLog> {
    if (!USE_MOCK) {
      return request<WhatsAppNotificationLog>('/notifications/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const waCfg = mockState.config.whatsappReminder || getDefaultWhatsAppConfig();
    const phone62 = normalizeIndoPhone(payload.phone);
    if (!phone62) {
      throw new Error('Nomor WhatsApp pasien tidak valid atau kosong.');
    }
    if (!Array.isArray(mockState.whatsappLogs)) {
      mockState.whatsappLogs = [];
    }

    const nowIso = new Date().toISOString();
    try {
      if (!payload.viaDirectLink) {
        if (!waCfg.endpointUrl && waCfg.provider === 'n8n_webhook') {
          throw new Error('URL Webhook n8n / Gateway belum dikonfigurasi di Pengaturan.');
        }
        await dispatchClientWhatsAppGateway(waCfg, phone62, payload.message, {
          clinicName: mockState.config.profile?.name || 'Praktek Mandiri Dokter Gigi MYDSC',
          patientName: payload.patientName,
          date: payload.date,
          scheduledTime: payload.scheduledTime,
        });
      }

      if (payload.targetType === 'appointment') {
        const appItem = mockState.appointments.find((a) => a.id === payload.targetId);
        if (appItem) appItem.reminderSentAt = nowIso;
      } else {
        const qItem = mockState.queue.find((q) => q.id === payload.targetId);
        if (qItem) qItem.reminderSentAt = nowIso;
      }

      const logItem: WhatsAppNotificationLog = {
        id: `wa-${Date.now()}`,
        targetId: payload.targetId,
        targetType: payload.targetType,
        patientName: payload.patientName,
        phone: phone62,
        scheduledTime: payload.scheduledTime,
        date: payload.date,
        status: 'sent',
        provider: waCfg.provider,
        message: payload.message,
        sentAt: nowIso,
      };
      mockState.whatsappLogs.unshift(logItem);
      saveMockState();
      return logItem;
    } catch (err: unknown) {
      const logItem: WhatsAppNotificationLog = {
        id: `wa-${Date.now()}`,
        targetId: payload.targetId,
        targetType: payload.targetType,
        patientName: payload.patientName,
        phone: phone62,
        scheduledTime: payload.scheduledTime,
        date: payload.date,
        status: 'failed',
        provider: waCfg.provider,
        message: payload.message,
        errorMessage: err instanceof Error ? err.message : 'Gagal mengirim WhatsApp',
        sentAt: nowIso,
      };
      mockState.whatsappLogs.unshift(logItem);
      saveMockState();
      throw new Error(logItem.errorMessage || 'Gagal mengirim pesan WhatsApp');
    }
  },

  async testWhatsAppGateway(payload: {
    phone: string;
    waConfig: WhatsAppReminderConfig;
  }): Promise<{ ok: boolean; detail: string }> {
    if (!USE_MOCK) {
      return request<{ ok: boolean; detail: string }>('/notifications/whatsapp/test', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const phone62 = normalizeIndoPhone(payload.phone);
    if (!phone62) {
      return { ok: false, detail: 'Nomor WhatsApp tujuan pengujian tidak valid.' };
    }

    const clinicName = mockState.config.profile?.name || 'Praktek Mandiri Dokter Gigi MYDSC';
    const testMsg = `Halo! Ini adalah pesan UJI KONEKSI dari sistem pengingat otomatis *${clinicName}*. Integrasi notifikasi H-1 jam sebelum kedatangan pasien telah terhubung dengan baik. 🦷✅`;

    try {
      if (!payload.waConfig.endpointUrl && payload.waConfig.provider === 'n8n_webhook') {
        return {
          ok: false,
          detail: 'URL Webhook n8n masih kosong. Isi URL Webhook terlebih dahulu atau gunakan tombol Kirim WA Web.',
        };
      }
      await dispatchClientWhatsAppGateway(payload.waConfig, phone62, testMsg, {
        clinicName,
        patientName: 'Pasien Uji Coba',
      });
      return { ok: true, detail: `Pesan uji berhasil dikirim ke +${phone62}` };
    } catch (err: unknown) {
      return {
        ok: false,
        detail: err instanceof Error ? err.message : 'Gagal menghubungi endpoint WhatsApp Gateway.',
      };
    }
  },
};

async function dispatchClientWhatsAppGateway(
  waConfig: WhatsAppReminderConfig,
  phone62: string,
  message: string,
  meta: {
    clinicName?: string;
    patientName?: string;
    date?: string;
    scheduledTime?: string;
    queueNo?: string;
  } = {}
): Promise<boolean> {
  const provider = waConfig.provider || 'n8n_webhook';
  const endpointUrl = (waConfig.endpointUrl || '').trim();
  const token = (waConfig.apiToken || '').trim();

  let targetUrl = endpointUrl;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  let bodyObj: Record<string, unknown> = {};

  if (provider === 'fonnte') {
    targetUrl = endpointUrl || 'https://api.fonnte.com/send';
    if (token) headers['Authorization'] = token;
    bodyObj = { target: phone62, message, countryCode: '62' };
  } else if (provider === 'wablas') {
    targetUrl = endpointUrl || 'https://solo.wablas.com/api/send-message';
    if (token) headers['Authorization'] = token;
    bodyObj = { phone: phone62, message };
  } else if (provider === 'meta_cloud') {
    if (!endpointUrl) throw new Error('Endpoint Graph API Meta Cloud belum diisi.');
    if (token) headers['Authorization'] = `Bearer ${token}`;
    bodyObj = {
      messaging_product: 'whatsapp',
      to: phone62,
      type: 'text',
      text: { body: message },
    };
  } else {
    if (!endpointUrl) throw new Error('URL Webhook n8n / Gateway belum dikonfigurasi.');
    if (token) headers['Authorization'] = `Bearer ${token}`;
    bodyObj = {
      phone: phone62,
      message,
      clinicName: meta.clinicName || 'Klinik Gigi MYDSC',
      patientName: meta.patientName || '',
      appointmentDate: meta.date || '',
      arrivalTime: meta.scheduledTime || '',
      queueNo: meta.queueNo || '',
      source: 'mydsc-auto-reminder-1h',
    };
  }

  const resp = await fetch(targetUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(bodyObj),
  });

  if (!resp.ok) {
    const errTxt = await resp.text().catch(() => '');
    throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 140) || resp.statusText}`);
  }
  return true;
}

