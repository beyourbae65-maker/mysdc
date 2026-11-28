import React, { useState } from 'react';
import { PatientDetail, PrescriptionItem } from '../api/types';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { 
  DENTAL_DRUG_FORMULARY, 
  checkDrugAllergyConflict, 
  DentalDrug 
} from '../utils/formulary';
import { 
  Pill, 
  Plus, 
  CheckCircle2, 
  Printer, 
  Trash2, 
  AlertTriangle, 
  ShieldAlert, 
  MessageSquare, 
  ExternalLink,
  Clock,
  X
} from 'lucide-react';

interface PrescriptionTabProps {
  patient: PatientDetail;
  onRefresh: () => void;
}

export const PrescriptionTab: React.FC<PrescriptionTabProps> = ({ patient, onRefresh }) => {
  const { user } = useAuth();
  const { success, error } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [printModalOpen, setPrintModalOpen] = useState(false);

  // New prescription form state
  const [selectedDrug, setSelectedDrug] = useState<DentalDrug | null>(null);
  const [formDosage, setFormDosage] = useState('');
  const [formFrequency, setFormFrequency] = useState('');
  const [formTiming, setFormTiming] = useState('');
  const [formDuration, setFormDuration] = useState('');
  const [formQuantity, setFormQuantity] = useState('');
  const [formNotes, setFormNotes] = useState('');

  // Target visit to attach prescription
  const latestVisit = patient.visits && patient.visits.length > 0 ? patient.visits[0] : null;

  const handleSelectDrug = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const drugId = e.target.value;
    if (!drugId) {
      setSelectedDrug(null);
      return;
    }
    const found = DENTAL_DRUG_FORMULARY.find((d) => d.id === drugId);
    if (found) {
      setSelectedDrug(found);
      setFormDosage(found.defaultDosage);
      setFormFrequency(found.defaultFrequency);
      setFormTiming(found.defaultTiming);
      setFormDuration(found.defaultDuration);
      setFormQuantity(found.defaultQuantity);
      setFormNotes(found.notes);
    }
  };

  // Check allergy conflict dynamically
  const allergyStatus = selectedDrug
    ? checkDrugAllergyConflict(selectedDrug, patient.allergies, patient.medicalConditions)
    : null;

  const handleAddPrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!latestVisit) {
      error('Pasien belum memiliki riwayat kunjungan.');
      return;
    }
    if (!selectedDrug) {
      error('Pilih obat dari formularium.');
      return;
    }

    if (allergyStatus?.severity === 'danger') {
      const confirmForce = window.confirm(
        `PERINGATAN KRITIS: Obat ${selectedDrug.name} kontraindikasi dengan riwayat ${patient.allergies}. Apakah Anda yakin tetap meresepkan atas indikasi khusus?`
      );
      if (!confirmForce) return;
    }

    const newItem: PrescriptionItem = {
      id: `rx-${Date.now()}`,
      medicineName: selectedDrug.name,
      category: selectedDrug.category,
      dosage: formDosage,
      frequency: formFrequency,
      timing: formTiming,
      duration: formDuration,
      quantity: formQuantity,
      notes: formNotes,
    };

    const currentRx = latestVisit.note?.prescriptions || [];
    const updatedRx = [...currentRx, newItem];

    try {
      await api.saveVisitPrescriptions(latestVisit.visitId, updatedRx);
      success(`Resep ${selectedDrug.name} berhasil ditambahkan ke rekam medis.`);
      setModalOpen(false);
      setSelectedDrug(null);
      onRefresh();
    } catch {
      error('Gagal menyimpan resep obat.');
    }
  };

  const handleDeleteRx = async (visitId: string, rxId: string) => {
    const visit = patient.visits.find((v) => v.visitId === visitId);
    if (!visit || !visit.note) return;
    const filtered = (visit.note.prescriptions || []).filter((rx) => rx.id !== rxId);

    try {
      await api.saveVisitPrescriptions(visitId, filtered);
      success('Resep obat berhasil dihapus.');
      onRefresh();
    } catch {
      error('Gagal menghapus resep.');
    }
  };

  // Send WhatsApp follow-up reminder
  const handleSendWaFollowUp = (visitDate: string, serviceName: string, customAdvice?: string) => {
    if (!patient.phone) {
      error('Nomor telepon pasien tidak tercatat.');
      return;
    }

    const cleanPhone = patient.phone.replace(/\D/g, '');
    const intlPhone = cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone;

    const message = `Halo Kak ${patient.name}, salam hangat dari Praktek Dokter Gigi MYDSC 😊

Kami ingin menanyakan kabar dan kondisi gigi Kak ${patient.name} pasca perawatan *${serviceName}* pada tanggal ${visitDate}.

${customAdvice ? `*Petunjuk Perawatan Dokter:* \n${customAdvice}\n\n` : ''}Jangan lupa untuk tetap menjaga kebersihan rongga mulut. Apabila ada keluhan nyeri hebat, pembengkakan, atau tambalan mengganjal, jangan ragu untuk segera menghubungi kami kembali ya Kak.

Terima kasih dan semoga lekas pulih! ✨
—
*Praktek Mandiri Dokter Gigi MYDSC*
Jl. Kesehatan No. 42 · WA: 0812-3456-7890`;

    const waUrl = `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank');
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Pill className="w-4 h-4 text-teal-600" />
            <span>Manajemen Resep Obat Elektronik (e-Prescription) & Kontrol</span>
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Formularium obat kedokteran gigi terstandar dengan deteksi dini interaksi alergi pasien
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setPrintModalOpen(true)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <Printer className="w-3.5 h-3.5 text-teal-600" />
            <span>Cetak Salinan Resep</span>
          </button>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Resepkan Obat</span>
          </button>
        </div>
      </div>

      {/* Allergies Notice Banner */}
      {patient.allergies && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs flex items-center gap-2.5 text-rose-900">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <div>
            <strong>Peringatan Riwayat Alergi Pasien:</strong> {patient.allergies}
          </div>
        </div>
      )}

      {/* List Prescriptions Grouped by Visit */}
      {patient.visits && patient.visits.length > 0 ? (
        <div className="space-y-4">
          {patient.visits.map((v) => {
            const rxList = v.note?.prescriptions || [];

            return (
              <div key={v.visitId} className="border border-slate-200 rounded-2xl bg-white overflow-hidden shadow-2xs">
                <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{v.date} (Sesi {v.session})</span>
                    <span className="text-slate-400 font-mono">·</span>
                    <span className="text-teal-700 font-bold">{v.service.name}</span>
                    <span className="text-slate-400 font-mono">·</span>
                    <span className="text-slate-500">DPJP: {v.note?.doctorName || 'drg. Miftah Nuralamsyah'}</span>
                  </div>

                  {/* Send WA Follow-up button */}
                  {patient.phone && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSendWaFollowUp(
                          v.date,
                          v.service.name,
                          v.note?.followUp || v.note?.notes || 'Minum obat teratur dan hindari mengunyah makanan keras di sisi gigi yang dirawat.'
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-2xs"
                      title="Kirim pesan WhatsApp pengingat kontrol & perawatan"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Kirim Pengingat Kontrol (WA)</span>
                    </button>
                  )}
                </div>

                {rxList.length > 0 ? (
                  <div className="divide-y divide-slate-100 p-2">
                    {rxList.map((rx) => (
                      <div key={rx.id} className="p-3 flex items-start justify-between gap-3 text-xs hover:bg-slate-50/60 rounded-xl transition-colors">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-teal-800 text-xs font-mono">R /</span>
                            <strong className="text-slate-900 text-sm">{rx.medicineName}</strong>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600 uppercase">
                              No. {rx.quantity}
                            </span>
                          </div>
                          <div className="text-slate-600 font-medium pl-6">
                            Signa: <strong className="text-slate-800">{rx.frequency}</strong> · {rx.timing} · Durasi: {rx.duration}
                          </div>
                          {rx.notes && (
                            <p className="text-[11px] text-slate-500 italic pl-6">
                              Catatan: {rx.notes}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteRx(v.visitId, rx.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Hapus item resep"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 text-center text-xs text-slate-400 italic">
                    Belum ada resep obat terdata pada kunjungan ini. Klik <strong>"+ Resepkan Obat"</strong> untuk menambahkan.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-10 border border-dashed border-slate-200 rounded-2xl text-center text-xs text-slate-400">
          Pasien belum memiliki riwayat kunjungan.
        </div>
      )}

      {/* Modal Tambah Resep Obat */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full p-6 shadow-2xl space-y-4 text-slate-900">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Pill className="w-4 h-4 text-teal-600" />
                <span>Resepkan Obat Gigi (Formularium)</span>
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddPrescription} className="space-y-4 text-xs">
              {/* Formulary Select */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Pilih Obat dari Formularium Standar Klinik *
                </label>
                <select
                  aria-label="Pilih obat dari formularium"
                  onChange={handleSelectDrug}
                  required
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                >
                  <option value="">-- Pilih Obat Gigi --</option>
                  {DENTAL_DRUG_FORMULARY.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.categoryLabel})
                    </option>
                  ))}
                </select>
              </div>

              {/* Dynamic Allergy Conflict Banner */}
              {allergyStatus && allergyStatus.hasConflict && (
                <div
                  className={`p-3 rounded-xl text-xs space-y-1 border ${
                    allergyStatus.severity === 'danger'
                      ? 'bg-rose-50 border-rose-300 text-rose-900'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{allergyStatus.severity === 'danger' ? 'KONTRAINDIKASI ALERGI TERDETEKSI' : 'PERINGATAN SENSITIVITAS'}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">{allergyStatus.message}</p>
                </div>
              )}

              {/* Dosage & Frequency */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Dosis</label>
                  <input
                    type="text"
                    value={formDosage}
                    onChange={(e) => setFormDosage(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Frekuensi (Signa)</label>
                  <input
                    type="text"
                    placeholder="Contoh: 3 x 1 sehari"
                    value={formFrequency}
                    onChange={(e) => setFormFrequency(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs font-bold"
                  />
                </div>
              </div>

              {/* Timing & Duration */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Aturan Minum</label>
                  <input
                    type="text"
                    placeholder="Contoh: Sesudah makan"
                    value={formTiming}
                    onChange={(e) => setFormTiming(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Jumlah Obat (Iter)</label>
                  <input
                    type="text"
                    placeholder="Contoh: 15 kaplet"
                    value={formQuantity}
                    onChange={(e) => setFormQuantity(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs font-bold font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Petunjuk Khusus Pasien</label>
                <input
                  type="text"
                  placeholder="Contoh: Wajib dihabiskan walau nyeri sudah mereda"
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
                  Tambahkan Resep
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Doctor Prescription Slip */}
      {printModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-5 printable-document my-6 text-slate-900">
            <div className="flex items-center justify-between border-b pb-3 no-print">
              <span className="text-xs font-bold text-slate-600">
                Pratinjau Salinan Resep Dokter Gigi
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Resep</span>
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

            {/* Prescription Slip Layout */}
            <div className="space-y-4 bg-white text-xs border border-slate-300 p-5 rounded-2xl">
              {/* Letterhead */}
              <div className="text-center border-b-2 border-slate-900 pb-2 space-y-0.5">
                <h4 className="font-black text-sm uppercase tracking-tight text-slate-900">
                  Praktek Mandiri Dokter Gigi MYDSC
                </h4>
                <p className="text-[11px] text-slate-600">
                  Jl. Kesehatan No. 42, Kota Bandung · Telp: 0812-3456-7890
                </p>
                <p className="text-[10px] font-mono text-slate-500">
                  SIP: 503/SIP-DG/DPMPTSP/2024 · DPJP: {user?.name || 'drg. Miftah Nuralamsyah'}
                </p>
                <div className="h-0.5 bg-slate-900 mt-2" />
              </div>

              {/* Prescription Body */}
              <div className="space-y-4 py-2">
                {patient.visits.flatMap((v) => v.note?.prescriptions || []).length > 0 ? (
                  patient.visits.flatMap((v) => v.note?.prescriptions || []).map((rx, idx) => (
                    <div key={rx.id || idx} className="space-y-0.5">
                      <div className="flex justify-between items-baseline">
                        <span className="font-serif font-black text-base text-slate-900">
                          R / {rx.medicineName}
                        </span>
                        <span className="font-mono font-bold text-xs">No. {rx.quantity}</span>
                      </div>
                      <p className="font-serif italic text-slate-700 text-[11px] pl-6">
                        S. {rx.frequency} ({rx.timing}) — {rx.duration}
                      </p>
                      {rx.notes && (
                        <p className="text-[10px] text-slate-500 pl-6">Cat: {rx.notes}</p>
                      )}
                      <div className="border-b border-dashed border-slate-300 pt-2" />
                    </div>
                  ))
                ) : (
                  <p className="text-slate-400 italic text-center py-4">Belum ada resep obat tercatat.</p>
                )}
              </div>

              {/* Patient & Doctor Footer */}
              <div className="pt-4 border-t border-slate-300 space-y-2">
                <div className="flex justify-between text-[11px]">
                  <div>
                    <p>Pro: <strong>{patient.name}</strong> ({patient.age} tahun)</p>
                    <p className="font-mono text-[10px] text-slate-500">No. RM: RM-{patient.id.toUpperCase()}</p>
                  </div>
                  <div className="text-right">
                    <p>Bandung, {new Date().toLocaleDateString('id-ID')}</p>
                    <div className="h-10" />
                    <p className="font-bold underline">({user?.name || 'drg. Miftah Nuralamsyah'})</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
