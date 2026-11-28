-- =====================================================================
-- PRAKTEK MANDIRI DOKTER GIGI MYDSC - DATABASE SCHEMA (MYSQL / MARIADB)
-- File: database_mysql.sql
-- Kompatibel dengan: cPanel phpMyAdmin, MySQL 5.7 / 8.0+, MariaDB 10.3+
-- =====================================================================

SET FOREIGN_KEY_CHECKS = 0;

-- 1. TABEL: STAFF & DOKTER (staff_users)
CREATE TABLE IF NOT EXISTS `staff_users` (
    `id` VARCHAR(50) NOT NULL PRIMARY KEY,
    `name` VARCHAR(150) NOT NULL,
    `role` ENUM('admin', 'doctor', 'staff') NOT NULL,
    `unit_id` INT NULL,
    `pin_hash` VARCHAR(255) NOT NULL,
    `phone` VARCHAR(30) NULL,
    `is_active` TINYINT(1) DEFAULT 1,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. TABEL: PASIEN & PROFIL MEDIS (patients)
CREATE TABLE IF NOT EXISTS `patients` (
    `id` VARCHAR(50) NOT NULL PRIMARY KEY,
    `name` VARCHAR(150) NOT NULL,
    `nik` VARCHAR(20) NULL,
    `phone` VARCHAR(30) NULL,
    `birth_date` DATE NULL,
    `age` INT NOT NULL DEFAULT 0,
    `gender` ENUM('L', 'P', 'pria', 'wanita') NULL,
    `address` TEXT NULL,
    `allergies` TEXT NULL,               -- Peringatan alergi (misal: Penisilin, Amoxicillin)
    `medical_conditions` TEXT NULL,      -- Riwayat sistemik (misal: Hipertensi, DM)
    `visit_count` INT DEFAULT 1,
    `last_visit_at` DATETIME NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_patients_phone` (`phone`),
    INDEX `idx_patients_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. TABEL: JANJI TEMU & PENDAFTARAN AWAL (appointments)
CREATE TABLE IF NOT EXISTS `appointments` (
    `id` VARCHAR(50) NOT NULL PRIMARY KEY,
    `patient_id` VARCHAR(50) NULL,
    `patient_name` VARCHAR(150) NOT NULL,
    `age` INT NOT NULL DEFAULT 0,
    `phone` VARCHAR(30) NULL,
    `service_id` VARCHAR(50) NOT NULL,
    `service_name` VARCHAR(120) NOT NULL,
    `date` DATE NOT NULL,
    `session` ENUM('A', 'B', 'C') NOT NULL,
    `source` ENUM('walkin', 'wa', 'manual', 'online') NOT NULL DEFAULT 'walkin',
    `status` ENUM('pending', 'confirmed', 'cancelled', 'completed') NOT NULL DEFAULT 'pending',
    `is_returning` TINYINT(1) DEFAULT 0,
    `notes` TEXT NULL,
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_appointments_date_session` (`date`, `session`, `status`),
    CONSTRAINT `fk_appointments_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. TABEL: LOG ANTREAN & REKAM MEDIS KUNJUNGAN (queue_logs)
CREATE TABLE IF NOT EXISTS `queue_logs` (
    `id` VARCHAR(50) NOT NULL PRIMARY KEY,
    `queue_no` VARCHAR(20) NOT NULL,              -- Contoh: "B04", "G-01"
    `session` ENUM('A', 'B', 'C') NOT NULL,
    `date` DATE NOT NULL,
    `patient_id` VARCHAR(50) NULL,
    `patient_name` VARCHAR(150) NOT NULL,
    `age` INT NOT NULL DEFAULT 0,
    `service_id` VARCHAR(50) NOT NULL,
    `service_name` VARCHAR(120) NOT NULL,
    `unit_id` INT NULL,                           -- 1 = Dental Unit 1, 2 = Dental Unit 2
    `doctor_id` VARCHAR(50) NULL,
    `doctor_name` VARCHAR(150) NULL,
    `status` ENUM('scheduled', 'arrived', 'called', 'in_treatment', 'done', 'skipped', 'cancelled') NOT NULL DEFAULT 'scheduled',
    `urgent` TINYINT(1) DEFAULT 0,
    `source` ENUM('walkin', 'wa', 'manual') DEFAULT 'walkin',
    `est_call_at` VARCHAR(30) NULL,               -- Estimasi waktu dipanggil (contoh "14:30")
    `called_at` DATETIME NULL,
    `started_at` DATETIME NULL,
    `finished_at` DATETIME NULL,

    -- Data Klinis JSON (Mendukung Odontogram FDI 5-Permukaan, ICD-10, Resep & Tanda Tangan)
    `clinical_notes` JSON NULL,                   -- { teeth: ["16", "46"], chiefComplaint: "...", treatment: "...", icd10: "K02.1" }
    `prescriptions` JSON NULL,                    -- [{ medicineName: "Amoxicillin 500mg", dosage: "3x1", timing: "Sesudah makan" }]
    `informed_consent` JSON NULL,                 -- { procedure: "Pencabutan Gigi Molar", signerName: "...", signatureDataUrl: "data:image..." }
    `billing_invoice` JSON NULL,                  -- { items: [...], total: 350000, paidAmount: 400000, changeAmount: 50000, paymentMethod: "cash", status: "paid" }

    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_queue_date_session` (`date`, `session`, `status`),
    INDEX `idx_queue_patient_id` (`patient_id`),
    INDEX `idx_queue_no` (`queue_no`),
    CONSTRAINT `fk_queue_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients`(`id`) ON DELETE SET NULL,
    CONSTRAINT `fk_queue_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `staff_users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. TABEL: PROFIL KLINIK & LEGALITAS (clinic_settings)
CREATE TABLE IF NOT EXISTS `clinic_settings` (
    `id` INT PRIMARY KEY AUTO_INCREMENT,
    `clinic_name` VARCHAR(150) NOT NULL DEFAULT 'Praktek Mandiri Dokter Gigi MYDSC',
    `doctor_name` VARCHAR(150) NOT NULL DEFAULT 'drg. Miftah Nuralamsyah',
    `sip_number` VARCHAR(100) NULL,
    `str_number` VARCHAR(100) NULL,
    `address` TEXT NULL,
    `phone` VARCHAR(50) NULL,
    `whatsapp` VARCHAR(50) NULL,
    `email` VARCHAR(100) NULL,
    `website` VARCHAR(150) NULL,
    `logo_base64` LONGTEXT NULL,
    `footer_notes` TEXT NULL,
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. DATA AWAL (SEEDING AKUN & DOKTER MYDSC)
INSERT IGNORE INTO `staff_users` (`id`, `name`, `role`, `unit_id`, `pin_hash`, `phone`) VALUES
('doc-1', 'drg. Miftah Nuralamsyah', 'admin', 1, '1234', '081234567890'),
('doc-2', 'drg. Yeyeh Nurwanti', 'doctor', 2, '1234', '081234567891'),
('staff-1', 'Siti Rahmawati (Front Office)', 'staff', NULL, '1234', '081234567892');

INSERT IGNORE INTO `clinic_settings` (`id`, `clinic_name`, `doctor_name`, `sip_number`, `str_number`, `address`, `phone`, `whatsapp`, `email`, `website`, `footer_notes`) VALUES
(1, 'Praktek Mandiri Dokter Gigi MYDSC', 'drg. Miftah Nuralamsyah', '503/048/SIP-DG/DPMPTSP/2024', '31.2.2.100.1.23.098765', 'Jl. Boulevard Utama No. 88, Cibubur, Jakarta Timur', '021-87654321', '0812-3456-7890', 'kontak@dentalmysdc.web.id', 'https://dentalmysdc.web.id', 'Terima kasih atas kepercayaan Anda. Menjaga senyum sehat Anda adalah prioritas kami.');

SET FOREIGN_KEY_CHECKS = 1;
