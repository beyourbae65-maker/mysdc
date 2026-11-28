import { PatientDetail, QueueItem, AccessLogEntry, Service, BillingInvoice } from '../api/types';

// Helper to trigger browser download of a CSV file with UTF-8 BOM
export function downloadCsv(filename: string, csvContent: string): void {
  // \uFEFF ensures Excel properly decodes Indonesian characters in UTF-8
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// Escape CSV field
function esc(field: unknown): string {
  if (field === null || field === undefined) return '""';
  const str = String(field).replace(/"/g, '""');
  return `"${str}"`;
}

// 1. Export Data Pasien ke CSV
export function exportPatientsToCsv(patients: PatientDetail[]): void {
  const headers = [
    'ID Pasien',
    'Nama Pasien',
    'Umur',
    'Nomor Telepon',
    'Total Kunjungan',
    'Kunjungan Terakhir',
    'Alergi Obat',
    'Kondisi Medis Sistemik',
  ];

  const rows = patients.map((p) => [
    esc(p.id),
    esc(p.name),
    esc(p.age),
    esc(p.phone || '-'),
    esc(p.visitCount),
    esc(p.lastVisitAt ? p.lastVisitAt.slice(0, 10) : '-'),
    esc(p.allergies || 'Tidak ada'),
    esc(p.medicalConditions || 'Tidak ada'),
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const dateStr = new Date().toISOString().slice(0, 10);
  downloadCsv(`MYDSC_Data_Pasien_${dateStr}.csv`, csv);
}

// 2. Export Riwayat Tindakan Medis Lengkap ke CSV
export function exportVisitsToCsv(patients: PatientDetail[]): void {
  const headers = [
    'Tanggal Kunjungan',
    'Sesi',
    'Nama Pasien',
    'Umur',
    'Layanan',
    'Nomor Gigi (FDI)',
    'Keluhan Utama',
    'Tindakan Klinis',
    'Catatan / Resep',
    'Anjuran Kontrol',
    'Dokter DPJP',
  ];

  const rows: string[][] = [];
  patients.forEach((p) => {
    if (p.visits && p.visits.length > 0) {
      p.visits.forEach((v) => {
        rows.push([
          esc(v.date),
          esc(`Sesi ${v.session}`),
          esc(p.name),
          esc(p.age),
          esc(v.service?.name || '-'),
          esc(v.note?.teeth ? v.note.teeth.join('; ') : '-'),
          esc(v.note?.chiefComplaint || '-'),
          esc(v.note?.treatment || '-'),
          esc(v.note?.notes || '-'),
          esc(v.note?.followUp || '-'),
          esc(v.note?.doctorName || 'drg. Miftah Nuralamsyah'),
        ]);
      });
    }
  });

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const dateStr = new Date().toISOString().slice(0, 10);
  downloadCsv(`MYDSC_Riwayat_Tindakan_Klinis_${dateStr}.csv`, csv);
}

// 3. Export Antrean Harian ke CSV
export function exportQueueToCsv(queue: QueueItem[]): void {
  const headers = [
    'Nomor Antrean',
    'Nama Pasien',
    'Umur',
    'Sesi',
    'Layanan',
    'Status',
    'Dental Unit',
    'Prioritas Darurat',
    'Sumber Pendaftaran',
    'Estimasi Panggilan',
    'Waktu Dipanggil',
    'Waktu Selesai',
  ];

  const rows = queue.map((q) => [
    esc(q.queueNo),
    esc(q.patientName),
    esc(q.age),
    esc(q.session),
    esc(q.service?.name || '-'),
    esc(q.status),
    esc(q.unitId ? `Unit ${q.unitId}` : '-'),
    esc(q.urgent ? 'Ya (Darurat)' : 'Biasa'),
    esc(q.source === 'wa' ? 'WhatsApp' : q.source === 'walkin' ? 'Walk-in' : 'Manual'),
    esc(q.estCallAt || '-'),
    esc(q.calledAt ? q.calledAt.slice(11, 19) : '-'),
    esc(q.finishedAt ? q.finishedAt.slice(11, 19) : '-'),
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const dateStr = new Date().toISOString().slice(0, 10);
  downloadCsv(`MYDSC_Rekap_Antrean_${dateStr}.csv`, csv);
}

// 4. Export Log Audit Akses ke CSV
export function exportAuditLogsToCsv(logs: AccessLogEntry[]): void {
  const headers = [
    'ID Log',
    'Waktu Akses (WIB)',
    'Nama Pengguna',
    'Tindakan',
    'ID Pasien',
    'Nama Pasien',
  ];

  const rows = logs.map((l) => [
    esc(l.id),
    esc(new Date(l.at).toLocaleString('id-ID')),
    esc(l.userName),
    esc(l.action === 'view' ? 'Buka Rekam Medis' : l.action === 'create' ? 'Buat Catatan' : 'Ubah Data Medis'),
    esc(l.patientId),
    esc(l.patientName),
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const dateStr = new Date().toISOString().slice(0, 10);
  downloadCsv(`MYDSC_Log_Audit_Akses_${dateStr}.csv`, csv);
}

// 5. Export Transaksi Kasir & Billing ke CSV
export function exportInvoicesToCsv(invoices: BillingInvoice[]): void {
  const headers = [
    'ID Tagihan',
    'Tanggal',
    'Nomor Antrean',
    'Nama Pasien',
    'Sesi',
    'Layanan Utama',
    'Subtotal',
    'Diskon',
    'Total Akhir',
    'Jumlah Dibayar',
    'Kembalian',
    'Metode Pembayaran',
    'Status Pembayaran',
    'Petugas Kasir',
    'Catatan',
  ];

  const rows = invoices.map((inv) => [
    esc(inv.id),
    esc(inv.date),
    esc(inv.queueNo),
    esc(inv.patientName),
    esc(`Sesi ${inv.session}`),
    esc(inv.serviceName),
    inv.subtotal,
    inv.discount,
    inv.total,
    inv.paidAmount,
    inv.changeAmount,
    esc(inv.paymentMethod.toUpperCase()),
    esc(inv.paymentStatus === 'paid' ? 'LUNAS' : 'BELUM DIBAYAR'),
    esc(inv.cashierName),
    esc(inv.notes || '-'),
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const dateStr = new Date().toISOString().slice(0, 10);
  downloadCsv(`MYDSC_Laporan_Kasir_${dateStr}.csv`, csv);
}

