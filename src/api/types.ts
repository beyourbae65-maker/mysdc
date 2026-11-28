export type SessionCode = "A" | "B" | "C";

export type VisitStatus =
  | "pending"      // Menunggu Konfirmasi
  | "scheduled"    // Terjadwal (sudah fix, punya nomor antrean)
  | "arrived"      // Hadir
  | "called"       // Dipanggil
  | "in_treatment" // Dalam Perawatan
  | "done"         // Selesai
  | "skipped"      // Dilewati
  | "cancelled";   // Batal

export type Role = "super_admin" | "admin" | "doctor" | "staff";

export interface Service {
  id: string;
  name: string;
  durationMin: number;
  description?: string;
  price?: number;             // tarif standar dalam Rupiah
}

export interface BillingItem {
  id: string;
  name: string;
  category: 'treatment' | 'medication' | 'material' | 'admin';
  price: number;
  qty: number;
}

export interface BillingInvoice {
  id: string;
  visitId: string;
  queueNo: string;
  patientId: string;
  patientName: string;
  date: string;
  session: SessionCode;
  serviceName: string;
  items: BillingItem[];
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  changeAmount: number;
  paymentMethod: 'cash' | 'qris' | 'debit' | 'transfer';
  paymentStatus: 'paid' | 'unpaid';
  cashierName: string;
  notes?: string;
  createdAt: string;
}

export interface QueueItem {
  id: string;                 // id kunjungan
  queueNo: string;            // contoh "B07"
  session: SessionCode;
  patientId: string;
  patientName: string;
  age: number;
  service: Service;
  status: VisitStatus;
  urgent: boolean;
  source: "wa" | "walkin" | "manual";
  estCallAt: string | null;   // estimasi dipanggil (ISO WIB atau HH:mm)
  unitId: 1 | 2 | null;       // unit yang menangani
  calledAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  visitCount: number;         // kunjungan ke-berapa
  reminderSentAt?: string | null;
}

export interface Unit {
  id: 1 | 2;
  name: string;               // "Dental Unit 1"
  status: "free" | "busy" | "break" | "closed";
  doctorName: string | null;
  current: QueueItem | null;
}

export interface Appointment { // pendaftaran menunggu konfirmasi
  id: string;
  patientName: string;
  age: number;
  phone: string | null;
  service: Service;
  date: string;               // YYYY-MM-DD
  requestedSession: SessionCode;
  source: "wa" | "walkin" | "manual";
  isReturning: boolean;
  visitCount: number;
  createdAt: string;
  reminderSentAt?: string | null;
}

export interface PrescriptionItem {
  id: string;
  medicineName: string;
  category: "antibiotic" | "analgesic" | "mouthwash" | "antiseptic" | "other";
  dosage: string;
  frequency: string;
  timing: string;
  duration: string;
  quantity: string;
  notes?: string;
}

export interface TreatmentPlanItem {
  id: string;
  patientId: string;
  phase: number;             // 1: Prioritas/Akut, 2: Restoratif/Kuratif, 3: Estetika/Protetik
  toothNo: string | null;    // e.g. "16"
  procedureName: string;
  estimatedCost: number;     // e.g. 350000
  status: "planned" | "approved" | "completed" | "cancelled";
  notes?: string;
  createdAt: string;
}

export interface InformedConsent {
  id: string;
  patientId: string;
  visitId?: string;
  title: string;
  diagnosis: string;
  procedure: string;
  risks: string;
  alternatives: string;
  patientSignature: string;  // data URL string from signature canvas or base64
  signerName: string;
  signerRelation: "diri_sendiri" | "orang_tua" | "suami_istri" | "anak" | "wali";
  doctorName: string;
  agreedAt: string;
  status: "agreed" | "declined";
}

export interface VisitNote {
  visitId: string;
  chiefComplaint: string;
  treatment: string;
  notes: string;
  followUp: string | null;
  createdAt: string;
  teeth: string[];            // nomor gigi notasi FDI, contoh ["16","46"]
  doctorName: string;
  prescriptions?: PrescriptionItem[];
}

export interface PatientSummary {
  id: string;
  name: string;
  age: number;
  phone: string | null;
  visitCount: number;
  lastVisitAt: string | null;
}

export interface PatientDetail extends PatientSummary {
  allergies: string | null;
  medicalConditions: string | null;
  visits: {
    visitId: string;
    date: string;
    session: SessionCode;
    service: Service;
    note: VisitNote | null;
  }[];
  treatmentPlans?: TreatmentPlanItem[];
  informedConsents?: InformedConsent[];
}

export interface AuthUser {
  id: string;
  name: string;
  username?: string;
  email?: string;
  roles: Role[];
  unitId: 1 | 2 | null;
  avatarUrl?: string;
  title?: string;
}

export interface AppUser {
  id: string;
  name: string;
  username?: string;
  email?: string;
  hasPassword?: boolean;
  roles: Role[];
  unitId: 1 | 2 | null;
  active: boolean;
  lastLoginAt: string | null;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

export interface SessionAvailability {
  session: SessionCode;
  startsAt: string;
  endsAt: string;
  remainingMin: number;
  full: boolean;
}

export interface ClinicProfile {
  name: string;
  doctorName: string;
  sipNumber: string;
  strNumber: string;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  website: string;
  logoUrl: string | null;
  footerNotes?: string;
}

export interface ClinicConfig {
  profile?: ClinicProfile;
  sessionsWeekday: { session: SessionCode; name: string; startsAt: string; endsAt: string }[];
  sessionsWeekend: { session: SessionCode; name: string; startsAt: string; endsAt: string }[];
  services: Service[];
  walkInQuotaPercent: number;
  bufferEndSessionMin: number;
  lateToleranceMin: number;
  activeUnitsPerDay: Record<string, number>;
  closedDates: string[];
  offlineOnlyMode?: boolean; // Mode 100% lokal/offline tanpa integrasi WhatsApp
  whatsappReminder?: WhatsAppReminderConfig;
}

export type WhatsAppProvider = 'n8n_webhook' | 'fonnte' | 'wablas' | 'meta_cloud';

export interface WhatsAppReminderConfig {
  enabled: boolean;
  leadTimeMinutes: number;     // Default 60 (1 jam sebelum waktu kedatangan)
  provider: WhatsAppProvider;
  endpointUrl: string;
  apiToken?: string;
  senderPhone?: string;
  messageTemplate: string;
}

export interface WhatsAppNotificationLog {
  id: string;
  targetId: string;
  targetType: 'appointment' | 'queue';
  patientName: string;
  phone: string;
  scheduledTime: string;
  date: string;
  status: 'sent' | 'failed' | 'skipped';
  provider: WhatsAppProvider;
  message: string;
  errorMessage?: string;
  sentAt: string;
}

// --- Display TV: TIDAK ADA NAMA PASIEN ---
export interface DisplayUnit {
  id: 1 | 2;
  name: string;                    // "Dental Unit 1"
  status: "free" | "busy" | "break" | "closed";
  doctorName: string | null;       // "drg. Miftah Nuralamsyah"
  currentQueueNo: string | null;   // "B03"
  initials: string | null;         // hanya terisi bila settings.privacy.showInitials = true
}

export interface DisplaySettings {
  mode: "standard" | "custom";
  clinicName: string;
  elements: {                       // dipakai hanya pada mode "custom"
    showLogo: boolean;              // logo tampil bila logoUrl terisi
    showClinicName: boolean;
    showClock: boolean;             // jam dan tanggal
    showDoctorName: boolean;        // nama dokter pada kartu unit
    showNextList: boolean;          // daftar nomor berikutnya
  };
  logoUrl: string | null;
  theme: {
    preset: "teal" | "navy" | "forest" | "warm" | "mono";
    accent: string;                // hex, contoh "#0d9488"
    mode: "dark" | "light";        // bawaan "dark"
  };
  showNextCount: 3 | 4 | 5;
  ticker: {
    enabled: boolean;
    items: string[];               // maks 10 pesan, tiap pesan maks 160 karakter
    speed: "slow" | "normal" | "fast";
  };
  voice: {
    enabled: boolean;
    voiceName: string | null;      // nama voice browser; null = otomatis (bahasa id-ID)
    rate: number;                  // 0.6 - 1.2
    pitch: number;                 // 0.8 - 1.2
    volume: number;                // 0 - 1
    repeat: 1 | 2;
    template: string;              // "Nomor antrian {queueNo}, silakan menuju {unit}."
  };
  video: {
    enabled: boolean;
    layout: "side" | "bottom";
    items: { id: string; title: string; youtubeUrl: string }[];  // maks 10
    pauseDuringCall: boolean;      // bawaan true
  };
  privacy: { showInitials: boolean };  // bawaan false
  updatedAt: string;
}

export interface DisplayPayload {
  units: DisplayUnit[];
  next: { queueNo: string }[];     // 3-5 nomor berikutnya
  lastCall: { queueNo: string; unitId: 1 | 2; at: string; recalled: boolean } | null;
  settings: DisplaySettings;
  serverTime: string;
}

// Backward-compatible alias for existing DisplayResponse
export interface DisplayResponse {
  units: Unit[];
  next: QueueItem[];
  lastCall: {
    queueNo: string;
    unitId: 1 | 2;
    at: string;
    recalled?: boolean;
    patientName?: string;
  } | null;
  serverTime: string;
}

export interface AccessLogEntry {
  id: string;
  at: string;
  userName: string;
  action: "view" | "create" | "update";
  patientId: string;
  patientName: string;
}

export interface DatabaseStats {
  storageBytes: number;
  storageKb: number;
  patientsCount: number;
  visitsCount: number;
  invoicesCount: number;
  appointmentsCount: number;
  queueCount?: number;
  storageEngine?: 'server_json' | 'localstorage';
  lastUpdated: string;
}

