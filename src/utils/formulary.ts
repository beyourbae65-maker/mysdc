// Formularium Standar Obat Gigi & Daftar Tarif Prosedur Gigi MYDSC

export interface DentalDrug {
  id: string;
  name: string;
  category: "antibiotic" | "analgesic" | "mouthwash" | "antiseptic" | "other";
  categoryLabel: string;
  defaultDosage: string;
  defaultFrequency: string;
  defaultTiming: string;
  defaultDuration: string;
  defaultQuantity: string;
  contraindicatedAllergies: string[]; // keywords e.g. ['penisilin', 'amoksisilin', 'amoxicillin', 'penicillin']
  stomachSensitive: boolean;          // true if contraindicated/caution for maag/gastritis
  notes: string;
}

export const DENTAL_DRUG_FORMULARY: DentalDrug[] = [
  // Antibiotik
  {
    id: 'drug-1',
    name: 'Amoxicillin 500mg',
    category: 'antibiotic',
    categoryLabel: 'Antibiotik (Beta-Laktam)',
    defaultDosage: '500 mg',
    defaultFrequency: '3 x 1 sehari',
    defaultTiming: 'Sesudah makan',
    defaultDuration: '5 hari (Habiskan)',
    defaultQuantity: '15 kaplet',
    contraindicatedAllergies: ['penisilin', 'penicillin', 'amoksisilin', 'amoxicillin'],
    stomachSensitive: false,
    notes: 'Antibiotik lini pertama untuk infeksi odontogenik. Wajib dihabiskan.',
  },
  {
    id: 'drug-2',
    name: 'Clindamycin 300mg',
    category: 'antibiotic',
    categoryLabel: 'Antibiotik (Lincosamide)',
    defaultDosage: '300 mg',
    defaultFrequency: '3 x 1 sehari',
    defaultTiming: 'Sesudah makan',
    defaultDuration: '5 hari (Habiskan)',
    defaultQuantity: '15 kapsul',
    contraindicatedAllergies: ['klindamisin', 'clindamycin'],
    stomachSensitive: false,
    notes: 'Pilihan utama pasien yang ALERGI PENISILIN. Penetrasi tulang baik.',
  },
  {
    id: 'drug-3',
    name: 'Cefadroxil 500mg',
    category: 'antibiotic',
    categoryLabel: 'Antibiotik (Sefalosporin)',
    defaultDosage: '500 mg',
    defaultFrequency: '2 x 1 sehari',
    defaultTiming: 'Sesudah makan',
    defaultDuration: '5 hari (Habiskan)',
    defaultQuantity: '10 kapsul',
    contraindicatedAllergies: ['sefalosporin', 'cephalosporin', 'cefadroxil'],
    stomachSensitive: false,
    notes: 'Antibiotik spektrum luas per 12 jam.',
  },
  {
    id: 'drug-4',
    name: 'Metronidazole 500mg',
    category: 'antibiotic',
    categoryLabel: 'Antibiotik (Anti-anaerob)',
    defaultDosage: '500 mg',
    defaultFrequency: '3 x 1 sehari',
    defaultTiming: 'Sesudah makan',
    defaultDuration: '5 hari (Habiskan)',
    defaultQuantity: '15 tablet',
    contraindicatedAllergies: ['metronidazole'],
    stomachSensitive: true,
    notes: 'Untuk infeksi periodontal dalam / abses anaerob. Dilarang konsumsi alkohol.',
  },

  // Analgesik / NSAID
  {
    id: 'drug-5',
    name: 'Asam Mefenamat 500mg',
    category: 'analgesic',
    categoryLabel: 'Analgesik / NSAID',
    defaultDosage: '500 mg',
    defaultFrequency: '3 x 1 sehari',
    defaultTiming: 'Sesudah makan (Wajib)',
    defaultDuration: '3-5 hari (Bila nyeri)',
    defaultQuantity: '10 kaplet',
    contraindicatedAllergies: ['nsaid', 'mefenamat', 'mefenamic'],
    stomachSensitive: true,
    notes: 'Pereda nyeri pasca tambal/cabut. Hati-hati pasien riwayat maag kronis.',
  },
  {
    id: 'drug-6',
    name: 'Ibuprofen 400mg',
    category: 'analgesic',
    categoryLabel: 'Analgesik / NSAID',
    defaultDosage: '400 mg',
    defaultFrequency: '3 x 1 sehari',
    defaultTiming: 'Sesudah makan',
    defaultDuration: '3 hari (Bila nyeri)',
    defaultQuantity: '10 tablet',
    contraindicatedAllergies: ['ibuprofen', 'nsaid', 'aspirin'],
    stomachSensitive: true,
    notes: 'Anti-inflamasi dan analgesik pasca bedah minor gigi.',
  },
  {
    id: 'drug-7',
    name: 'Paracetamol 500mg',
    category: 'analgesic',
    categoryLabel: 'Analgesik / Antipiretik',
    defaultDosage: '500 mg',
    defaultFrequency: '3 x 1 sehari',
    defaultTiming: 'Sesudah makan',
    defaultDuration: '3 hari (Bila nyeri)',
    defaultQuantity: '10 kaplet',
    contraindicatedAllergies: ['parasetamol', 'paracetamol', 'acetaminophen'],
    stomachSensitive: false,
    notes: 'Pilihan pereda nyeri paling aman untuk pasien MAAG / GANGGUAN LAMBUNG & IBU HAMIL.',
  },
  {
    id: 'drug-8',
    name: 'Kalium Diklofenak 50mg',
    category: 'analgesic',
    categoryLabel: 'Analgesik Kuat / NSAID',
    defaultDosage: '50 mg',
    defaultFrequency: '2 x 1 sehari',
    defaultTiming: 'Sesudah makan',
    defaultDuration: '3 hari (Bila nyeri)',
    defaultQuantity: '6 tablet',
    contraindicatedAllergies: ['diklofenak', 'diclofenac', 'nsaid'],
    stomachSensitive: true,
    notes: 'Pereda nyeri kuat pasca odontektomi / bedah impaksi gigi bungsu.',
  },

  // Obat Kumur & Topikal
  {
    id: 'drug-9',
    name: 'Chlorhexidine Gluconate 0.12% Obat Kumur',
    category: 'mouthwash',
    categoryLabel: 'Antiseptik Rongga Mulut',
    defaultDosage: '15 ml',
    defaultFrequency: '2 x 1 sehari',
    defaultTiming: 'Kumur 30-60 detik sesudah sikat gigi',
    defaultDuration: '7 hari',
    defaultQuantity: '1 botol (100 ml)',
    contraindicatedAllergies: ['chlorhexidine', 'klorheksidin'],
    stomachSensitive: false,
    notes: 'Antiseptik baku emas kontrol plak dan penyembuhan gingiva.',
  },
  {
    id: 'drug-10',
    name: 'Aloclair Plus Gel Oral',
    category: 'other',
    categoryLabel: 'Pelindung Mukosa Mulut',
    defaultDosage: 'Secukupnya',
    defaultFrequency: '3-4 x sehari',
    defaultTiming: 'Oleskan pada luka / sariawan',
    defaultDuration: '5 hari',
    defaultQuantity: '1 tube (8 ml)',
    contraindicatedAllergies: [],
    stomachSensitive: false,
    notes: 'Membentuk lapisan pelindung untuk sariawan traumatik atau ulkus.',
  },
];

// Tarif Standar Prosedur Kedokteran Gigi MYDSC
export interface ProcedureTariff {
  code: string;
  name: string;
  category: "pencegahan" | "konservasi" | "bedah" | "endodontik" | "protetik" | "estetika";
  categoryLabel: string;
  defaultCost: number;
  durationMin: number;
  description: string;
}

export const DENTAL_PROCEDURE_TARIFFS: ProcedureTariff[] = [
  {
    code: 'D-KONS',
    name: 'Pemeriksaan Klinis & Odontogram Terpadu',
    category: 'pencegahan',
    categoryLabel: 'Konsultasi & Diagnostik',
    defaultCost: 50000,
    durationMin: 20,
    description: 'Pemeriksaan menyeluruh rongga mulut, charting odontogram, dan edukasi.',
  },
  {
    code: 'D-SCL',
    name: 'Pembersihan Karang Gigi (Scaling) Rahang Atas & Bawah',
    category: 'pencegahan',
    categoryLabel: 'Pencegahan / Periodontik',
    defaultCost: 250000,
    durationMin: 45,
    description: 'Scaling ultrasonik supragingiva & subgingiva serta pemolesan pasta profilaksis.',
  },
  {
    code: 'D-TMB-1',
    name: 'Tambal Gigi Komposit Sinar Klas I / Pit & Fissure',
    category: 'konservasi',
    categoryLabel: 'Konservasi Gigi (Restorasi)',
    defaultCost: 250000,
    durationMin: 30,
    description: 'Ekskavasi karies oklusal, etsa, bonding, resin komposit nanophill, dan polishing.',
  },
  {
    code: 'D-TMB-2',
    name: 'Tambal Gigi Komposit Sinar Klas II (Aproksimal / Mod)',
    category: 'konservasi',
    categoryLabel: 'Konservasi Gigi (Restorasi)',
    defaultCost: 350000,
    durationMin: 45,
    description: 'Restorasi melibatkan dinding proksimal dengan sectional matrix band.',
  },
  {
    code: 'D-TMB-4',
    name: 'Tambal Gigi Komposit Estetik Gigi Depan (Klas III / IV)',
    category: 'konservasi',
    categoryLabel: 'Konservasi Gigi (Restorasi)',
    defaultCost: 400000,
    durationMin: 45,
    description: 'Rekonstruksi sudut insisal gigi anterior dengan penyesuaian warna multi-shade.',
  },
  {
    code: 'D-PSA-1',
    name: 'Perawatan Saluran Akar (PSA) - Tahap 1 Trepanasi & Ekstirpasi',
    category: 'endodontik',
    categoryLabel: 'Endodontik (Saluran Akar)',
    defaultCost: 300000,
    durationMin: 45,
    description: 'Pembukaan atap pulpa, pembersihan jaringan nekrotik, medikamen intra-kanal.',
  },
  {
    code: 'D-PSA-2',
    name: 'Perawatan Saluran Akar (PSA) - Tahap 2 Obturasi Gutaperca',
    category: 'endodontik',
    categoryLabel: 'Endodontik (Saluran Akar)',
    defaultCost: 350000,
    durationMin: 45,
    description: 'Pengisian saluran akar hermetis dengan gutaperca dan sealer endodontik.',
  },
  {
    code: 'D-EKS-D',
    name: 'Pencabutan Gigi Permanen Dewasa (Ekstraksi Sederhana)',
    category: 'bedah',
    categoryLabel: 'Bedah Mulut Minor',
    defaultCost: 200000,
    durationMin: 30,
    description: 'Anestesi infiltrasi/blok lokal, luksasi tang dental, dan hemostasis soket.',
  },
  {
    code: 'D-EKS-S',
    name: 'Pencabutan Gigi Susu Anak (Topikal / Infiltrasi Ringan)',
    category: 'bedah',
    categoryLabel: 'Bedah Mulut Minor',
    defaultCost: 100000,
    durationMin: 20,
    description: 'Ekstraksi gigi desidui dengan pendekatan ramah anak tanpa trauma.',
  },
  {
    code: 'D-ODON',
    name: 'Bedah Minor Gigi Bungsu Terpendam (Odontektomi)',
    category: 'bedah',
    categoryLabel: 'Bedah Mulut Minor',
    defaultCost: 1500000,
    durationMin: 60,
    description: 'Pembedahan flap, separasi tulang/gigi impaksi, dan penjahitan silk.',
  },
  {
    code: 'D-CRW',
    name: 'Mahkota Tiruan Porcelain Fused to Metal (PFM Crown)',
    category: 'protetik',
    categoryLabel: 'Prostodonsia (Gigi Tiruan)',
    defaultCost: 1800000,
    durationMin: 45,
    description: 'Preparasi mahkota pasca PSA, pencetakan elastomer, dan sementasi crown.',
  },
  {
    code: 'D-BLC',
    name: 'Pemutihan Gigi In-Office (Professional Teeth Whitening)',
    category: 'estetika',
    categoryLabel: 'Estetika Dental',
    defaultCost: 1500000,
    durationMin: 60,
    description: 'Aplikasi gingival barrier, hidrogen peroksida 35%, dan aktivasi LED light.',
  },
];

/**
 * Validasi Interaksi Alergi Obat Pasien
 * Mengembalikan string peringatan bila obat bentrok dengan catatan alergi pasien
 */
export function checkDrugAllergyConflict(
  drug: DentalDrug,
  patientAllergies: string | null,
  patientMedicalConditions: string | null
): { hasConflict: boolean; severity: 'danger' | 'warning' | 'safe'; message: string } {
  const normAllergies = (patientAllergies || '').toLowerCase();
  const normConditions = (patientMedicalConditions || '').toLowerCase();

  // 1. Cek bentrok alergi fatal (misal penisilin)
  for (const kw of drug.contraindicatedAllergies) {
    if (normAllergies.includes(kw)) {
      return {
        hasConflict: true,
        severity: 'danger',
        message: `PERINGATAN KRITIS: Pasien memiliki riwayat ${patientAllergies}. Obat ${drug.name} BENTROK dengan alergi pasien!`,
      };
    }
  }

  // 2. Cek sensitivitas lambung (NSAID vs Maag)
  if (drug.stomachSensitive && (normConditions.includes('maag') || normConditions.includes('lambung') || normConditions.includes('gastritis'))) {
    return {
      hasConflict: true,
      severity: 'warning',
      message: `PERHATIAN: Pasien memiliki riwayat ${patientMedicalConditions}. Obat ${drug.name} mengiritasi lambung. Wajib diminum segera sesudah makan atau pertimbangkan Paracetamol.`,
    };
  }

  return {
    hasConflict: false,
    severity: 'safe',
    message: 'Aman: Tidak ada kontraindikasi alergi tercatat.',
  };
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}
