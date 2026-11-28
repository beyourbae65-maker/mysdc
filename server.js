import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import crypto from 'crypto';
import net from 'net';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

// Signed session token key (read from env or ephemeral CSPRNG per process)
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE_NAME = 'mydsc_session';
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const TOKEN_TTL_SEC = Math.floor(TOKEN_TTL_MS / 1000);
const revokedTokenJtis = new Set();

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

function isRequestHttps(req) {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return Boolean(req.secure || xfProto === 'https');
}

function setSessionCookie(req, res, token) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${TOKEN_TTL_SEC}`,
    'HttpOnly',
  ];
  if (isRequestHttps(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req, res) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
  ];
  if (isRequestHttps(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

// -------------------------------------------------------------
// SECURITY HELPERS (SCRYPT, HMAC TOKENS, RATE LIMIT, SSRF, CORS)
// -------------------------------------------------------------
function hashSecret(plainText) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainText), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifySecret(plainText, storedHash) {
  if (!plainText || !storedHash || typeof storedHash !== 'string') return false;
  if (!storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  try {
    const derived = crypto.scryptSync(String(plainText), salt, 64);
    const expected = Buffer.from(hexDigest, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function safeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signTokenPayload(payloadObj) {
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  return `${payloadB64}.${sig}`;
}

function issueSessionToken(user) {
  const now = Date.now();
  return signTokenPayload({
    sub: user.id,
    jti: crypto.randomBytes(12).toString('hex'),
    iat: now,
    exp: now + TOKEN_TTL_MS,
  });
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payloadB64 || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payloadB64).digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return null;

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload || !payload.sub || !payload.jti || typeof payload.exp !== 'number') return null;
    if (payload.exp <= Date.now()) return null;
    if (revokedTokenJtis.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

function sanitizeUser(u) {
  if (!u) return null;
  const { pin, pinHash, password, passwordHash, ...safe } = u;
  return {
    ...safe,
    hasPassword: Boolean(passwordHash),
  };
}

function maskPatientName(fullName, hideFull = true) {
  const clean = String(fullName || '').trim();
  if (!clean) return 'Pasien';
  if (!hideFull) return clean;
  const parts = clean.split(/\s+/);
  return parts
    .map((part) => (part.length <= 1 ? part : `${part[0]}${'*'.repeat(Math.min(3, part.length - 1))}`))
    .join(' ');
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

// Sliding-window rate limiter
const rateBuckets = new Map();
function checkRateLimit(key, maxAttempts, windowMs) {
  const now = Date.now();
  const entries = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (entries.length >= maxAttempts) {
    rateBuckets.set(key, entries);
    return false;
  }
  entries.push(now);
  rateBuckets.set(key, entries);
  return true;
}

function recordFailedAttempt(key, windowMs) {
  const now = Date.now();
  const entries = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  entries.push(now);
  rateBuckets.set(key, entries);
  return entries.length;
}

function clearRateLimit(key) {
  rateBuckets.delete(key);
}

// SSRF protection for WhatsApp webhook URLs
function isPrivateOrLocalIp(host) {
  const ipVersion = net.isIP(host);
  if (!ipVersion) return false;
  if (ipVersion === 4) {
    const octets = host.split('.').map((n) => parseInt(n, 10));
    if (octets.length !== 4) return true;
    const [a, b] = octets;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  const lower = host.toLowerCase();
  if (lower === '::1' || lower === '::' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  return false;
}

function validateSafeWebhookUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('URL Webhook tidak boleh kosong.');
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Format URL Webhook tidak valid.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('URL Webhook hanya boleh menggunakan protokol http atau https.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    isPrivateOrLocalIp(host)
  ) {
    throw new Error('URL Webhook tidak diizinkan mengarah ke alamat lokal atau jaringan privat.');
  }
  return parsed.toString();
}

// Enable JSON body parsing and strict same-origin/allowlisted CORS
app.use(express.json({ limit: '10mb' }));
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    const allowedOrigins = new Set();
    const reqHost = req.headers['x-forwarded-host'] || req.headers.host;
    if (reqHost) {
      allowedOrigins.add(`https://${reqHost}`);
      allowedOrigins.add(`http://${reqHost}`);
    }
    if (process.env.APP_URL) {
      try {
        allowedOrigins.add(new URL(process.env.APP_URL).origin);
      } catch {
        // ignore invalid APP_URL
      }
    }
    if (process.env.NODE_ENV !== 'production') {
      allowedOrigins.add('http://localhost:3000');
      allowedOrigins.add('http://127.0.0.1:3000');
    }

    if (allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    }
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  if (req.path.startsWith('/api/') && req.path !== '/api/display/stream') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
  next();
});

// -------------------------------------------------------------
// CENTRAL DATABASE (File-based JSON Store in /data/clinic_db.json)
// -------------------------------------------------------------
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const dbFilePath = path.join(dataDir, 'clinic_db.json');

const INITIAL_SERVICES = [
  { id: 'srv-1', name: 'Konsultasi & Pemeriksaan Gigi', durationMin: 10, price: 100000, description: 'Pemeriksaan rongga mulut dan foto intraoral' },
  { id: 'srv-2', name: 'Kontrol Kawat Gigi / Behel', durationMin: 20, price: 150000, description: 'Ganti karet, kawat, dan penyesuaian bracket' },
  { id: 'srv-3', name: 'Penambalan Gigi Komposit / Cabut Gigi', durationMin: 30, price: 250000, description: 'Restorasi estetik sewarna gigi atau pencabutan' },
  { id: 'srv-4', name: 'Scaling (Pembersihan Karang) & Polishing', durationMin: 45, price: 300000, description: 'Ultrasonic scaler pembersihan plak menyeluruh' },
  { id: 'srv-5', name: 'Perawatan Saluran Akar / Endodontik', durationMin: 45, price: 450000, description: 'Perawatan saraf dan sterilisasi saluran akar' },
  { id: 'srv-6', name: 'Bleaching Gigi (Pemutihan Estetik)', durationMin: 45, price: 1500000, description: 'Aplikasi bahan pemutih dan aktivasi sinar LED' },
];

function buildInitialUsers() {
  return [
    {
      id: 'superadmin-1',
      name: 'Super Admin (Owner)',
      username: 'superadmin',
      email: 'admin@dentalmysdc.web.id',
      title: 'Owner / Super Admin Klinik',
      roles: ['super_admin'],
      unitId: null,
      pinHash: hashSecret('999999'),
      active: true,
    },
    {
      id: 'doc-1',
      name: 'drg. Miftah Nuralamsyah',
      username: 'drg.miftah',
      email: 'miftah@dentalmysdc.web.id',
      title: 'Dokter Gigi · Dental Unit 1',
      roles: ['doctor'],
      unitId: 1,
      pinHash: hashSecret('123456'),
      active: true,
    },
    {
      id: 'doc-2',
      name: 'drg. Yeyeh Nurwanti',
      username: 'drg.yeyeh',
      email: 'yeyeh@dentalmysdc.web.id',
      title: 'Dokter Gigi · Dental Unit 2',
      roles: ['doctor'],
      unitId: 2,
      pinHash: hashSecret('234567'),
      active: true,
    },
    {
      id: 'staff-1',
      name: 'Staf Pendaftaran',
      username: 'staf.fo',
      email: 'staf@dentalmysdc.web.id',
      title: 'Front Office & Administrasi Pasien',
      roles: ['staff'],
      unitId: null,
      pinHash: hashSecret('345678'),
      active: true,
    },
  ];
}

const INITIAL_CONFIG = {
  profile: {
    name: 'Praktek Mandiri Dokter Gigi MYDSC',
    doctorName: 'drg. Miftah Nuralamsyah',
    sipNumber: '503/048/SIP-DG/DPMPTSP/2024',
    strNumber: '31.2.2.100.1.23.098765',
    address: 'Jl. Boulevard Utama No. 88, Cibubur, Jakarta Timur',
    phone: '021-87654321',
    whatsapp: '0812-3456-7890',
    email: 'kontak@dentalmysdc.web.id',
    website: 'https://dentalmysdc.web.id',
    logoUrl: null,
    footerNotes: 'Terima kasih atas kunjungan Anda. Menjaga senyum sehat Anda adalah komitmen utama kami.',
  },
  sessionsWeekday: [
    { session: 'A', name: 'Sesi Pagi (A)', startsAt: '09:00', endsAt: '12:00' },
    { session: 'B', name: 'Sesi Siang-Sore (B)', startsAt: '13:00', endsAt: '17:00' },
    { session: 'C', name: 'Sesi Malam (C)', startsAt: '18:30', endsAt: '21:00' },
  ],
  sessionsWeekend: [
    { session: 'A', name: 'Sesi Pagi (A)', startsAt: '09:30', endsAt: '13:00' },
    { session: 'B', name: 'Sesi Siang (B)', startsAt: '14:00', endsAt: '18:00' },
  ],
  services: INITIAL_SERVICES,
  walkInQuotaPercent: 30,
  bufferEndSessionMin: 15,
  lateToleranceMin: 15,
  activeUnitsPerDay: { senin: 2, selasa: 2, rabu: 2, kamis: 2, jumat: 2, sabtu: 2, minggu: 1 },
  closedDates: [],
  offlineOnlyMode: false,
  whatsappReminder: {
    enabled: false,
    leadTimeMinutes: 60,
    provider: 'n8n_webhook',
    endpointUrl: '',
    apiToken: '',
    senderPhone: '',
    messageTemplate:
      'Halo Kak *{nama}* 👋\n\nIni adalah pengingat otomatis dari *{klinik}*.\nJadwal janji temu pemeriksaan gigi Kakak untuk layanan *{layanan}* akan dimulai sekitar *1 jam lagi* (pukul *{jam} WIB*, {sesi}).\n\nMohon datang 10–15 menit lebih awal. Jika berhalangan hadir atau ingin ubah jadwal, silakan balas pesan ini ya Kak. Terima kasih! 🦷✨',
  },
};

const DEFAULT_DISPLAY_SETTINGS = {
  mode: 'standard',
  clinicName: 'Praktek Mandiri Dokter Gigi MYDSC',
  elements: {
    showLogo: true,
    showClinicName: true,
    showClock: true,
    showDoctorName: true,
    showNextList: true,
  },
  logoUrl: null,
  theme: { preset: 'teal', accent: '#0d9488', mode: 'dark' },
  showNextCount: 4,
  ticker: {
    enabled: true,
    items: [
      'Selamat datang di Praktek Mandiri Dokter Gigi MYDSC.',
      'Mohon perhatikan panggilan nomor antrean Anda pada layar.',
      'Konsultasikan keluhan gigi Anda secara teratur setiap 6 bulan sekali.',
    ],
    speed: 'normal',
  },
  voice: { enabled: true, voiceName: null, rate: 0.9, pitch: 1.0, volume: 1.0 },
  video: { enabled: false, items: [], volume: 0 },
  privacy: { showInitials: true, hideFullName: true },
};

function createInitialState() {
  return {
    queue: [],
    units: [
      { id: 1, name: 'Dental Unit 1', status: 'free', doctorName: 'drg. Miftah Nuralamsyah', current: null },
      { id: 2, name: 'Dental Unit 2', status: 'free', doctorName: 'drg. Yeyeh Nurwanti', current: null },
    ],
    appointments: [],
    patients: [],
    config: INITIAL_CONFIG,
    displaySettings: DEFAULT_DISPLAY_SETTINGS,
    users: buildInitialUsers(),
    accessLogs: [],
    invoices: [],
    whatsappLogs: [],
    lastCall: null,
    updatedAt: new Date().toISOString(),
  };
}

let db = createInitialState();

// Load or Seed DB & migrate any legacy plaintext PINs to scrypt hashes
function loadDb() {
  try {
    if (fs.existsSync(dbFilePath)) {
      const raw = fs.readFileSync(dbFilePath, 'utf8');
      const parsed = JSON.parse(raw);
      db = {
        ...createInitialState(),
        ...parsed,
        config: {
          ...INITIAL_CONFIG,
          ...(parsed.config || {}),
          whatsappReminder: {
            ...INITIAL_CONFIG.whatsappReminder,
            ...(parsed.config?.whatsappReminder || {}),
          },
        },
        displaySettings: { ...DEFAULT_DISPLAY_SETTINGS, ...(parsed.displaySettings || {}) },
        whatsappLogs: Array.isArray(parsed.whatsappLogs) ? parsed.whatsappLogs : [],
      };

      let migrated = false;
      const defaultUsernames = {
        'superadmin-1': { username: 'superadmin', email: 'admin@dentalmysdc.web.id' },
        'doc-1': { username: 'drg.miftah', email: 'miftah@dentalmysdc.web.id' },
        'doc-2': { username: 'drg.yeyeh', email: 'yeyeh@dentalmysdc.web.id' },
        'staff-1': { username: 'staf.fo', email: 'staf@dentalmysdc.web.id' },
      };
      if (Array.isArray(db.users)) {
        for (const u of db.users) {
          if (u.pin && !u.pinHash) {
            u.pinHash = hashSecret(u.pin);
            delete u.pin;
            migrated = true;
          } else if (u.pin !== undefined) {
            delete u.pin;
            migrated = true;
          }
          if (u.password && !u.passwordHash) {
            u.passwordHash = hashSecret(u.password);
            delete u.password;
            migrated = true;
          }
          const fallbackMeta = defaultUsernames[u.id];
          if (fallbackMeta) {
            if (!u.username) {
              u.username = fallbackMeta.username;
              migrated = true;
            }
            if (!u.email) {
              u.email = fallbackMeta.email;
              migrated = true;
            }
          }
        }
      }
      // One-time migration to introduce super_admin for owner (doc-1) and keep doc-2 focused on doctor role
      if (!db._roleMigratedV2 && Array.isArray(db.users)) {
        const doc1 = db.users.find((u) => u.id === 'doc-1');
        if (doc1 && Array.isArray(doc1.roles)) {
          if (!doc1.roles.includes('super_admin')) {
            doc1.roles = ['super_admin', ...doc1.roles.filter((r) => r !== 'admin')];
            migrated = true;
          }
        }
        const doc2 = db.users.find((u) => u.id === 'doc-2');
        if (doc2 && Array.isArray(doc2.roles) && doc2.roles.includes('admin') && !doc2.roles.includes('super_admin')) {
          doc2.roles = doc2.roles.filter((r) => r !== 'admin');
          if (doc2.roles.length === 0) doc2.roles = ['doctor'];
          migrated = true;
        }
        db._roleMigratedV2 = true;
        migrated = true;
      }

      // V3 migration: cleanly separate Super Admin (Owner) and Doctor accounts
      if (!db._roleMigratedV3 && Array.isArray(db.users)) {
        const hasDedicatedSuperAdmin = db.users.some(
          (u) => Array.isArray(u.roles) && u.roles.includes('super_admin') && !u.roles.includes('doctor')
        );
        const doc1 = db.users.find((u) => u.id === 'doc-1');

        if (!hasDedicatedSuperAdmin) {
          const superAdminEmail = 'admin@dentalmysdc.web.id';
          const emailTakenElsewhere = db.users.some(
            (u) => u.id !== 'doc-1' && u.email && u.email.toLowerCase() === superAdminEmail
          );
          const superAdminUser = {
            id: 'superadmin-1',
            name: 'Super Admin (Owner)',
            username: 'superadmin',
            email: emailTakenElsewhere ? 'owner@dentalmysdc.web.id' : superAdminEmail,
            title: 'Owner / Super Admin Klinik',
            roles: ['super_admin'],
            unitId: null,
            pinHash: hashSecret('999999'),
            active: true,
          };

          if (doc1 && doc1.passwordHash && doc1.email?.toLowerCase() === superAdminEmail) {
            superAdminUser.passwordHash = doc1.passwordHash;
            delete doc1.passwordHash;
          }

          db.users.unshift(superAdminUser);
          migrated = true;
        }

        if (doc1) {
          if (Array.isArray(doc1.roles) && doc1.roles.includes('super_admin')) {
            doc1.roles = ['doctor'];
          }
          if (!doc1.unitId) doc1.unitId = 1;
          if (!doc1.title || doc1.title.includes('Super Admin')) {
            doc1.title = 'Dokter Gigi · Dental Unit 1';
          }
          if (!doc1.email || doc1.email.toLowerCase() === 'admin@dentalmysdc.web.id') {
            doc1.email = 'miftah@dentalmysdc.web.id';
          }
          migrated = true;
        }

        db._roleMigratedV3 = true;
        migrated = true;
      }

      if (migrated) saveDb();

      console.log(`[MYDSC Dental] Database pusat berhasil dimuat: ${db.patients.length} pasien, ${db.queue.length} antrean.`);
      return;
    }
  } catch (err) {
    console.error('[MYDSC Dental] Gagal membaca db.json, menggunakan state baru:', err);
  }
  saveDb();
}

const displaySseClients = new Set();

function broadcastDisplayUpdate() {
  if (displaySseClients.size === 0) return;
  try {
    const payload = JSON.stringify(buildDisplayPayloadData());
    const frame = `event: display\ndata: ${payload}\n\n`;
    for (const clientRes of displaySseClients) {
      try {
        clientRes.write(frame);
      } catch {
        displaySseClients.delete(clientRes);
      }
    }
  } catch (err) {
    console.error('[MYDSC Dental] Gagal broadcast SSE display:', err);
  }
}

function saveDb() {
  try {
    db.updatedAt = new Date().toISOString();
    fs.writeFileSync(dbFilePath, JSON.stringify(db, null, 2), 'utf8');
    broadcastDisplayUpdate();
  } catch (err) {
    console.error('[MYDSC Dental] Gagal menyimpan ke db.json:', err);
  }
}

loadDb();

// -------------------------------------------------------------
// AUTHENTICATION & AUTHORIZATION MIDDLEWARE
// -------------------------------------------------------------
function verifyCookieMutationOrigin(req) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  if (req.headers['x-requested-with']) return true;
  const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  const origin = req.headers.origin;
  if (origin && reqHost) {
    try {
      return new URL(origin).host.toLowerCase() === reqHost;
    } catch {
      return false;
    }
  }
  return false;
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  let token = '';
  let authViaCookie = false;

  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME];
      authViaCookie = true;
    }
  }

  if (!token) {
    return res.status(401).json({ message: 'Sesi login diperlukan. Silakan masuk terlebih dahulu.' });
  }

  if (authViaCookie && !verifyCookieMutationOrigin(req)) {
    return res.status(403).json({ message: 'Permintaan lintas origin tidak diizinkan.' });
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    return res.status(401).json({ message: 'Sesi login tidak valid atau telah berakhir.' });
  }
  const user = (db.users || []).find((u) => u.id === payload.sub && u.active !== false);
  if (!user) {
    return res.status(401).json({ message: 'Akun pengguna sudah tidak aktif.' });
  }
  req.authUser = user;
  req.authJti = payload.jti;
  next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      const userRoles = Array.isArray(req.authUser?.roles) ? req.authUser.roles : [];
      const hasPermission =
        allowedRoles.some((r) => userRoles.includes(r)) ||
        (userRoles.includes('super_admin') && allowedRoles.includes('admin'));
      if (!hasPermission) {
        return res.status(403).json({ message: 'Anda tidak memiliki hak akses untuk tindakan ini.' });
      }
      next();
    });
  };
}

function isStaffOnlyUser(user) {
  const roles = user?.roles || [];
  return (
    roles.includes('staff') &&
    !roles.includes('doctor') &&
    !roles.includes('admin') &&
    !roles.includes('super_admin')
  );
}

function redactPatientForUser(patient, user) {
  if (!patient) return null;
  if (!isStaffOnlyUser(user)) return patient;
  return {
    id: patient.id,
    name: patient.name,
    age: patient.age,
    phone: patient.phone,
    visitCount: patient.visitCount,
    lastVisitAt: patient.lastVisitAt,
    allergies: null,
    medicalConditions: null,
    treatmentPlans: [],
    informedConsents: [],
    visits: (patient.visits || []).map((v) => ({
      visitId: v.visitId,
      date: v.date,
      session: v.session,
      service: v.service,
      note: null,
    })),
  };
}

function recordServerAccessLog(userName, action, patientId, patientName) {
  if (!Array.isArray(db.accessLogs)) db.accessLogs = [];
  db.accessLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    userName: userName || 'Dokter / Staf',
    action: action || 'view',
    patientId: patientId || '-',
    patientName: patientName || '-',
  });
  if (db.accessLogs.length > 200) {
    db.accessLogs = db.accessLogs.slice(0, 200);
  }
}

function sanitizeConfigForCaller(config, user) {
  const isAdmin = Boolean(user?.roles?.includes('super_admin') || user?.roles?.includes('admin'));
  if (isAdmin) return config;
  const copy = JSON.parse(JSON.stringify(config || INITIAL_CONFIG));
  if (copy.whatsappReminder) {
    copy.whatsappReminder = {
      ...copy.whatsappReminder,
      apiToken: '',
      endpointUrl: '',
    };
  }
  return copy;
}

function createDraftInvoiceIfMissing(queueItem, treatmentNote) {
  if (!queueItem) return;
  if (!Array.isArray(db.invoices)) db.invoices = [];
  const exists = db.invoices.some((i) => i.visitId === queueItem.id);
  if (exists) return;
  const basePrice = queueItem.service?.price || 150000;
  db.invoices.unshift({
    id: `inv-${Date.now().toString().slice(-5)}`,
    visitId: queueItem.id,
    queueNo: queueItem.queueNo,
    patientId: queueItem.patientId,
    patientName: queueItem.patientName,
    date: new Date().toISOString().slice(0, 10),
    session: queueItem.session,
    serviceName: queueItem.service?.name || 'Pemeriksaan Gigi',
    items: [
      {
        id: `bi-${Date.now()}`,
        name: queueItem.service?.name || 'Pemeriksaan Gigi',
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
    notes: treatmentNote ? `Tindakan: ${treatmentNote}` : undefined,
    createdAt: new Date().toISOString(),
  });
}

// -------------------------------------------------------------
// PUBLIC ROUTES (SANITIZED FOR /cek, /daftar, /tv)
// -------------------------------------------------------------
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'MYDSC Dental Central Server',
    serverTime: new Date().toISOString(),
  });
});

app.get('/api/auth/users', (req, res) => {
  const users = (db.users || [])
    .filter((u) => u.active !== false)
    .map((u) => ({
      id: u.id,
      name: u.name,
      title: u.title,
      roles: u.roles,
      unitId: u.unitId,
    }));
  res.json(users);
});

app.get('/api/auth/status', (req, res) => {
  const envPasscodeSet = Boolean(process.env.CLINIC_ADMIN_PASSCODE && process.env.CLINIC_ADMIN_PASSCODE.trim().length > 0);
  const adminHashSet = (db.users || []).some(
    (u) => (u.roles?.includes('super_admin') || u.roles?.includes('admin')) && Boolean(u.passwordHash)
  );
  res.json({
    emailPasswordConfigured: envPasscodeSet || adminHashSet,
    adminClaimRequired: !envPasscodeSet && !adminHashSet,
  });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.authUser) });
});

// One-time bootstrap claim for Admin password when env passcode is unset
app.post('/api/auth/claim-admin-password', (req, res) => {
  const envPasscode = (process.env.CLINIC_ADMIN_PASSCODE || '').trim();
  const alreadyClaimed = (db.users || []).some(
    (u) => (u.roles?.includes('super_admin') || u.roles?.includes('admin')) && Boolean(u.passwordHash)
  );
  if (envPasscode || alreadyClaimed) {
    return res.status(409).json({ message: 'Sandi Admin sudah dikonfigurasi sebelumnya.' });
  }

  const { email, username, password } = req.body || {};
  if (!password || typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ message: 'Kata sandi Admin minimal 8 karakter.' });
  }

  const primaryAdmin =
    (db.users || []).find((u) => (u.roles?.includes('super_admin') || u.roles?.includes('admin')) && u.active !== false) ||
    db.users?.[0];
  if (!primaryAdmin) {
    return res.status(404).json({ message: 'Akun admin tidak ditemukan.' });
  }

  const rawIdentifier = typeof username === 'string' && username.trim()
    ? username.trim().toLowerCase()
    : (typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : '');

  if (rawIdentifier.includes('@')) {
    primaryAdmin.email = rawIdentifier;
  } else if (rawIdentifier) {
    primaryAdmin.username = rawIdentifier;
  }
  if (!primaryAdmin.email) {
    primaryAdmin.email = 'admin@dentalmysdc.web.id';
  }
  if (!primaryAdmin.username) {
    primaryAdmin.username = 'superadmin';
  }

  primaryAdmin.passwordHash = hashSecret(password);
  primaryAdmin.lastLoginAt = new Date().toISOString();
  saveDb();

  const token = issueSessionToken(primaryAdmin);
  setSessionCookie(req, res, token);
  res.status(201).json({ token, user: sanitizeUser(primaryAdmin) });
});

app.post('/api/auth/login', (req, res) => {
  const ip = getClientIp(req);
  const { userId, doctorId, pin, username, email, password } = req.body || {};
  const targetId = userId || doctorId;
  const identifier = String(username || email || '').trim().toLowerCase();
  const rateKey = `login:${ip}:${String(targetId || identifier || 'unknown')}`;
  const MAX_FAILS = 5;
  const WINDOW_MS = 5 * 60 * 1000;

  const existingFails = (rateBuckets.get(rateKey) || []).filter((ts) => Date.now() - ts < WINDOW_MS);
  if (existingFails.length >= MAX_FAILS) {
    return res.status(429).json({
      message: 'Terlalu banyak percobaan masuk yang gagal. Silakan tunggu 5 menit.',
    });
  }

  if (targetId && pin) {
    const user = (db.users || []).find((u) => u.id === targetId && u.active !== false);
    if (!user || !verifySecret(String(pin), user.pinHash)) {
      recordFailedAttempt(rateKey, WINDOW_MS);
      return res.status(401).json({ message: 'PIN tidak cocok untuk pengguna ini.' });
    }
    clearRateLimit(rateKey);
    user.lastLoginAt = new Date().toISOString();
    saveDb();
    const token = issueSessionToken(user);
    setSessionCookie(req, res, token);
    return res.json({ token, user: sanitizeUser(user) });
  }

  if (identifier && password) {
    const candidatePassword = String(password);

    // Match active user by username or email
    let user = (db.users || []).find(
      (u) =>
        u.active !== false &&
        ((u.username && u.username.toLowerCase() === identifier) ||
          (u.email && u.email.toLowerCase() === identifier))
    );
    if (!user && (identifier === 'admin@dentalmysdc.web.id' || identifier === 'admin')) {
      user = (db.users || []).find(
        (u) => u.active !== false && (u.roles?.includes('super_admin') || u.roles?.includes('admin'))
      );
    }

    const envPasscode = (process.env.CLINIC_ADMIN_PASSCODE || '').trim();
    let verified = false;
    const isEnvAdminUser = Boolean(user && (user.roles?.includes('super_admin') || user.roles?.includes('admin')));

    if (user && envPasscode && isEnvAdminUser && safeEqualStrings(candidatePassword, envPasscode)) {
      verified = true;
    } else if (user && user.passwordHash && verifySecret(candidatePassword, user.passwordHash)) {
      verified = true;
    }

    if (!user || !verified) {
      recordFailedAttempt(rateKey, WINDOW_MS);
      return res.status(401).json({
        message: 'Username/email atau kata sandi salah (atau sandi akun belum diatur oleh Super Admin).',
      });
    }

    clearRateLimit(rateKey);
    user.lastLoginAt = new Date().toISOString();
    saveDb();
    const token = issueSessionToken(user);
    setSessionCookie(req, res, token);
    return res.json({ token, user: sanitizeUser(user) });
  }

  res.status(400).json({ message: 'Parameter login tidak lengkap (isi Username/Email & Kata Sandi atau PIN).' });
});

app.post('/api/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const cookies = parseCookies(req.headers.cookie);
  const cookieTok = cookies[SESSION_COOKIE_NAME] || '';
  const payload = verifySessionToken(bearer || cookieTok);
  if (payload?.jti) {
    revokedTokenJtis.add(payload.jti);
  }
  clearSessionCookie(req, res);
  res.json({ success: true });
});

// Sanitized public clinic config (for /daftar walk-in page, NO secrets/tokens)
app.get('/api/public/config', (req, res) => {
  const cfg = db.config || INITIAL_CONFIG;
  res.json({
    profile: cfg.profile,
    sessionsWeekday: cfg.sessionsWeekday,
    sessionsWeekend: cfg.sessionsWeekend,
    services: cfg.services,
    walkInQuotaPercent: cfg.walkInQuotaPercent,
    bufferEndSessionMin: cfg.bufferEndSessionMin,
    lateToleranceMin: cfg.lateToleranceMin,
    activeUnitsPerDay: cfg.activeUnitsPerDay,
    closedDates: cfg.closedDates,
    offlineOnlyMode: cfg.offlineOnlyMode,
  });
});

// Sanitized public queue (no phones, no patientIds, masked names)
app.get('/api/public/queue', (req, res) => {
  const hideFull = db.displaySettings?.privacy?.hideFullName !== false;
  const { session } = req.query;
  let items = [...(db.queue || [])];
  if (session) {
    items = items.filter((q) => q.session === session);
  }
  const sanitized = items.map((q) => ({
    id: q.id,
    queueNo: q.queueNo,
    session: q.session,
    patientId: '',
    patientName: maskPatientName(q.patientName, hideFull),
    age: 0,
    service: {
      id: q.service?.id || 'srv-1',
      name: q.service?.name || 'Pemeriksaan Gigi',
      durationMin: q.service?.durationMin || 15,
      price: 0,
    },
    status: q.status,
    urgent: Boolean(q.urgent),
    source: q.source || 'walkin',
    estCallAt: q.estCallAt,
    unitId: q.unitId || null,
    calledAt: q.calledAt || null,
    startedAt: q.startedAt || null,
    finishedAt: q.finishedAt || null,
  }));
  res.json(sanitized);
});

// Public queue lookup by queueNo, phone digits (>=4), or name (>=2 chars) without exposing patient directory
app.get('/api/public/queue/lookup', (req, res) => {
  const qRaw = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!qRaw) return res.json([]);
  const qLower = qRaw.toLowerCase();
  const cleanDigits = qLower.replace(/\D/g, '');
  const hideFull = db.displaySettings?.privacy?.hideFullName !== false;

  const matched = (db.queue || []).filter((item) => {
    const matchesQueueNo = String(item.queueNo || '').toLowerCase() === qLower;
    const matchesName = qLower.length >= 2 && String(item.patientName || '').toLowerCase().includes(qLower);
    const patient = (db.patients || []).find((p) => p.id === item.patientId);
    const patientPhoneDigits = patient?.phone ? String(patient.phone).replace(/\D/g, '') : '';
    const matchesPhone = cleanDigits.length >= 4 && patientPhoneDigits.includes(cleanDigits);
    return matchesQueueNo || matchesName || matchesPhone;
  });

  res.json(
    matched.map((q) => ({
      id: q.id,
      queueNo: q.queueNo,
      session: q.session,
      patientId: '',
      patientName: maskPatientName(q.patientName, hideFull),
      age: 0,
      service: {
        id: q.service?.id || 'srv-1',
        name: q.service?.name || 'Pemeriksaan Gigi',
        durationMin: q.service?.durationMin || 15,
        price: 0,
      },
      status: q.status,
      urgent: Boolean(q.urgent),
      source: q.source || 'walkin',
      estCallAt: q.estCallAt,
      unitId: q.unitId || null,
      calledAt: q.calledAt || null,
      startedAt: q.startedAt || null,
      finishedAt: q.finishedAt || null,
    }))
  );
});

app.get('/api/public/units', (req, res) => {
  const showDoctor = db.displaySettings?.elements?.showDoctorName !== false;
  res.json(
    (db.units || []).map((u) => ({
      id: u.id,
      name: u.name,
      status: u.status,
      doctorName: showDoctor ? u.doctorName : null,
      current: u.current
        ? {
            id: u.current.id,
            queueNo: u.current.queueNo,
            session: u.current.session,
            status: u.current.status,
            patientName: maskPatientName(u.current.patientName, true),
          }
        : null,
    }))
  );
});

function buildDisplayPayloadData() {
  const settings = db.displaySettings || DEFAULT_DISPLAY_SETTINGS;
  const nextQueue = (db.queue || [])
    .filter((q) => q.status === 'scheduled' || q.status === 'arrived')
    .sort((a, b) => {
      if (a.urgent && !b.urgent) return -1;
      if (!a.urgent && b.urgent) return 1;
      return String(a.queueNo).localeCompare(String(b.queueNo));
    })
    .slice(0, settings.showNextCount || 4)
    .map((q) => ({ queueNo: q.queueNo }));

  const displayUnits = (db.units || []).map((u) => {
    let initials = null;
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
      doctorName: settings.elements?.showDoctorName ? u.doctorName : null,
      currentQueueNo: u.current ? u.current.queueNo : null,
      initials,
    };
  });

  return {
    units: displayUnits,
    next: nextQueue,
    lastCall: db.lastCall
      ? {
          queueNo: db.lastCall.queueNo,
          unitId: db.lastCall.unitId,
          at: db.lastCall.at,
          recalled: Boolean(db.lastCall.recalled),
        }
      : null,
    settings,
    serverTime: new Date().toISOString(),
  };
}

// Display TV (formatted DisplayPayload, no full patient PII)
app.get('/api/display', (req, res) => {
  res.json(buildDisplayPayloadData());
});

// Display TV Real-time Server-Sent Events (SSE) stream
app.get('/api/display/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  displaySseClients.add(res);
  try {
    res.write(`event: display\ndata: ${JSON.stringify(buildDisplayPayloadData())}\n\n`);
  } catch {
    displaySseClients.delete(res);
    return;
  }

  const heartbeat = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
      displaySseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    displaySseClients.delete(res);
  });
});

app.get('/api/display/settings', (req, res) => {
  res.json(db.displaySettings || DEFAULT_DISPLAY_SETTINGS);
});

// Helper kalkulasi sesi & estimasi waktu (berdasarkan jadwal buka/tutup & buffer di config)
function computeServerWalkinSchedule(config, queue) {
  const dayKeys = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];
  const now = new Date();
  const wibParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const getPart = (t) => wibParts.find((p) => p.type === t)?.value || '00';
  const dateStr = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
  let hr = parseInt(getPart('hour'), 10);
  if (hr === 24) hr = 0;
  const min = parseInt(getPart('minute'), 10);
  const currentMinutes = hr * 60 + min;

  const wibDate = new Date(`${dateStr}T12:00:00+07:00`);
  const dayIdx = wibDate.getUTCDay();
  const dayKey = dayKeys[dayIdx] || 'senin';
  const isWeekend = dayIdx === 0 || dayIdx === 6;

  const toMins = (hhmm) => {
    const [h, m] = (hhmm || '09:00').split(':').map((v) => parseInt(v, 10));
    return (isNaN(h) ? 9 : h) * 60 + (isNaN(m) ? 0 : m);
  };
  const toHHMM = (totalMins) => {
    const c = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
    return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`;
  };

  const sessions = (isWeekend ? config.sessionsWeekend : config.sessionsWeekday) || [];
  const bufferMin = Math.max(0, Number(config.bufferEndSessionMin) || 0);
  const activeUnits = Math.max(1, Number(config.activeUnitsPerDay?.[dayKey]) || 1);

  let selected = sessions[0] || { session: 'B', name: 'Sesi Siang-Sore (B)', startsAt: '13:00', endsAt: '17:00' };
  for (const s of sessions) {
    const sMin = toMins(s.startsAt);
    const eMin = Math.max(sMin, toMins(s.endsAt) - bufferMin);
    if (currentMinutes <= eMin) {
      selected = s;
      break;
    }
    selected = s;
  }

  const startMin = toMins(selected.startsAt);
  const endMin = toMins(selected.endsAt);
  const effectiveEndMin = Math.max(startMin, endMin - bufferMin);

  const activeAhead = (queue || []).filter(
    (q) => q.session === selected.session && ['scheduled', 'arrived', 'called', 'in_treatment'].includes(q.status)
  );
  const totalAheadMinutes = activeAhead.reduce((sum, q) => sum + (q.service?.durationMin || 15), 0);
  const parallelWait = Math.floor(totalAheadMinutes / activeUnits);

  const baseMin = currentMinutes > startMin && currentMinutes <= effectiveEndMin ? currentMinutes : startMin;
  const estMin = Math.min(Math.max(baseMin + parallelWait, startMin), effectiveEndMin);

  return {
    dateStr,
    targetSession: selected.session,
    estCallAt: toHHMM(estMin),
  };
}

app.get('/api/availability', (req, res) => {
  const dateStr = typeof req.query.date === 'string' ? req.query.date : new Date().toISOString().slice(0, 10);
  const d = new Date(`${dateStr}T12:00:00+07:00`);
  const dayIdx = d.getUTCDay();
  const isWeekend = dayIdx === 0 || dayIdx === 6;
  const sessions = (isWeekend ? db.config.sessionsWeekend : db.config.sessionsWeekday) || [];
  const bufferMin = Math.max(0, Number(db.config.bufferEndSessionMin) || 0);
  const dayKeys = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];
  const activeUnits = Math.max(1, Number(db.config.activeUnitsPerDay?.[dayKeys[dayIdx]]) || 1);
  const toMins = (hhmm) => {
    const [h, m] = (hhmm || '09:00').split(':').map((v) => parseInt(v, 10));
    return (isNaN(h) ? 9 : h) * 60 + (isNaN(m) ? 0 : m);
  };

  const result = sessions.map((s) => {
    const totalUnitMin = Math.max(0, (toMins(s.endsAt) - toMins(s.startsAt) - bufferMin) * activeUnits);
    const bookedMin = db.queue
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
  res.json(result);
});

// Public Walkin Registration (Rate-limited, spam-checked, returns ONLY caller's ticket)
app.post('/api/walkin', (req, res) => {
  const ip = getClientIp(req);
  if (!checkRateLimit(`walkin:${ip}`, 15, 10 * 60 * 1000)) {
    return res.status(429).json({ message: 'Terlalu banyak permintaan pendaftaran dari perangkat ini. Coba lagi beberapa menit lagi.' });
  }

  const { patientName, age, phone, serviceId, preferredUnitId, hp_field } = req.body || {};
  if (hp_field) {
    return res.status(400).json({ message: 'Permintaan tidak valid.' });
  }
  if (!patientName || typeof patientName !== 'string' || !patientName.trim()) {
    return res.status(400).json({ message: 'Nama pasien wajib diisi.' });
  }

  const scheduleInfo = computeServerWalkinSchedule(db.config, db.queue);
  if (Array.isArray(db.config.closedDates) && db.config.closedDates.includes(scheduleInfo.dateStr)) {
    return res.status(400).json({ message: 'Mohon maaf, klinik sedang tutup pada tanggal hari ini.' });
  }
  if ((db.config.walkInQuotaPercent ?? 30) <= 0) {
    return res.status(400).json({ message: 'Pendaftaran walk-in mandiri sedang ditutup sesuai kebijakan kuota klinik.' });
  }

  const svc = db.config.services.find((s) => s.id === serviceId) || db.config.services[0];
  const targetSession = scheduleInfo.targetSession;
  const cleanPhone = typeof phone === 'string' ? phone.trim() : null;

  let patient = db.patients.find((p) => cleanPhone && p.phone === cleanPhone);
  if (!patient) {
    patient = {
      id: `pat-${Date.now()}`,
      name: patientName.trim().slice(0, 120),
      age: Math.max(1, Math.min(120, Number(age) || 25)),
      phone: cleanPhone || null,
      visitCount: 1,
      lastVisitAt: null,
      allergies: null,
      medicalConditions: null,
      visits: [],
    };
    db.patients.push(patient);
  }

  const existingInSession = db.queue.filter((q) => q.session === targetSession);
  const queueNo = `${targetSession}${String(existingInSession.length + 1).padStart(2, '0')}`;

  const newQueueItem = {
    id: `q-${Date.now()}`,
    queueNo,
    session: targetSession,
    patientId: patient.id,
    patientName: patient.name,
    age: patient.age,
    service: svc,
    status: 'scheduled',
    urgent: false,
    source: 'walkin',
    estCallAt: scheduleInfo.estCallAt,
    unitId: preferredUnitId || null,
    calledAt: null,
    startedAt: null,
    finishedAt: null,
    visitCount: patient.visitCount || 1,
  };

  db.queue.push(newQueueItem);
  saveDb();

  console.log(`[MYDSC Central] Pasien Walk-in baru didaftarkan: ${queueNo}`);
  res.json({
    queueNo: newQueueItem.queueNo,
    session: newQueueItem.session,
    estCallAt: newQueueItem.estCallAt,
  });
});

// -------------------------------------------------------------
// PROTECTED CLINICAL, QUEUE, BILLING & ADMIN API ROUTES
// -------------------------------------------------------------

// Full state sync (Super Admin Only, strips credential hashes)
app.get('/api/sync/state', requireRole('super_admin'), (req, res) => {
  res.json({
    ...db,
    users: (db.users || []).map(sanitizeUser),
  });
});

app.post('/api/sync/state', requireRole('super_admin'), (req, res) => {
  if (req.body && typeof req.body === 'object') {
    const { users: _ignoredUsers, ...safeBody } = req.body;
    db = { ...db, ...safeBody, updatedAt: new Date().toISOString() };
    saveDb();
    res.json({ success: true, updatedAt: db.updatedAt });
  } else {
    res.status(400).json({ error: 'Invalid state payload' });
  }
});

// Central Database Management (Super Admin Only)
app.get('/api/database/stats', requireRole('super_admin'), (req, res) => {
  let bytes = 0;
  try {
    if (fs.existsSync(dbFilePath)) {
      bytes = fs.statSync(dbFilePath).size;
    } else {
      bytes = Buffer.byteLength(JSON.stringify(db), 'utf8');
    }
  } catch {
    bytes = Buffer.byteLength(JSON.stringify(db), 'utf8');
  }
  const visitsTotal = (db.patients || []).reduce(
    (acc, p) => acc + (Array.isArray(p.visits) ? p.visits.length : 0),
    0
  );
  res.json({
    storageBytes: bytes,
    storageKb: Number((bytes / 1024).toFixed(1)),
    patientsCount: (db.patients || []).length,
    visitsCount: visitsTotal,
    invoicesCount: (db.invoices || []).length,
    appointmentsCount: (db.appointments || []).length,
    queueCount: (db.queue || []).length,
    storageEngine: 'server_json',
    lastUpdated: new Date(db.updatedAt || Date.now()).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  });
});

app.post('/api/database/restore', requireRole('super_admin'), (req, res) => {
  const payload = req.body?.database || req.body;
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.patients)) {
    return res.status(400).json({
      message: 'Format file cadangan tidak valid (daftar pasien tidak ditemukan).',
    });
  }

  if (payload.config?.whatsappReminder?.endpointUrl) {
    try {
      payload.config.whatsappReminder.endpointUrl = validateSafeWebhookUrl(
        payload.config.whatsappReminder.endpointUrl
      );
    } catch (err) {
      return res.status(400).json({
        message: err instanceof Error ? err.message : 'URL Webhook dalam file cadangan tidak valid.',
      });
    }
  }

  // Restore clinic operational & clinical records while preserving server credential hashes (db.users)
  db.patients = payload.patients;
  if (Array.isArray(payload.queue)) db.queue = payload.queue;
  if (Array.isArray(payload.appointments)) db.appointments = payload.appointments;
  if (Array.isArray(payload.invoices)) db.invoices = payload.invoices;
  if (Array.isArray(payload.accessLogs)) db.accessLogs = payload.accessLogs;
  if (Array.isArray(payload.whatsappLogs)) db.whatsappLogs = payload.whatsappLogs;
  if (Array.isArray(payload.units)) db.units = payload.units;
  if (payload.config && typeof payload.config === 'object') {
    db.config = {
      ...INITIAL_CONFIG,
      ...payload.config,
      whatsappReminder: {
        ...INITIAL_CONFIG.whatsappReminder,
        ...(payload.config.whatsappReminder || {}),
      },
    };
  }
  if (payload.displaySettings && typeof payload.displaySettings === 'object') {
    db.displaySettings = { ...DEFAULT_DISPLAY_SETTINGS, ...payload.displaySettings };
  }
  db.lastCall = payload.lastCall || null;
  saveDb();

  res.json({ success: true, updatedAt: db.updatedAt });
});

app.post('/api/database/clean-production', requireRole('super_admin'), (req, res) => {
  db.patients = [];
  db.queue = [];
  db.appointments = [];
  db.invoices = [];
  db.accessLogs = [];
  db.whatsappLogs = [];
  db.lastCall = null;
  db.units = (db.units || []).map((u) => ({
    ...u,
    status: 'free',
    current: null,
  }));
  saveDb();
  res.json({ success: true, updatedAt: db.updatedAt });
});

// Authenticated Queue & Units
app.get('/api/queue', requireAuth, (req, res) => {
  const { session } = req.query;
  let items = [...(db.queue || [])];
  if (session) {
    items = items.filter((q) => q.session === session);
  }
  res.json(items);
});

app.get('/api/units', requireAuth, (req, res) => {
  res.json(db.units || []);
});

app.patch('/api/units/:id/status', requireRole('admin', 'doctor'), (req, res) => {
  const unitId = Number(req.params.id);
  const { status } = req.body || {};
  if (!['free', 'busy', 'break', 'closed'].includes(status)) {
    return res.status(400).json({ message: 'Status unit tidak valid.' });
  }
  const unit = db.units.find((u) => u.id === unitId);
  if (!unit) return res.status(404).json({ message: 'Unit tidak ditemukan' });
  unit.status = status;
  if (status === 'break' || status === 'closed') {
    unit.current = null;
  }
  saveDb();
  res.json(unit);
});

function pickNextPatientForUnit(unitId) {
  const unit = db.units.find((u) => u.id === unitId);
  if (!unit) return null;

  const pendingList = db.queue.filter(
    (q) => q.status === 'scheduled' || q.status === 'arrived'
  );
  if (pendingList.length === 0) return { empty: true };

  pendingList.sort((a, b) => {
    if (a.urgent && !b.urgent) return -1;
    if (!a.urgent && b.urgent) return 1;
    if (a.status === 'arrived' && b.status !== 'arrived') return -1;
    if (a.status !== 'arrived' && b.status === 'arrived') return 1;
    return String(a.queueNo).localeCompare(String(b.queueNo));
  });

  const nextPatient = pendingList[0];
  nextPatient.status = 'called';
  nextPatient.unitId = unitId;
  nextPatient.calledAt = new Date().toISOString();

  unit.status = 'busy';
  unit.current = nextPatient;

  db.lastCall = {
    queueNo: nextPatient.queueNo,
    unitId,
    doctorName: unit.doctorName || 'Dokter Klinik',
    patientName: nextPatient.patientName,
    at: nextPatient.calledAt,
    recalled: false,
  };

  saveDb();
  return nextPatient;
}

app.post('/api/units/:id/call-next', requireRole('doctor'), (req, res) => {
  const unitId = Number(req.params.id);
  const result = pickNextPatientForUnit(unitId);
  if (!result) return res.status(404).json({ message: 'Unit tidak ditemukan' });
  res.json(result);
});

app.post('/api/units/:id/finish-and-next', requireRole('doctor'), (req, res) => {
  const unitId = Number(req.params.id);
  const unit = db.units.find((u) => u.id === unitId);
  if (!unit) return res.status(404).json({ message: 'Unit tidak ditemukan' });

  const { note } = req.body || {};
  if (unit.current) {
    const currentPatient = db.queue.find((q) => q.id === unit.current.id);
    if (currentPatient) {
      currentPatient.status = 'done';
      currentPatient.finishedAt = new Date().toISOString();

      if (note) {
        const patient = db.patients.find((p) => p.id === currentPatient.patientId);
        if (patient) {
          patient.visitCount = (patient.visitCount || 0) + 1;
          patient.lastVisitAt = currentPatient.finishedAt;
          if (!patient.visits) patient.visits = [];
          patient.visits.unshift({
            visitId: currentPatient.id,
            date: new Date().toISOString().slice(0, 10),
            session: currentPatient.session,
            service: currentPatient.service,
            note: {
              visitId: currentPatient.id,
              chiefComplaint: note.chiefComplaint || '',
              treatment: note.treatment || '',
              notes: note.notes || '',
              followUp: note.followUp || null,
              createdAt: currentPatient.finishedAt,
              teeth: note.teeth || [],
              doctorName: note.doctorName || unit.doctorName || req.authUser.name,
              prescriptions: note.prescriptions || [],
            },
          });
        }
      }
      createDraftInvoiceIfMissing(currentPatient, note?.treatment);
    }
    unit.current = null;
    unit.status = 'free';
  }

  saveDb();
  const nextResult = pickNextPatientForUnit(unitId);
  res.json(nextResult || { empty: true });
});

// Visit Actions
app.post('/api/visits/:id/arrive', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const item = db.queue.find((q) => q.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Pasien tidak ditemukan' });
  item.status = 'arrived';
  saveDb();
  res.json(item);
});

app.post('/api/visits/:id/call', requireRole('doctor'), (req, res) => {
  const item = db.queue.find((q) => q.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Pasien tidak ditemukan' });

  const { unitId } = req.body || {};
  item.status = 'called';
  item.calledAt = new Date().toISOString();
  if (unitId) item.unitId = Number(unitId);

  const unit = item.unitId ? db.units.find((u) => u.id === item.unitId) : null;
  db.lastCall = {
    queueNo: item.queueNo,
    unitId: item.unitId || 1,
    doctorName: unit?.doctorName || req.authUser.name,
    patientName: item.patientName,
    at: item.calledAt,
    recalled: false,
  };

  if (unit) {
    unit.status = 'busy';
    unit.current = item;
  }

  saveDb();
  res.json(item);
});

app.post('/api/visits/:id/recall', requireRole('doctor'), (req, res) => {
  const item = db.queue.find((q) => q.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Pasien tidak ditemukan' });

  item.status = 'called';
  item.calledAt = new Date().toISOString();
  if (item.unitId) {
    const unit = db.units.find((u) => u.id === item.unitId);
    db.lastCall = {
      queueNo: item.queueNo,
      unitId: item.unitId,
      doctorName: unit?.doctorName || req.authUser.name,
      patientName: item.patientName,
      at: item.calledAt,
      recalled: true,
    };
  }
  saveDb();
  res.json(item);
});

app.post('/api/visits/:id/start', requireRole('doctor'), (req, res) => {
  const item = db.queue.find((q) => q.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Pasien tidak ditemukan' });

  item.status = 'in_treatment';
  item.startedAt = new Date().toISOString();

  if (item.unitId) {
    const unit = db.units.find((u) => u.id === item.unitId);
    if (unit) {
      unit.status = 'busy';
      unit.current = item;
    }
  }

  saveDb();
  res.json(item);
});

app.post('/api/visits/:id/finish', requireRole('doctor'), (req, res) => {
  const item = db.queue.find((q) => q.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Pasien tidak ditemukan' });

  item.status = 'done';
  item.finishedAt = new Date().toISOString();

  if (item.unitId) {
    const unit = db.units.find((u) => u.id === item.unitId);
    if (unit && unit.current?.id === item.id) {
      unit.current = null;
      unit.status = 'free';
    }
  }

  const { note } = req.body || {};
  if (note) {
    const patient = db.patients.find((p) => p.id === item.patientId);
    if (patient) {
      patient.visitCount = (patient.visitCount || 0) + 1;
      patient.lastVisitAt = item.finishedAt;
      if (!patient.visits) patient.visits = [];
      patient.visits.unshift({
        visitId: item.id,
        date: new Date().toISOString().slice(0, 10),
        session: item.session,
        service: item.service,
        note: {
          visitId: item.id,
          chiefComplaint: note.chiefComplaint || '',
          treatment: note.treatment || '',
          notes: note.notes || '',
          followUp: note.followUp || null,
          createdAt: item.finishedAt,
          teeth: note.teeth || [],
          doctorName: note.doctorName || req.authUser.name,
          prescriptions: note.prescriptions || [],
        },
      });
      recordServerAccessLog(req.authUser.name, 'create', patient.id, patient.name);
    }
  }

  createDraftInvoiceIfMissing(item, note?.treatment);
  saveDb();
  res.json(item);
});

app.post('/api/visits/:id/cancel', requireRole('admin', 'doctor'), (req, res) => {
  const item = db.queue.find((q) => q.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Pasien tidak ditemukan' });
  item.status = 'cancelled';
  if (item.unitId) {
    const unit = db.units.find((u) => u.id === item.unitId);
    if (unit && unit.current?.id === item.id) {
      unit.current = null;
      unit.status = 'free';
    }
  }
  saveDb();
  res.json(item);
});

app.post('/api/visits/:id/skip', requireRole('doctor'), (req, res) => {
  const item = db.queue.find((q) => q.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Pasien tidak ditemukan' });
  item.status = 'skipped';
  if (item.unitId) {
    const unit = db.units.find((u) => u.id === item.unitId);
    if (unit && unit.current?.id === item.id) {
      unit.current = null;
      unit.status = 'free';
    }
  }
  saveDb();
  res.json(item);
});

app.post('/api/visits/:id/urgent', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const item = db.queue.find((q) => q.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Pasien tidak ditemukan' });
  item.urgent = Boolean(req.body?.urgent);
  saveDb();
  res.json(item);
});

app.post('/api/visits/:id/note', requireRole('doctor'), (req, res) => {
  const visitId = req.params.id;
  const noteData = req.body || {};
  const item = db.queue.find((q) => q.id === visitId);
  const newNote = {
    visitId,
    chiefComplaint: noteData.chiefComplaint || '',
    treatment: noteData.treatment || '',
    notes: noteData.notes || '',
    followUp: noteData.followUp || null,
    createdAt: new Date().toISOString(),
    teeth: noteData.teeth || [],
    doctorName: noteData.doctorName || req.authUser.name,
  };

  if (item) {
    const patient = db.patients.find((p) => p.id === item.patientId);
    if (patient) {
      if (!patient.visits) patient.visits = [];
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
      recordServerAccessLog(req.authUser.name, 'update', patient.id, patient.name);
    }
  }
  saveDb();
  res.json(newNote);
});

app.put('/api/visits/:id/prescriptions', requireRole('doctor'), (req, res) => {
  const visitId = req.params.id;
  const { prescriptions } = req.body || {};
  for (const p of db.patients || []) {
    const v = (p.visits || []).find((vis) => vis.visitId === visitId);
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
          doctorName: req.authUser.name,
        };
      }
      v.note.prescriptions = Array.isArray(prescriptions) ? prescriptions : [];
      recordServerAccessLog(req.authUser.name, 'update', p.id, p.name);
      break;
    }
  }
  saveDb();
  res.json({ success: true });
});

// Patients & Medical Records (Strict RBAC + Redaction for Staff)
app.get('/api/patients', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const { q, full } = req.query;
  let list = [...(db.patients || [])];
  if (q && typeof q === 'string') {
    const query = q.toLowerCase().trim();
    list = list.filter((p) => p.name.toLowerCase().includes(query) || (p.phone && p.phone.includes(query)));
  }

  if (full === 'true') {
    return res.json(list.map((p) => redactPatientForUser(p, req.authUser)));
  }

  res.json(
    list.map((p) => ({
      id: p.id,
      name: p.name,
      age: p.age,
      phone: p.phone,
      visitCount: p.visitCount,
      lastVisitAt: p.lastVisitAt,
    }))
  );
});

app.get('/api/patients/:id', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const patient = db.patients.find((p) => p.id === req.params.id);
  if (!patient) return res.status(404).json({ message: 'Pasien tidak ditemukan' });
  if (!isStaffOnlyUser(req.authUser)) {
    recordServerAccessLog(req.authUser.name, 'view', patient.id, patient.name);
    saveDb();
  }
  res.json(redactPatientForUser(patient, req.authUser));
});

app.post('/api/patients', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const { name, age, phone, allergies, medicalConditions } = req.body || {};
  const allowClinical = !isStaffOnlyUser(req.authUser);
  const newPat = {
    id: `pat-${Date.now()}`,
    name: (name || 'Pasien Baru').trim(),
    age: Number(age) || 25,
    phone: phone || null,
    allergies: allowClinical ? allergies || null : null,
    medicalConditions: allowClinical ? medicalConditions || null : null,
    visitCount: 1,
    lastVisitAt: null,
    visits: [],
  };
  db.patients.push(newPat);
  recordServerAccessLog(req.authUser.name, 'create', newPat.id, newPat.name);
  saveDb();
  res.json(redactPatientForUser(newPat, req.authUser));
});

app.put('/api/patients/:id/medical', requireRole('doctor'), (req, res) => {
  const patient = db.patients.find((p) => p.id === req.params.id);
  if (!patient) return res.status(404).json({ message: 'Pasien tidak ditemukan' });
  const { allergies, medicalConditions } = req.body || {};
  patient.allergies = allergies;
  patient.medicalConditions = medicalConditions;
  recordServerAccessLog(req.authUser.name, 'update', patient.id, patient.name);
  saveDb();
  res.json(patient);
});

app.post('/api/patients/:id/treatment-plan', requireRole('doctor'), (req, res) => {
  const patient = db.patients.find((p) => p.id === req.params.id);
  if (!patient) return res.status(404).json({ message: 'Pasien tidak ditemukan' });
  if (!patient.treatmentPlans) patient.treatmentPlans = [];
  const newItem = {
    ...req.body,
    id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  patient.treatmentPlans.push(newItem);
  recordServerAccessLog(req.authUser.name, 'update', patient.id, patient.name);
  saveDb();
  res.json(newItem);
});

app.patch('/api/patients/:id/treatment-plan/:itemId', requireRole('doctor'), (req, res) => {
  const patient = db.patients.find((p) => p.id === req.params.id);
  if (!patient) return res.status(404).json({ message: 'Pasien tidak ditemukan' });
  const planItem = (patient.treatmentPlans || []).find((i) => i.id === req.params.itemId);
  if (!planItem) return res.status(404).json({ message: 'Rencana perawatan tidak ditemukan' });
  if (req.body?.status) planItem.status = req.body.status;
  saveDb();
  res.json(planItem);
});

app.delete('/api/patients/:id/treatment-plan/:itemId', requireRole('doctor'), (req, res) => {
  const patient = db.patients.find((p) => p.id === req.params.id);
  if (patient && patient.treatmentPlans) {
    patient.treatmentPlans = patient.treatmentPlans.filter((i) => i.id !== req.params.itemId);
    saveDb();
  }
  res.sendStatus(204);
});

app.post('/api/patients/:id/consent', requireRole('doctor'), (req, res) => {
  const patient = db.patients.find((p) => p.id === req.params.id);
  if (!patient) return res.status(404).json({ message: 'Pasien tidak ditemukan' });
  if (!patient.informedConsents) patient.informedConsents = [];
  const newConsent = {
    ...req.body,
    patientId: patient.id,
    id: `ic-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    agreedAt: new Date().toISOString(),
  };
  patient.informedConsents.push(newConsent);
  recordServerAccessLog(req.authUser.name, 'create', patient.id, patient.name);
  saveDb();
  res.json(newConsent);
});

// Config (Protected; non-admins get masked WhatsApp credentials)
app.get('/api/config', requireAuth, (req, res) => {
  res.json(sanitizeConfigForCaller(db.config, req.authUser));
});

app.put('/api/config', requireRole('admin'), (req, res) => {
  if (!req.body || typeof req.body !== 'object') {
    return res.status(400).json({ message: 'Invalid config' });
  }

  const nextWa = req.body.whatsappReminder;
  if (nextWa && typeof nextWa.endpointUrl === 'string' && nextWa.endpointUrl.trim()) {
    try {
      nextWa.endpointUrl = validateSafeWebhookUrl(nextWa.endpointUrl);
    } catch (err) {
      return res.status(400).json({ message: err instanceof Error ? err.message : 'URL Webhook tidak valid.' });
    }
  }

  // Preserve existing apiToken if caller sends blank placeholder
  const prevToken = db.config?.whatsappReminder?.apiToken || '';
  db.config = { ...db.config, ...req.body };
  if (db.config.whatsappReminder && !db.config.whatsappReminder.apiToken && prevToken && req.body.whatsappReminder?.apiToken === undefined) {
    db.config.whatsappReminder.apiToken = prevToken;
  }

  saveDb();
  res.json(db.config);
});

app.put('/api/display/settings', requireRole('super_admin', 'admin', 'doctor'), (req, res) => {
  if (req.body && typeof req.body === 'object') {
    db.displaySettings = { ...db.displaySettings, ...req.body, updatedAt: new Date().toISOString() };
    saveDb();
    res.json(db.displaySettings);
  } else {
    res.status(400).json({ message: 'Invalid display settings' });
  }
});

// Invoices / Billing
app.get('/api/billing/invoices', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const { status, q } = req.query;
  let list = [...(db.invoices || [])];
  if (status && status !== 'all') {
    list = list.filter((inv) => inv.paymentStatus === status);
  }
  if (q && typeof q === 'string') {
    const query = q.toLowerCase().trim();
    list = list.filter(
      (inv) =>
        inv.patientName.toLowerCase().includes(query) ||
        inv.queueNo.toLowerCase().includes(query) ||
        inv.id.toLowerCase().includes(query)
    );
  }
  res.json(list);
});

app.get('/api/billing/invoices/by-visit/:visitId', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const inv = (db.invoices || []).find((i) => i.visitId === req.params.visitId) || null;
  res.json(inv);
});

app.post('/api/billing/invoices', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const newInv = {
    ...req.body,
    id: `inv-${Date.now().toString().slice(-5)}`,
    createdAt: new Date().toISOString(),
  };
  db.invoices.unshift(newInv);
  saveDb();
  res.json(newInv);
});

app.post('/api/billing/invoices/:id/pay', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const inv = db.invoices.find((i) => i.id === req.params.id);
  if (!inv) return res.status(404).json({ message: 'Tagihan tidak ditemukan' });

  const { paidAmount, paymentMethod, notes } = req.body || {};
  inv.paidAmount = Number(paidAmount) || 0;
  inv.changeAmount = Math.max(0, inv.paidAmount - inv.total);
  inv.paymentMethod = paymentMethod || 'cash';
  inv.paymentStatus = 'paid';
  inv.cashierName = req.authUser.name;
  if (notes) inv.notes = notes;

  saveDb();
  res.json(inv);
});

// Access Logs
app.get('/api/logs/access', requireRole('admin', 'doctor'), (req, res) => {
  res.json(db.accessLogs || []);
});

app.post('/api/logs/access', requireAuth, (req, res) => {
  recordServerAccessLog(
    req.authUser.name,
    req.body?.action || 'view',
    req.body?.patientId || '-',
    req.body?.patientName || '-'
  );
  saveDb();
  res.sendStatus(201);
});

// Users Management (Super Admin Only, PINs & Passwords strictly scrypt-hashed)
app.get('/api/users', requireRole('super_admin'), (req, res) => {
  res.json((db.users || []).map(sanitizeUser));
});

app.post('/api/users', requireRole('super_admin'), (req, res) => {
  const { name, roles, unitId, pin, title, username, email, password } = req.body || {};
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ message: 'Nama pengguna wajib diisi.' });
  }

  const cleanUsername = typeof username === 'string' ? username.trim().toLowerCase() : '';
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const cleanPin = String(pin || '').trim();
  const cleanPassword = typeof password === 'string' ? password : '';

  if (cleanUsername) {
    if (!/^[a-z0-9._-]{3,40}$/.test(cleanUsername)) {
      return res.status(400).json({
        message: 'Username minimal 3 karakter dan hanya boleh huruf kecil, angka, titik (.), strip (-), atau garis bawah (_).',
      });
    }
    if ((db.users || []).some((u) => u.username && u.username.toLowerCase() === cleanUsername)) {
      return res.status(409).json({ message: 'Username tersebut sudah dipakai oleh pengguna lain.' });
    }
  }

  if (cleanEmail) {
    if ((db.users || []).some((u) => u.email && u.email.toLowerCase() === cleanEmail)) {
      return res.status(409).json({ message: 'Email tersebut sudah terdaftar pada pengguna lain.' });
    }
  }

  if (cleanPassword && cleanPassword.length < 8) {
    return res.status(400).json({ message: 'Kata sandi minimal 8 karakter.' });
  }
  if (cleanPin && !/^\d{6}$/.test(cleanPin)) {
    return res.status(400).json({ message: 'PIN harus berupa 6 digit angka.' });
  }
  if (!cleanPassword && !cleanPin) {
    return res.status(400).json({ message: 'Isi minimal Kata Sandi (min. 8 karakter) atau PIN 6 digit.' });
  }

  const validRoles = Array.isArray(roles)
    ? roles.filter((r) => ['super_admin', 'admin', 'doctor', 'staff'].includes(r))
    : [];
  const normalizedRoles = validRoles.length > 0 ? validRoles : ['staff'];

  if (normalizedRoles.includes('super_admin') && normalizedRoles.includes('doctor')) {
    return res.status(400).json({
      message: 'Peran Super Admin dan Dokter Gigi harus dipisahkan pada akun yang berbeda.',
    });
  }

  const newUser = {
    id: `usr-${Date.now()}`,
    name: name.trim(),
    ...(cleanUsername ? { username: cleanUsername } : {}),
    ...(cleanEmail ? { email: cleanEmail } : {}),
    roles: normalizedRoles,
    unitId: normalizedRoles.includes('doctor') && (unitId === 1 || unitId === 2) ? unitId : null,
    active: true,
    ...(cleanPin ? { pinHash: hashSecret(cleanPin) } : {}),
    ...(cleanPassword ? { passwordHash: hashSecret(cleanPassword) } : {}),
    title: title || (normalizedRoles.includes('super_admin') ? 'Owner / Super Admin Klinik' : normalizedRoles.includes('doctor') ? 'Dokter Gigi' : 'Petugas'),
    lastLoginAt: null,
  };
  db.users.push(newUser);
  saveDb();
  res.json(sanitizeUser(newUser));
});

app.patch('/api/users/:id', requireRole('super_admin'), (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ message: 'Pengguna tidak ditemukan' });

  const { name, roles, unitId, active, title, username, email } = req.body || {};
  if (name !== undefined) user.name = String(name).trim();
  if (Array.isArray(roles) && roles.length > 0) {
    const validRoles = roles.filter((r) => ['super_admin', 'admin', 'doctor', 'staff'].includes(r));
    if (validRoles.includes('super_admin') && validRoles.includes('doctor')) {
      return res.status(400).json({
        message: 'Peran Super Admin dan Dokter Gigi harus dipisahkan pada akun yang berbeda.',
      });
    }
    if (validRoles.length > 0) {
      user.roles = validRoles;
      if (!validRoles.includes('doctor')) {
        user.unitId = null;
      }
    }
  }
  if (unitId !== undefined) {
    user.unitId = user.roles?.includes('doctor') && (unitId === 1 || unitId === 2) ? unitId : null;
  }
  if (active !== undefined) user.active = Boolean(active);
  if (title !== undefined) user.title = String(title);

  if (username !== undefined) {
    const cleanUsername = String(username).trim().toLowerCase();
    if (cleanUsername) {
      if (!/^[a-z0-9._-]{3,40}$/.test(cleanUsername)) {
        return res.status(400).json({
          message: 'Username minimal 3 karakter (huruf kecil, angka, titik, strip, atau garis bawah).',
        });
      }
      if (db.users.some((u) => u.id !== user.id && u.username && u.username.toLowerCase() === cleanUsername)) {
        return res.status(409).json({ message: 'Username tersebut sudah dipakai oleh pengguna lain.' });
      }
      user.username = cleanUsername;
    } else {
      delete user.username;
    }
  }

  if (email !== undefined) {
    const cleanEmail = String(email).trim().toLowerCase();
    if (cleanEmail) {
      if (db.users.some((u) => u.id !== user.id && u.email && u.email.toLowerCase() === cleanEmail)) {
        return res.status(409).json({ message: 'Email tersebut sudah terdaftar pada pengguna lain.' });
      }
      user.email = cleanEmail;
    } else {
      delete user.email;
    }
  }

  saveDb();
  res.json(sanitizeUser(user));
});

app.post('/api/users/:id/pin', requireRole('super_admin'), (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ message: 'Pengguna tidak ditemukan' });
  const cleanPin = String(req.body?.pin || '').trim();
  if (!/^\d{6}$/.test(cleanPin)) {
    return res.status(400).json({ message: 'PIN baru harus 6 digit angka.' });
  }
  user.pinHash = hashSecret(cleanPin);
  delete user.pin;
  saveDb();
  res.json({ success: true });
});

app.post('/api/users/:id/password', requireRole('super_admin'), (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ message: 'Pengguna tidak ditemukan' });
  const password = req.body?.password;
  if (!password || typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ message: 'Kata sandi minimal 8 karakter.' });
  }
  user.passwordHash = hashSecret(password);
  delete user.password;
  saveDb();
  res.json({ success: true, hasPassword: true });
});

// Appointments (Authenticated Clinic Staff / Doctor / Admin)
app.get('/api/appointments', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  res.json(db.appointments || []);
});

app.post('/api/appointments', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const { patientName, age, phone, serviceId, date, session } = req.body || {};
  if (!patientName) return res.status(400).json({ message: 'Nama pasien wajib diisi.' });
  const svc = db.config.services.find((s) => s.id === serviceId) || db.config.services[0];
  const existing = db.patients.find(
    (p) => p.name.toLowerCase() === patientName.trim().toLowerCase() || (phone && p.phone === phone)
  );
  const newApp = {
    id: `app-${Date.now()}`,
    patientName: patientName.trim(),
    age: Number(age) || 25,
    phone: phone || null,
    service: svc,
    date: date || new Date().toISOString().slice(0, 10),
    requestedSession: session || 'B',
    source: 'manual',
    isReturning: Boolean(existing),
    visitCount: existing ? existing.visitCount + 1 : 1,
    createdAt: new Date().toISOString(),
    reminderSentAt: null,
  };
  db.appointments.unshift(newApp);
  saveDb();
  res.json(newApp);
});

app.post('/api/appointments/:id/confirm', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const idx = db.appointments.findIndex((a) => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: 'Pendaftaran tidak ditemukan' });
  const [appItem] = db.appointments.splice(idx, 1);
  const targetSession = (req.body && req.body.session) || appItem.requestedSession || 'B';
  const count = db.queue.filter((q) => q.session === targetSession).length + 1;
  const queueNo = `${targetSession}${String(count).padStart(2, '0')}`;

  let patient = db.patients.find(
    (p) => p.name.toLowerCase() === appItem.patientName.toLowerCase() || (appItem.phone && p.phone === appItem.phone)
  );
  if (!patient) {
    patient = {
      id: `pat-${Date.now()}`,
      name: appItem.patientName,
      age: appItem.age,
      phone: appItem.phone,
      visitCount: 1,
      lastVisitAt: null,
      allergies: null,
      medicalConditions: null,
      visits: [],
    };
    db.patients.push(patient);
  }

  const scheduleInfo = computeServerWalkinSchedule(db.config, db.queue);
  const newQueueItem = {
    id: `q-${Date.now()}`,
    queueNo,
    session: targetSession,
    patientId: patient.id,
    patientName: appItem.patientName,
    age: appItem.age,
    service: appItem.service,
    status: 'scheduled',
    urgent: false,
    source: appItem.source || 'manual',
    estCallAt: scheduleInfo.estCallAt,
    unitId: null,
    calledAt: null,
    startedAt: null,
    finishedAt: null,
    visitCount: appItem.visitCount || 1,
    reminderSentAt: appItem.reminderSentAt || null,
  };

  db.queue.push(newQueueItem);
  saveDb();
  res.json(newQueueItem);
});

app.post('/api/appointments/:id/offer', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const item = db.appointments.find((a) => a.id === req.params.id);
  if (!item) return res.status(404).json({ message: 'Pendaftaran tidak ditemukan' });
  if (req.body?.date) item.date = req.body.date;
  if (req.body?.session) item.requestedSession = req.body.session;
  saveDb();
  res.json(item);
});

app.post('/api/appointments/:id/reject', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  const idx = db.appointments.findIndex((a) => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ message: 'Pendaftaran tidak ditemukan' });
  const [removed] = db.appointments.splice(idx, 1);
  saveDb();
  res.json(removed);
});

// -------------------------------------------------------------
// AUTOMATED WHATSAPP REMINDER SCHEDULER (H-1 JAM KEDATANGAN)
// -------------------------------------------------------------
function normalizeServerIndoPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function renderServerWaMessage(template, vars) {
  return (template || INITIAL_CONFIG.whatsappReminder.messageTemplate)
    .replace(/\{nama\}/gi, vars.nama)
    .replace(/\{klinik\}/gi, vars.klinik)
    .replace(/\{layanan\}/gi, vars.layanan)
    .replace(/\{jam\}/gi, vars.jam)
    .replace(/\{sesi\}/gi, vars.sesi)
    .replace(/\{tanggal\}/gi, vars.tanggal)
    .replace(/\{antrean\}/gi, vars.antrean || '-');
}

async function dispatchWhatsAppGateway(waConfig, phone62, message, meta = {}) {
  const provider = waConfig?.provider || 'n8n_webhook';
  const endpointUrl = (waConfig?.endpointUrl || '').trim();
  const token = (waConfig?.apiToken || '').trim();

  if (!endpointUrl && provider === 'n8n_webhook') {
    throw new Error('URL Webhook n8n / API Gateway belum dikonfigurasi di Pengaturan.');
  }

  let targetUrl = endpointUrl;
  const headers = { 'Content-Type': 'application/json' };
  let bodyObj = {};

  if (provider === 'fonnte') {
    targetUrl = endpointUrl ? validateSafeWebhookUrl(endpointUrl) : 'https://api.fonnte.com/send';
    if (token) headers['Authorization'] = token;
    bodyObj = { target: phone62, message, countryCode: '62' };
  } else if (provider === 'wablas') {
    targetUrl = endpointUrl ? validateSafeWebhookUrl(endpointUrl) : 'https://solo.wablas.com/api/send-message';
    if (token) headers['Authorization'] = token;
    bodyObj = { phone: phone62, message };
  } else if (provider === 'meta_cloud') {
    if (!endpointUrl) throw new Error('Endpoint Graph API Meta Cloud belum diisi.');
    targetUrl = validateSafeWebhookUrl(endpointUrl);
    if (token) headers['Authorization'] = `Bearer ${token}`;
    bodyObj = {
      messaging_product: 'whatsapp',
      to: phone62,
      type: 'text',
      text: { body: message },
    };
  } else {
    targetUrl = validateSafeWebhookUrl(endpointUrl);
    if (token) headers['Authorization'] = `Bearer ${token}`;
    bodyObj = {
      phone: phone62,
      message,
      clinicName: meta.clinicName || db.config.profile?.name || 'Klinik Gigi MYDSC',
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
    throw new Error(`HTTP ${resp.status}: ${errTxt.slice(0, 160) || resp.statusText}`);
  }

  return true;
}

async function runAutoWhatsAppReminderScan() {
  const waCfg = db.config.whatsappReminder || INITIAL_CONFIG.whatsappReminder;
  if (!waCfg?.enabled || db.config.offlineOnlyMode) {
    return { checked: 0, sentCount: 0, failedCount: 0, logs: [] };
  }

  const now = new Date();
  const wibParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const getPart = (t) => wibParts.find((p) => p.type === t)?.value || '00';
  const todayStr = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
  let hr = parseInt(getPart('hour'), 10);
  if (hr === 24) hr = 0;
  const currentMinutes = hr * 60 + parseInt(getPart('minute'), 10);

  const wibDate = new Date(`${todayStr}T12:00:00+07:00`);
  const dayIdx = wibDate.getUTCDay();
  const isWeekend = dayIdx === 0 || dayIdx === 6;
  const sessions = (isWeekend ? db.config.sessionsWeekend : db.config.sessionsWeekday) || [];
  const leadMin = Number(waCfg.leadTimeMinutes) || 60;
  const clinicName = db.config.profile?.name || 'Praktek Mandiri Dokter Gigi MYDSC';
  const toMins = (hhmm) => {
    const [h, m] = (hhmm || '09:00').split(':').map((v) => parseInt(v, 10));
    return (isNaN(h) ? 9 : h) * 60 + (isNaN(m) ? 0 : m);
  };

  if (!Array.isArray(db.whatsappLogs)) db.whatsappLogs = [];

  let checked = 0;
  let sentCount = 0;
  let failedCount = 0;
  const newLogs = [];
  const targets = [];

  for (const appItem of db.appointments || []) {
    if ((appItem.date || todayStr) !== todayStr) continue;
    const sess = sessions.find((s) => s.session === appItem.requestedSession) || sessions[0];
    const arrivalHHMM = sess?.startsAt || '13:00';
    targets.push({
      targetId: appItem.id,
      targetType: 'appointment',
      refObj: appItem,
      patientName: appItem.patientName,
      phone: appItem.phone,
      serviceName: appItem.service?.name || 'Pemeriksaan Gigi',
      sessionLabel: sess?.name || `Sesi ${appItem.requestedSession}`,
      queueNo: '-',
      arrivalHHMM,
      date: todayStr,
    });
  }

  for (const qItem of db.queue || []) {
    if (qItem.status !== 'scheduled') continue;
    const pat = (db.patients || []).find((p) => p.id === qItem.patientId);
    const sess = sessions.find((s) => s.session === qItem.session) || sessions[0];
    const cleaned = qItem.estCallAt ? String(qItem.estCallAt).replace(/\s*WIB/i, '').trim() : '';
    const arrivalHHMM = /^\d{2}:\d{2}/.test(cleaned) ? cleaned.slice(0, 5) : (sess?.startsAt || '13:00');
    targets.push({
      targetId: qItem.id,
      targetType: 'queue',
      refObj: qItem,
      patientName: qItem.patientName,
      phone: pat?.phone || '',
      serviceName: qItem.service?.name || 'Pemeriksaan Gigi',
      sessionLabel: sess?.name || `Sesi ${qItem.session}`,
      queueNo: qItem.queueNo,
      arrivalHHMM,
      date: todayStr,
    });
  }

  for (const t of targets) {
    checked++;
    const alreadyLogged = db.whatsappLogs.some(
      (l) => l.targetId === t.targetId && l.date === t.date && l.status === 'sent'
    );
    if (t.refObj.reminderSentAt || alreadyLogged) continue;

    const minsRemaining = toMins(t.arrivalHHMM) - currentMinutes;
    if (minsRemaining <= 0 || minsRemaining > leadMin) continue;

    const phone62 = normalizeServerIndoPhone(t.phone);
    const message = renderServerWaMessage(waCfg.messageTemplate, {
      nama: t.patientName,
      klinik: clinicName,
      layanan: t.serviceName,
      jam: t.arrivalHHMM,
      sesi: t.sessionLabel,
      tanggal: t.date,
      antrean: t.queueNo,
    });

    if (!phone62) {
      const logItem = {
        id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        targetId: t.targetId,
        targetType: t.targetType,
        patientName: t.patientName,
        phone: '-',
        scheduledTime: t.arrivalHHMM,
        date: t.date,
        status: 'skipped',
        provider: waCfg.provider,
        message,
        errorMessage: 'Nomor WhatsApp pasien kosong.',
        sentAt: new Date().toISOString(),
      };
      db.whatsappLogs.unshift(logItem);
      newLogs.push(logItem);
      continue;
    }

    try {
      await dispatchWhatsAppGateway(waCfg, phone62, message, {
        clinicName,
        patientName: t.patientName,
        date: t.date,
        scheduledTime: t.arrivalHHMM,
        queueNo: t.queueNo,
      });
      const nowIso = new Date().toISOString();
      t.refObj.reminderSentAt = nowIso;
      const logItem = {
        id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        targetId: t.targetId,
        targetType: t.targetType,
        patientName: t.patientName,
        phone: phone62,
        scheduledTime: t.arrivalHHMM,
        date: t.date,
        status: 'sent',
        provider: waCfg.provider,
        message,
        sentAt: nowIso,
      };
      db.whatsappLogs.unshift(logItem);
      newLogs.push(logItem);
      sentCount++;
    } catch (err) {
      const logItem = {
        id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        targetId: t.targetId,
        targetType: t.targetType,
        patientName: t.patientName,
        phone: phone62,
        scheduledTime: t.arrivalHHMM,
        date: t.date,
        status: 'failed',
        provider: waCfg.provider,
        message,
        errorMessage: err instanceof Error ? err.message : 'Gagal menghubungi gateway',
        sentAt: new Date().toISOString(),
      };
      db.whatsappLogs.unshift(logItem);
      newLogs.push(logItem);
      failedCount++;
    }
  }

  if (db.whatsappLogs.length > 200) {
    db.whatsappLogs = db.whatsappLogs.slice(0, 200);
  }
  if (newLogs.length > 0) saveDb();

  return { checked, sentCount, failedCount, logs: newLogs };
}

// Run automated 1-hour reminder check every 60 seconds
setInterval(() => {
  runAutoWhatsAppReminderScan().catch((e) => {
    console.error('[MYDSC WA Scheduler] Error:', e);
  });
}, 60 * 1000);

app.get('/api/notifications/whatsapp/logs', requireRole('admin', 'doctor', 'staff'), (req, res) => {
  res.json(db.whatsappLogs || []);
});

app.post('/api/notifications/whatsapp/scan', requireRole('admin', 'doctor', 'staff'), async (req, res) => {
  try {
    const result = await runAutoWhatsAppReminderScan();
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err instanceof Error ? err.message : 'Gagal menjalankan scan pengingat' });
  }
});

app.post('/api/notifications/whatsapp/send', requireRole('admin', 'doctor', 'staff'), async (req, res) => {
  const { targetId, targetType, patientName, phone, scheduledTime, date, message, viaDirectLink } = req.body || {};
  const waCfg = db.config.whatsappReminder || INITIAL_CONFIG.whatsappReminder;
  const phone62 = normalizeServerIndoPhone(phone);
  if (!phone62) return res.status(400).json({ message: 'Nomor WhatsApp pasien tidak valid atau kosong.' });

  if (!Array.isArray(db.whatsappLogs)) db.whatsappLogs = [];
  const nowIso = new Date().toISOString();

  try {
    if (!viaDirectLink && waCfg.endpointUrl) {
      await dispatchWhatsAppGateway(waCfg, phone62, message, {
        patientName,
        date,
        scheduledTime,
      });
    }

    if (targetType === 'appointment') {
      const appItem = (db.appointments || []).find((a) => a.id === targetId);
      if (appItem) appItem.reminderSentAt = nowIso;
    } else if (targetType === 'queue') {
      const qItem = (db.queue || []).find((q) => q.id === targetId);
      if (qItem) qItem.reminderSentAt = nowIso;
    }

    const logItem = {
      id: `wa-${Date.now()}`,
      targetId,
      targetType: targetType || 'appointment',
      patientName,
      phone: phone62,
      scheduledTime: scheduledTime || '-',
      date: date || new Date().toISOString().slice(0, 10),
      status: 'sent',
      provider: viaDirectLink ? 'n8n_webhook' : (waCfg.provider || 'n8n_webhook'),
      message,
      sentAt: nowIso,
    };
    db.whatsappLogs.unshift(logItem);
    saveDb();
    res.json(logItem);
  } catch (err) {
    const logItem = {
      id: `wa-${Date.now()}`,
      targetId,
      targetType: targetType || 'appointment',
      patientName,
      phone: phone62,
      scheduledTime: scheduledTime || '-',
      date: date || new Date().toISOString().slice(0, 10),
      status: 'failed',
      provider: waCfg.provider || 'n8n_webhook',
      message,
      errorMessage: err instanceof Error ? err.message : 'Gagal mengirim WhatsApp',
      sentAt: nowIso,
    };
    db.whatsappLogs.unshift(logItem);
    saveDb();
    res.status(502).json(logItem);
  }
});

app.post('/api/notifications/whatsapp/test', requireRole('admin'), async (req, res) => {
  const { phone, waConfig } = req.body || {};
  const phone62 = normalizeServerIndoPhone(phone);
  if (!phone62) return res.status(400).json({ message: 'Nomor WhatsApp tujuan pengujian tidak valid.' });

  const cfg = waConfig || db.config.whatsappReminder;
  const clinicName = db.config.profile?.name || 'Praktek Mandiri Dokter Gigi MYDSC';
  const testMsg = `Halo! Ini adalah pesan UJI KONEKSI dari sistem pengingat otomatis *${clinicName}*. Integrasi notifikasi H-1 jam sebelum kedatangan pasien telah terhubung dengan baik. 🦷✅`;

  try {
    await dispatchWhatsAppGateway(cfg, phone62, testMsg, { clinicName, patientName: 'Pasien Uji Coba' });
    res.json({ ok: true, detail: `Pesan uji berhasil dikirim ke +${phone62}` });
  } catch (err) {
    res.status(502).json({ ok: false, detail: err instanceof Error ? err.message : 'Koneksi gateway gagal' });
  }
});

// -------------------------------------------------------------
// STATIC FILES & SPA FALLBACK
// -------------------------------------------------------------
const staticDir = fs.existsSync(path.join(__dirname, 'dist'))
  ? path.join(__dirname, 'dist')
  : __dirname;

console.log(`[MYDSC Dental] Melayani file frontend dari: ${staticDir}`);

app.use(
  express.static(staticDir, {
    maxAge: '1d',
    index: false,
  })
);

app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ message: 'Endpoint API tidak ditemukan.' });
  }
  const indexPath = path.join(staticDir, 'index.html');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).send('Build aplikasi tidak ditemukan. Pastikan sudah menjalankan "npm run build".');
  }
});

app.listen(PORT, () => {
  console.log(`[MYDSC Dental] Server Terpusat Aktif pada port ${PORT}`);
});
