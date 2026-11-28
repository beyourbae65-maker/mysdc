import React, { useState } from 'react';
import { TreatmentPlanItem, PatientDetail } from '../api/types';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { 
  DENTAL_PROCEDURE_TARIFFS, 
  formatRupiah, 
  ProcedureTariff 
} from '../utils/formulary';
import { 
  Calculator, 
  Plus, 
  CheckCircle2, 
  Clock, 
  XCircle, 
  Trash2, 
  Printer, 
  DollarSign, 
  AlertCircle, 
  Layers,
  X,
  FileText
} from 'lucide-react';

interface TreatmentPlanTabProps {
  patient: PatientDetail;
  onRefresh: () => void;
}

export const TreatmentPlanTab: React.FC<TreatmentPlanTabProps> = ({ patient, onRefresh }) => {
  const { user } = useAuth();
  const { success, error } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);

  // Form state
  const [formPhase, setFormPhase] = useState<number>(1);
  const [formToothNo, setFormToothNo] = useState<string>('');
  const [formProcedure, setFormProcedure] = useState<string>('');
  const [formCost, setFormCost] = useState<number>(250000);
  const [formNotes, setFormNotes] = useState<string>('');

  const plans = patient.treatmentPlans || [];

  // Cost calculations
  const totalEstimated = plans.reduce((acc, p) => acc + (p.status !== 'cancelled' ? p.estimatedCost : 0), 0);
  const totalApproved = plans.reduce((acc, p) => acc + (p.status === 'approved' || p.status === 'completed' ? p.estimatedCost : 0), 0);
  const totalCompleted = plans.reduce((acc, p) => acc + (p.status === 'completed' ? p.estimatedCost : 0), 0);

  const handleSelectTariffPreset = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const code = e.target.value;
    if (!code) return;
    const found = DENTAL_PROCEDURE_TARIFFS.find((t) => t.code === code);
    if (found) {
      setFormProcedure(found.name);
      setFormCost(found.defaultCost);
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formProcedure.trim()) {
      error('Pilih atau masukkan nama prosedur tindakan.');
      return;
    }

    try {
      await api.addTreatmentPlanItem(patient.id, {
        patientId: patient.id,
        phase: formPhase,
        toothNo: formToothNo.trim() || null,
        procedureName: formProcedure.trim(),
        estimatedCost: formCost,
        status: 'planned',
        notes: formNotes.trim() || undefined,
      });

      success('Rencana perawatan berhasil ditambahkan ke rekam medis.');
      setModalOpen(false);
      setFormToothNo('');
      setFormProcedure('');
      setFormNotes('');
      onRefresh();
    } catch {
      error('Gagal menambahkan rencana perawatan.');
    }
  };

  const handleStatusChange = async (itemId: string, newStatus: TreatmentPlanItem['status']) => {
    try {
      await api.updateTreatmentPlanStatus(patient.id, itemId, newStatus);
      success('Status rencana perawatan berhasil diperbarui.');
      onRefresh();
    } catch {
      error('Gagal mengubah status rencana perawatan.');
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!window.confirm('Hapus item rencana tindakan ini?')) return;
    try {
      await api.deleteTreatmentPlanItem(patient.id, itemId);
      success('Item rencana perawatan berhasil dihapus.');
      onRefresh();
    } catch {
      error('Gagal menghapus item.');
    }
  };

  const phaseLabels: Record<number, { title: string; desc: string; badge: string }> = {
    1: {
      title: 'Fase 1: Prioritas Akut / Eliminasi Nyeri & Infeksi',
      desc: 'Tindakan segera seperti penanganan abses, tambal sementara, trepanasi saluran akar, atau pembersihan kalkulus berat.',
      badge: 'bg-rose-50 text-rose-800 border-rose-200',
    },
    2: {
      title: 'Fase 2: Terapi Restoratif & Kuratif',
      desc: 'Penambalan komposit permanen, pengisian saluran akar (obturasi), atau ekstraksi gigi yang tidak dapat dipertahankan.',
      badge: 'bg-teal-50 text-teal-800 border-teal-200',
    },
    3: {
      title: 'Fase 3: Rehabilitasi Protetik, Estetika & Kontrol',
      desc: 'Pembuatan mahkota tiruan (crown), gigi tiruan lepasan, bleaching estetik, atau scaling berkala per 6 bulan.',
      badge: 'bg-sky-50 text-sky-800 border-sky-200',
    },
  };

  return (
    <div className="space-y-5">
      {/* Top Action & Summary Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Calculator className="w-4 h-4 text-teal-600" />
            <span>Rencana Perawatan Gigi & Estimasi Biaya (Treatment Plan)</span>
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Penyusunan tahapan tindakan gigi terencana dan transparansi perkiraan biaya pasien
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {plans.length > 0 && (
            <button
              type="button"
              onClick={() => setPrintModalOpen(true)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            >
              <Printer className="w-3.5 h-3.5 text-teal-600" />
              <span>Cetak Estimasi Biaya</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Rencana Tindakan</span>
          </button>
        </div>
      </div>

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            Total Estimasi Seluruh Fase
          </span>
          <p className="text-lg font-black text-slate-900">{formatRupiah(totalEstimated)}</p>
          <p className="text-[10px] text-slate-500">{plans.length} tindakan terencana</p>
        </div>

        <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 block">
            Total Telah Disetujui Pasien
          </span>
          <p className="text-lg font-black text-teal-900">{formatRupiah(totalApproved)}</p>
          <p className="text-[10px] text-teal-700">Siap dieksekusi / Sedang berjalan</p>
        </div>

        <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
            Total Telah Selesai
          </span>
          <p className="text-lg font-black text-emerald-900">{formatRupiah(totalCompleted)}</p>
          <p className="text-[10px] text-emerald-700">Telah tuntas dirawat</p>
        </div>
      </div>

      {/* Grouped Treatment Plans by Phase */}
      <div className="space-y-4">
        {[1, 2, 3].map((phaseNum) => {
          const phaseItems = plans.filter((p) => p.phase === phaseNum);
          const meta = phaseLabels[phaseNum];

          return (
            <div key={phaseNum} className="border border-slate-200 rounded-2xl bg-white overflow-hidden shadow-2xs">
              <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${meta.badge}`}>
                      Fase {phaseNum}
                    </span>
                    <h5 className="font-bold text-xs text-slate-900">{meta.title}</h5>
                  </div>
                  <p className="text-[11px] text-slate-500">{meta.desc}</p>
                </div>
                <span className="text-xs font-mono font-bold text-slate-700 shrink-0">
                  Subtotal: {formatRupiah(phaseItems.reduce((acc, i) => acc + (i.status !== 'cancelled' ? i.estimatedCost : 0), 0))}
                </span>
              </div>

              {phaseItems.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {phaseItems.map((item) => (
                    <div key={item.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-slate-50/60 transition-colors">
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {item.toothNo && (
                            <span className="font-mono text-[10px] font-bold bg-teal-50 border border-teal-300 text-teal-900 px-2 py-0.5 rounded">
                              Gigi #{item.toothNo}
                            </span>
                          )}
                          <strong className="text-slate-900 text-xs">{item.procedureName}</strong>
                          <span className="text-slate-400 font-mono">·</span>
                          <span className="font-bold text-teal-700">{formatRupiah(item.estimatedCost)}</span>
                        </div>
                        {item.notes && (
                          <p className="text-slate-500 text-[11px] italic pl-1">
                            Catatan: {item.notes}
                          </p>
                        )}
                      </div>

                      {/* Status Selector & Delete */}
                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label="Ubah status rencana tindakan"
                          value={item.status}
                          onChange={(e) => handleStatusChange(item.id, e.target.value as TreatmentPlanItem['status'])}
                          className={`text-xs font-bold rounded-lg border px-2.5 py-1.5 cursor-pointer focus:ring-1 focus:ring-teal-500 ${
                            item.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : item.status === 'approved'
                              ? 'bg-teal-50 text-teal-800 border-teal-300'
                              : item.status === 'cancelled'
                              ? 'bg-slate-100 text-slate-500 border-slate-200 line-through'
                              : 'bg-amber-50 text-amber-900 border-amber-200'
                          }`}
                        >
                          <option value="planned">⏳ Direncanakan</option>
                          <option value="approved">✅ Disetujui Pasien</option>
                          <option value="completed">🦷 Selesai Dilakukan</option>
                          <option value="cancelled">✕ Dibatalkan / Ditunda</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Hapus rencana tindakan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-center text-xs text-slate-400 italic">
                  Belum ada rencana tindakan untuk Fase {phaseNum}.
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal Add Treatment Plan */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Calculator className="w-4 h-4 text-teal-600" />
                <span>Tambah Rencana Tindakan Gigi</span>
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreatePlan} className="space-y-4 text-xs">
              {/* Fase Selection */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Tahapan / Fase Perawatan *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setFormPhase(num)}
                      className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                        formPhase === num
                          ? 'bg-teal-50 border-teal-500 text-teal-900 font-bold shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span className="block font-bold">Fase {num}</span>
                      <span className="text-[10px] text-slate-500">
                        {num === 1 ? 'Akut / Nyeri' : num === 2 ? 'Restorasi' : 'Estetika / Crown'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Tariff Picker */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Pilih Cepat dari Tarif Standar Klinik
                </label>
                <select
                  aria-label="Pilih prosedur dari tarif standar"
                  onChange={handleSelectTariffPreset}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs"
                >
                  <option value="">-- Pilih Prosedur & Tarif Standar --</option>
                  {DENTAL_PROCEDURE_TARIFFS.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.name} ({formatRupiah(t.defaultCost)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Tooth No & Procedure Name */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Elemen Gigi (FDI)
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: 16"
                    value={formToothNo}
                    onChange={(e) => setFormToothNo(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 font-mono text-center text-xs"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    Nama Tindakan / Prosedur *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Tambal Komposit Klas II"
                    value={formProcedure}
                    onChange={(e) => setFormProcedure(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              {/* Cost & Notes */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Perkiraan Biaya Tindakan (Rp) *
                </label>
                <input
                  type="number"
                  required
                  step={10000}
                  value={formCost}
                  onChange={(e) => setFormCost(Number(e.target.value) || 0)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 font-mono text-xs font-bold text-teal-800"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Catatan Klinis Tambahan
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Perlu foto rontgen periapikal sebelum preparasi"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="flex gap-2 pt-3 border-t justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl shadow-xs"
                >
                  Simpan Rencana
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Treatment Plan & Cost Proposal */}
      {printModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-2xl w-full p-8 shadow-2xl space-y-6 printable-document my-6 text-slate-900">
            {/* Non-print action header */}
            <div className="flex items-center justify-between border-b pb-3 no-print">
              <span className="text-xs font-bold text-slate-600">
                Pratinjau Lembar Estimasi Biaya & Rencana Perawatan
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintModalOpen(false)}
                  className="px-3 py-2 border rounded-xl text-xs font-bold"
                >
                  Tutup
                </button>
              </div>
            </div>

            {/* Document Body */}
            <div className="space-y-5 bg-white">
              {/* Letterhead */}
              <div className="text-center border-b-2 border-slate-900 pb-3 space-y-1">
                <h3 className="text-lg font-black uppercase tracking-tight text-slate-900">
                  Praktek Mandiri Dokter Gigi MYDSC
                </h3>
                <p className="text-xs text-slate-600">
                  Jl. Kesehatan No. 42, Kota Bandung · Telp / WA: 0812-3456-7890
                </p>
                <p className="text-[11px] font-mono text-slate-500">
                  Surat Rencana Perawatan & Perkiraan Biaya Kedokteran Gigi
                </p>
                <div className="h-0.5 bg-slate-900 mt-2" />
              </div>

              {/* Patient Meta */}
              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <p><span className="text-slate-500">Nama Pasien:</span> <strong>{patient.name}</strong></p>
                  <p><span className="text-slate-500">No. Rekam Medis:</span> <strong className="font-mono">RM-{patient.id.toUpperCase()}</strong></p>
                </div>
                <div className="text-right">
                  <p><span className="text-slate-500">Tanggal:</span> <strong>{new Date().toLocaleDateString('id-ID')}</strong></p>
                  <p><span className="text-slate-500">DPJP:</span> <strong>{user?.name || 'drg. Miftah Nuralamsyah'}</strong></p>
                </div>
              </div>

              {/* Table of Planned Treatments */}
              <table className="w-full text-xs text-left border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 font-bold border-b border-slate-300">
                    <th className="p-2 border-r border-slate-300">Fase</th>
                    <th className="p-2 border-r border-slate-300">Gigi</th>
                    <th className="p-2 border-r border-slate-300">Rencana Prosedur Tindakan</th>
                    <th className="p-2 border-r border-slate-300">Status</th>
                    <th className="p-2 text-right">Perkiraan Biaya</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {plans.map((p, i) => (
                    <tr key={p.id || i}>
                      <td className="p-2 border-r border-slate-200 font-bold">Fase {p.phase}</td>
                      <td className="p-2 border-r border-slate-200 font-mono">{p.toothNo ? `#${p.toothNo}` : '-'}</td>
                      <td className="p-2 border-r border-slate-200">
                        <strong>{p.procedureName}</strong>
                        {p.notes && <span className="block text-[11px] text-slate-500">{p.notes}</span>}
                      </td>
                      <td className="p-2 border-r border-slate-200 capitalize">
                        {p.status === 'completed' ? 'Selesai' : p.status === 'approved' ? 'Disetujui' : 'Rencana'}
                      </td>
                      <td className="p-2 text-right font-mono font-bold">
                        {formatRupiah(p.estimatedCost)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold text-slate-900 border-t-2 border-slate-900">
                    <td colSpan={4} className="p-2.5 text-right uppercase">
                      Total Perkiraan Biaya Perawatan:
                    </td>
                    <td className="p-2.5 text-right font-mono text-sm text-teal-800">
                      {formatRupiah(totalEstimated)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <p className="text-[10px] text-slate-500 italic leading-tight">
                *Catatan: Perkiraan biaya di atas dapat mengalami penyesuaian bergantung pada kondisi klinis gigi saat tindakan berlangsung dan komplikasi jaringan.
              </p>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-8 pt-6 text-center text-xs">
                <div className="space-y-12">
                  <p>Pasien / Wali yang Menyetujui,</p>
                  <p className="font-bold underline">({patient.name})</p>
                </div>
                <div className="space-y-12">
                  <p>Dokter Gigi Penanggung Jawab,</p>
                  <p className="font-bold underline">({user?.name || 'drg. Miftah Nuralamsyah'})</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
