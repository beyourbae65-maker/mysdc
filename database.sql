-- =====================================================================
-- PRAKTEK MANDIRI DOKTER GIGI MYDSC - DATABASE SCHEMA (POSTGRESQL)
-- File: database.sql
-- Kompatibel dengan: PostgreSQL 14+, Supabase, Neon, AWS RDS, Cloud SQL
-- =====================================================================

-- 1. EXTENSIONS (UUID & Pencarian Teks)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. TABEL: STAFF & DOKTER (staff_users)
CREATE TABLE IF NOT EXISTS staff_users (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'doctor', 'staff')),
    unit_id INT NULL CHECK (unit_id IN (1, 2)),
    pin_hash VARCHAR(255) NOT NULL,
    phone VARCHAR(30) NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 3. TABEL: PASIEN & PROFIL MEDIS (patients)
CREATE TABLE IF NOT EXISTS patients (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    nik VARCHAR(20) NULL,
    phone VARCHAR(30) NULL,
    birth_date DATE NULL,
    age INT NOT NULL DEFAULT 0,
    gender VARCHAR(10) NULL CHECK (gender IN ('L', 'P', 'pria', 'wanita')),
    address TEXT NULL,
    allergies TEXT NULL,               -- Peringatan alergi (misal: Penisilin, Amoxicillin)
    medical_conditions TEXT NULL,      -- Riwayat sistemik (misal: Hipertensi, DM)
    visit_count INT DEFAULT 1,
    last_visit_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 4. TABEL: JANJI TEMU & PENDAFTARAN AWAL (appointments)
CREATE TABLE IF NOT EXISTS appointments (
    id VARCHAR(50) PRIMARY KEY,
    patient_id VARCHAR(50) REFERENCES patients(id) ON DELETE SET NULL,
    patient_name VARCHAR(150) NOT NULL,
    age INT NOT NULL DEFAULT 0,
    phone VARCHAR(30) NULL,
    service_id VARCHAR(50) NOT NULL,
    service_name VARCHAR(120) NOT NULL,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    session VARCHAR(5) NOT NULL CHECK (session IN ('A', 'B', 'C')),
    source VARCHAR(20) NOT NULL DEFAULT 'walkin' CHECK (source IN ('walkin', 'wa', 'manual', 'online')),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed')),
    is_returning BOOLEAN DEFAULT FALSE,
    notes TEXT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 5. TABEL: LOG ANTREAN & REKAM MEDIS KUNJUNGAN (queue_logs)
CREATE TABLE IF NOT EXISTS queue_logs (
    id VARCHAR(50) PRIMARY KEY,
    queue_no VARCHAR(20) NOT NULL,              -- Contoh: "B04", "G-01"
    session VARCHAR(5) NOT NULL CHECK (session IN ('A', 'B', 'C')),
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    patient_id VARCHAR(50) REFERENCES patients(id) ON DELETE SET NULL,
    patient_name VARCHAR(150) NOT NULL,
    age INT NOT NULL DEFAULT 0,
    service_id VARCHAR(50) NOT NULL,
    service_name VARCHAR(120) NOT NULL,
    unit_id INT NULL CHECK (unit_id IN (1, 2)), -- 1 = Dental Unit 1, 2 = Dental Unit 2
    doctor_id VARCHAR(50) REFERENCES staff_users(id) ON DELETE SET NULL,
    doctor_name VARCHAR(150) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'scheduled' CHECK (
        status IN ('scheduled', 'arrived', 'called', 'in_treatment', 'done', 'skipped', 'cancelled')
    ),
    urgent BOOLEAN DEFAULT FALSE,
    source VARCHAR(20) DEFAULT 'walkin' CHECK (source IN ('walkin', 'wa', 'manual')),
    est_call_at VARCHAR(30) NULL,               -- Estimasi waktu dipanggil (contoh "14:30")
    called_at TIMESTAMPTZ NULL,
    started_at TIMESTAMPTZ NULL,
    finished_at TIMESTAMPTZ NULL,

    -- Data Klinis JSONB (Mendukung Odontogram FDI 5-Permukaan, ICD-10, Resep & Tanda Tangan)
    clinical_notes JSONB NULL,                  -- { teeth: ["16", "46"], chiefComplaint: "...", treatment: "...", icd10: "K02.1" }
    prescriptions JSONB NULL,                   -- [{ medicineName: "Amoxicillin 500mg", dosage: "3x1", timing: "Sesudah makan" }]
    informed_consent JSONB NULL,                -- { procedure: "Pencabutan Gigi Molar", signerName: "...", signatureDataUrl: "data:image..." }
    billing_invoice JSONB NULL,                 -- { items: [...], total: 350000, paidAmount: 400000, changeAmount: 50000, paymentMethod: "cash", status: "paid" }

    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- =====================================================================
-- 6. INDEX OPTIMASI KECEPATAN (Untuk Polling Cepat Tanpa Bebani CPU)
-- =====================================================================
CREATE INDEX IF NOT EXISTS idx_queue_date_session ON queue_logs(date, session, status);
CREATE INDEX IF NOT EXISTS idx_queue_patient_id ON queue_logs(patient_id);
CREATE INDEX IF NOT EXISTS idx_queue_no ON queue_logs(queue_no);
CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);
CREATE INDEX IF NOT EXISTS idx_patients_name ON patients(name);
CREATE INDEX IF NOT EXISTS idx_appointments_date_session ON appointments(date, session, status);

-- =====================================================================
-- 7. DATA AWAL (SEEDING AKUN & DOKTER MYDSC)
-- =====================================================================
INSERT INTO staff_users (id, name, role, unit_id, pin_hash, phone) VALUES
('doc-1', 'drg. Miftah Nuralamsyah', 'admin', 1, '1234', '081234567890'),
('doc-2', 'drg. Yeyeh Nurwanti', 'doctor', 2, '1234', '081234567891'),
('staff-1', 'Siti Rahmawati (Front Office)', 'staff', NULL, '1234', '081234567892')
ON CONFLICT (id) DO NOTHING;
