import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { PatientDetail, PatientSummary } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Odontogram, ToothConditionData } from '../components/Odontogram';
import { 
  Search, 
  Calendar, 
  Clock, 
  FileText, 
  Lock, 
  ChevronRight, 
  Edit3, 
  ShieldAlert,
  Stethoscope,
  AlertTriangle,
  HeartPulse,
  Activity,
  CheckCircle2,
  X,
  Printer,
  Download,
  FileSpreadsheet,
  Calculator,
  FileSignature,
  Pill
} from 'lucide-react';
import { exportPatientsToCsv, exportVisitsToCsv } from '../utils/export';
import { TreatmentPlanTab } from '../components/TreatmentPlanTab';
import { InformedConsentTab } from '../components/InformedConsentTab';
import { PrescriptionTab } from '../components/PrescriptionTab';

export const PatientsPage: React.FC = () => {
  const { user, canAccessClinical, isSuperAdmin, isAdmin } = useAuth();
  const { success, error, info } = useToast();

  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedPatient, setSelectedPatient] = useState<PatientDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  // R7: Patient detail sub-tabs
  const [detailSubTab, setDetailSubTab] = useState<'records' | 'treatment-plan' | 'consent' | 'prescriptions'>('records');

  // Edit patient identity modal
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false);
  const [editForm, setEditForm] = useState<{ name: string; age: number; phone: string }>({
    name: '',
    age: 0,
    phone: '',
  });

  // Edit medical conditions & allergies modal
  const [medicalModalOpen, setMedicalModalOpen] = useState<boolean>(false);
  const [medicalForm, setMedicalForm] = useState<{ allergies: string; medicalConditions: string }>({
    allergies: '',
    medicalConditions: '',
  });

  // Printable Medical Resume Modal
  const [printResumeOpen, setPrintResumeOpen] = useState<boolean>(false);

  const handleExportPatients = async () => {
    try {
      const fullPatients = await api.getAllPatientDetails();
      exportPatientsToCsv(fullPatients);
      success(`Data ${fullPatients.length} pasien berhasil diekspor ke format CSV.`);
    } catch {
      error('Gagal mengekspor data pasien');
    }
  };

  const handleExportVisits = async () => {
    try {
      const fullPatients = await api.getAllPatientDetails();
      exportVisitsToCsv(fullPatients);
      success('Riwayat seluruh tindakan medis pasien berhasil diekspor ke CSV.');
    } catch {
      error('Gagal mengekspor riwayat tindakan');
    }
  };

  const loadPatients = async (query = '') => {
    try {
      setLoading(true);
      const list = await api.getPatients(query);
      setPatients(list);
    } catch (err: unknown) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatients(searchTerm);
  }, [searchTerm]);

  const handleSelectPatient = async (id: string) => {
    try {
      const detail = await api.getPatientDetail(id);
      setSelectedPatient(detail);
      setEditForm({
        name: detail.name,
        age: detail.age,
        phone: detail.phone || '',
      });
      setMedicalForm({
        allergies: detail.allergies || '',
        medicalConditions: detail.medicalConditions || '',
      });
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'Gagal memuat rekam medis');
    }
  };

  const handleUpdatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) return;
    try {
      const updated = await api.updatePatientDetail(selectedPatient.id, {
        name: editForm.name,
        age: editForm.age,
        phone: editForm.phone,
      });
      setSelectedPatient(updated);
      setEditModalOpen(false);
      success('Data identitas pasien berhasil diperbarui.');
      loadPatients(searchTerm);
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'Gagal memperbarui data');
    }
  };

  const handleUpdateMedical = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) return;
    try {
      const updated = await api.updatePatientMedical(selectedPatient.id, {
        allergies: medicalForm.allergies.trim() || null,
        medicalConditions: medicalForm.medicalConditions.trim() || null,
      });
      setSelectedPatient(updated);
      setMedicalModalOpen(false);
      success('Catatan riwayat medis & alergi pasien berhasil disimpan.');
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'Gagal memperbarui data medis');
    }
  };

  // Reconstruct cumulative tooth conditions from patient's visit history
  const getCumulativeToothConditions = (patient: PatientDetail): Record<string, ToothConditionData> => {
    const conditions: Record<string, ToothConditionData> = {};
    if (!patient.visits) return conditions;

    // Process from oldest to newest visit so newer treatments overwrite older ones
    const reversedVisits = [...patient.visits].reverse();
    reversedVisits.forEach((v) => {
      if (v.note && v.note.teeth) {
        v.note.teeth.forEach((t) => {
          const text = (v.note?.treatment || '').toLowerCase();
          let status: ToothConditionData['status'] = 'filling';
          if (text.includes('karies') || text.includes('lubang') || text.includes('cavitas')) {
            status = 'caries';
          } else if (text.includes('cabut') || text.includes('ekstraksi') || text.includes('hilang')) {
            status = 'missing';
          } else if (text.includes('mahkota') || text.includes('crown')) {
            status = 'crown';
          } else if (text.includes('psa') || text.includes('saluran akar') || text.includes('endodontik')) {
            status = 'root_canal';
          } else if (text.includes('impaksi')) {
            status = 'impaction';
          } else if (text.includes('jembatan') || text.includes('bridge')) {
            status = 'bridge';
          }

          conditions[t] = {
            status,
            notes: `${v.date} (${v.service.name}): ${v.note?.treatment}`,
          };
        });
      }
    });

    return conditions;
  };

  const cumulativeConditions = selectedPatient ? getCumulativeToothConditions(selectedPatient) : {};
  const treatedTeethList = Object.keys(cumulativeConditions);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Title & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Data Pasien & Rekam Medis
          </h1>
          <p className="text-xs text-slate-500">
            Pencarian rekam medis terpadu, odontogram kumulatif, dan riwayat tindakan klinis
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPatients}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            title="Download CSV master data pasien"
          >
            <Download className="w-3.5 h-3.5 text-teal-600" />
            <span>Ekspor Pasien (CSV)</span>
          </button>
          {(canAccessClinical || isSuperAdmin) && (
            <button
              onClick={handleExportVisits}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
              title="Download CSV riwayat seluruh tindakan klinis"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
              <span>Ekspor Tindakan Medis</span>
            </button>
          )}
        </div>
      </div>

      {/* Privacy Notice Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-center gap-3 text-xs text-amber-900 shadow-2xs">
        <ShieldAlert className="w-5 h-5 shrink-0 text-amber-600" />
        <p className="leading-relaxed">
          <strong>Pemberitahuan Kerahasiaan Medis & Audit Akses:</strong> Rekam medis pasien bersifat rahasia dan setiap kali dibuka akan dicatat dalam Log Audit Rekam Medis klinik demi kepatuhan hukum dan etika medis.
        </p>
      </div>

      {/* Grid: Patient List (Left) and Medical Record Detail (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Search & Patient List */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Cari pasien berdasarkan nama atau no HP..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-xs pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>

            <div className="space-y-2 max-h-[660px] overflow-y-auto pr-1">
              {patients.map((p) => {
                const isSelected = selectedPatient?.id === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => handleSelectPatient(p.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50/90 border-teal-500 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <h4 className="font-bold text-xs text-slate-900">
                        {p.name}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                        {p.age} th · {p.phone || 'Tanpa no HP'}
                      </p>
                      <p className="text-[10px] text-teal-700 font-semibold mt-1">
                        Kunjungan ke-{p.visitCount} {p.lastVisitAt && `· Terakhir: ${p.lastVisitAt.slice(0, 10)}`}
                      </p>
                    </div>
                    <ChevronRight className={`w-4 h-4 ${isSelected ? 'text-teal-600' : 'text-slate-400'}`} />
                  </button>
                );
              })}

              {patients.length === 0 && !loading && (
                <div className="py-8 text-center text-xs text-slate-400">
                  Pasien tidak ditemukan.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Detail Rekam Medis & Odontogram */}
        <div className="lg:col-span-7">
          {selectedPatient ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-2xs space-y-6">
              {/* Patient Header */}
              <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-xl font-bold text-slate-900">
                    {selectedPatient.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1 font-mono">
                    <span>{selectedPatient.age} tahun</span>
                    <span>·</span>
                    <span>{selectedPatient.phone || 'Nomor HP tidak tercatat'}</span>
                    <span>·</span>
                    <span className="text-teal-700 font-bold font-sans">
                      Total {selectedPatient.visitCount} Kali Kunjungan
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {canAccessClinical && (
                    <button
                      onClick={() => setPrintResumeOpen(true)}
                      className="px-3.5 py-1.5 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-bold text-teal-800 flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                      title="Cetak lembar ringkasan rekam medis resmi"
                    >
                      <Printer className="w-3.5 h-3.5 text-teal-600" />
                      <span>Cetak Resume Medis</span>
                    </button>
                  )}
                  <button
                    onClick={() => setEditModalOpen(true)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Ubah Identitas</span>
                  </button>
                </div>
              </div>

              {/* Non-Doctor Access Notice (Strict Clinical Charting Separation) */}
              {!canAccessClinical ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                    <div className="flex items-center gap-2 font-bold text-slate-700">
                      <Lock className="w-4 h-4 text-slate-500" />
                      <span>
                        {isSuperAdmin || isAdmin
                          ? 'Mode Pemantauan Manajemen (Non-Dokter)'
                          : 'Hak Akses Terbatas (Staf Pendaftaran)'}
                      </span>
                    </div>
                    <p className="text-slate-500 leading-relaxed">
                      {isSuperAdmin || isAdmin
                        ? 'Pengisian odontogram FDI, diagnosa klinis, dan resep dokter dikhususkan untuk akun Dokter Gigi pemeriksa. Akun Owner/Admin dapat memantau daftar pasien, jadwal kunjungan, serta mengekspor laporan klinik.'
                        : 'Sesuai peraturan privasi rekam medis klinik, catatan klinis, diagnosa dokter, riwayat alergi, dan skema odontogram tidak dirender untuk peran staf pendaftaran.'}
                    </p>
                  </div>

                  {/* Staf can view basic visit schedule list */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Riwayat Kehadiran Kunjungan Pasien
                    </h4>
                    <div className="space-y-2">
                      {selectedPatient.visits.map((v, idx) => (
                        <div
                          key={v.visitId || idx}
                          className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between text-xs"
                        >
                          <div>
                            <span className="font-bold text-slate-800">{v.date}</span>
                            <span className="text-slate-500 ml-2">Sesi {v.session}</span>
                          </div>
                          <span className="font-semibold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200">
                            {v.service.name}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* Clinical Access for Doctors & Admins */
                <div className="space-y-6">
                  {/* R7 Sub-tabs bar */}
                  <div className="flex items-center gap-1.5 border-b border-slate-200 pb-2 overflow-x-auto text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setDetailSubTab('records')}
                      className={`px-3 py-1.5 rounded-xl cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                        detailSubTab === 'records'
                          ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5 text-teal-600" />
                      <span>Rekam Medis & Odontogram</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDetailSubTab('treatment-plan')}
                      className={`px-3 py-1.5 rounded-xl cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                        detailSubTab === 'treatment-plan'
                          ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <Calculator className="w-3.5 h-3.5 text-teal-600" />
                      <span>Rencana Perawatan & Biaya ({selectedPatient.treatmentPlans?.length || 0})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDetailSubTab('consent')}
                      className={`px-3 py-1.5 rounded-xl cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                        detailSubTab === 'consent'
                          ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <FileSignature className="w-3.5 h-3.5 text-teal-600" />
                      <span>Informed Consent ({selectedPatient.informedConsents?.length || 0})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDetailSubTab('prescriptions')}
                      className={`px-3 py-1.5 rounded-xl cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                        detailSubTab === 'prescriptions'
                          ? 'bg-teal-50 text-teal-800 border border-teal-200 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <Pill className="w-3.5 h-3.5 text-teal-600" />
                      <span>Resep Obat & Kontrol</span>
                    </button>
                  </div>

                  {/* Sub-tab 1: Rekam Medis & Odontogram */}
                  {detailSubTab === 'records' && (
                    <div className="space-y-6 animate-in fade-in">
                      {/* Allergies & Medical Conditions Card */}
                      <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <HeartPulse className="w-4 h-4 text-rose-600" />
                        <span>Alergi Obat & Riwayat Penyakit Sistemik</span>
                      </h4>
                      <button
                        type="button"
                        onClick={() => setMedicalModalOpen(true)}
                        className="text-xs font-bold text-teal-700 hover:text-teal-800 bg-white hover:bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Ubah Riwayat Medis</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {/* Allergies */}
                      <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                          <span>Riwayat Alergi Obat</span>
                        </span>
                        {selectedPatient.allergies ? (
                          <div className="inline-flex items-center gap-1.5 text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg font-bold">
                            <span className="w-2 h-2 rounded-full bg-rose-600" />
                            <span>{selectedPatient.allergies}</span>
                          </div>
                        ) : (
                          <p className="text-slate-400 italic">
                            Tidak ada riwayat alergi obat yang dilaporkan.
                          </p>
                        )}
                      </div>

                      {/* Medical Conditions */}
                      <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                          <Activity className="w-3.5 h-3.5 text-sky-500" />
                          <span>Kondisi Medis / Penyakit Sistemik</span>
                        </span>
                        {selectedPatient.medicalConditions ? (
                          <div className="inline-flex items-center gap-1.5 text-sky-800 bg-sky-50 border border-sky-200 px-2.5 py-1 rounded-lg font-bold">
                            <span className="w-2 h-2 rounded-full bg-sky-600" />
                            <span>{selectedPatient.medicalConditions}</span>
                          </div>
                        ) : (
                          <p className="text-slate-400 italic">
                            Tidak ada riwayat penyakit sistemik yang dilaporkan.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Odontogram Rekam Medis Kumulatif */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                        <span className="text-base">🦷</span>
                        <span>Odontogram Rekam Medis (Riwayat Kumulatif Pasien)</span>
                      </h4>
                      <span className="text-[11px] font-bold text-teal-700 bg-teal-50 border border-teal-200 px-2.5 py-0.5 rounded-full">
                        {treatedTeethList.length} Gigi Pernah Ditangani
                      </span>
                    </div>

                    <Odontogram
                      conditions={cumulativeConditions}
                      selectedTeeth={treatedTeethList}
                      readOnly={true}
                      showSummary={true}
                    />
                  </div>

                  {/* Visit Timeline */}
                  <div className="space-y-4 pt-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-teal-600" />
                      <span>Riwayat Tindakan Klinis & Catatan Dokter</span>
                    </h4>

                    {selectedPatient.visits && selectedPatient.visits.length > 0 ? (
                      <div className="space-y-4">
                        {selectedPatient.visits.map((v, idx) => (
                          <div
                            key={v.visitId || idx}
                            className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                          >
                            <div className="flex items-center justify-between border-b border-slate-200/80 pb-2.5">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-800">
                                  {v.date} (Sesi {v.session})
                                </span>
                                {v.note?.doctorName && (
                                  <span className="text-[11px] font-medium text-slate-500">
                                    · DPJP: {v.note.doctorName}
                                  </span>
                                )}
                              </div>
                              <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200">
                                {v.service.name}
                              </span>
                            </div>

                            {v.note ? (
                              <div className="space-y-2 text-xs">
                                {/* Teeth involved badge */}
                                {v.note.teeth && v.note.teeth.length > 0 && (
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-[11px] font-bold text-slate-600">Gigi:</span>
                                    {v.note.teeth.map((t) => (
                                      <span
                                        key={t}
                                        className="font-mono text-[10px] font-bold bg-white border border-teal-300 text-teal-800 px-2 py-0.5 rounded-md shadow-2xs"
                                      >
                                        #{t}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  <div className="space-y-1 bg-white p-2.5 rounded-xl border border-slate-200">
                                    <span className="font-bold text-slate-500 block text-[11px]">
                                      Keluhan Utama:
                                    </span>
                                    <p className="text-slate-800">
                                      {v.note.chiefComplaint || '-'}
                                    </p>
                                  </div>

                                  <div className="space-y-1 bg-white p-2.5 rounded-xl border border-slate-200">
                                    <span className="font-bold text-slate-500 block text-[11px]">
                                      Tindakan Klinis:
                                    </span>
                                    <p className="text-slate-800 font-medium">
                                      {v.note.treatment || '-'}
                                    </p>
                                  </div>

                                  <div className="space-y-1 bg-white p-2.5 rounded-xl border border-slate-200">
                                    <span className="font-bold text-slate-500 block text-[11px]">
                                      Catatan Dokter / Resep:
                                    </span>
                                    <p className="text-slate-800">
                                      {v.note.notes || '-'}
                                    </p>
                                  </div>

                                  <div className="space-y-1 bg-white p-2.5 rounded-xl border border-slate-200">
                                    <span className="font-bold text-slate-500 block text-[11px]">
                                      Anjuran Kontrol:
                                    </span>
                                    <p className="text-slate-800 font-semibold text-teal-700">
                                      {v.note.followUp || '-'}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-slate-400 italic">
                                Belum ada catatan klinis terperinci untuk kunjungan ini.
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-8 text-center border border-dashed border-slate-200 rounded-2xl text-xs text-slate-400">
                        Pasien ini belum memiliki catatan kunjungan sebelumnya.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Sub-tab 2: Treatment Plan */}
              {detailSubTab === 'treatment-plan' && (
                <TreatmentPlanTab
                  patient={selectedPatient}
                  onRefresh={() => {
                    if (selectedPatient) {
                      api.getPatient(selectedPatient.id).then((p: PatientDetail) => {
                        if (p) setSelectedPatient(p);
                      });
                    }
                  }}
                />
              )}

              {/* Sub-tab 3: Informed Consent */}
              {detailSubTab === 'consent' && (
                <InformedConsentTab
                  patient={selectedPatient}
                  onRefresh={() => {
                    if (selectedPatient) {
                      api.getPatient(selectedPatient.id).then((p: PatientDetail) => {
                        if (p) setSelectedPatient(p);
                      });
                    }
                  }}
                />
              )}

              {/* Sub-tab 4: Prescriptions */}
              {detailSubTab === 'prescriptions' && (
                <PrescriptionTab
                  patient={selectedPatient}
                  onRefresh={() => {
                    if (selectedPatient) {
                      api.getPatient(selectedPatient.id).then((p: PatientDetail) => {
                        if (p) setSelectedPatient(p);
                      });
                    }
                  }}
                />
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400 space-y-2">
          <Stethoscope className="w-10 h-10 mx-auto text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">Pilih salah satu pasien di sebelah kiri</p>
          <p className="text-xs text-slate-400">
            Untuk meninjau rekam medis lengkap, alergi, dan peta odontogram klinis.
          </p>
        </div>
      )}
    </div>
  </div>

      {/* Edit Patient Identity Modal */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">
              Ubah Identitas Pasien
            </h3>
            <form onSubmit={handleUpdatePatient} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Pasien
                </label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Umur (Tahun)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={120}
                  value={editForm.age}
                  onChange={(e) => setEditForm({ ...editForm, age: parseInt(e.target.value, 10) || 0 })}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nomor Telepon / WhatsApp
                </label>
                <input
                  type="text"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900"
                />
              </div>

              <div className="flex gap-2 justify-end pt-3">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-xs"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Medical Conditions & Allergies Modal */}
      {medicalModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <HeartPulse className="w-5 h-5 text-rose-600" />
                  <span>Ubah Riwayat Medis: {selectedPatient?.name}</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Perbarui catatan alergi obat dan penyakit sistemik pasien.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMedicalModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateMedical} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                  <span>Riwayat Alergi Obat</span>
                </label>
                <input
                  type="text"
                  value={medicalForm.allergies}
                  onChange={(e) => setMedicalForm({ ...medicalForm, allergies: e.target.value })}
                  placeholder="Contoh: Alergi Penisilin / Amoksisilin (ruam kulit), Alergi NSAID"
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Kosongkan bila pasien tidak memiliki riwayat alergi obat.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-sky-500" />
                  <span>Kondisi Medis / Penyakit Sistemik</span>
                </label>
                <input
                  type="text"
                  value={medicalForm.medicalConditions}
                  onChange={(e) => setMedicalForm({ ...medicalForm, medicalConditions: e.target.value })}
                  placeholder="Contoh: Hipertensi terkontrol, Diabetes Melitus, Maag kronis, Hamil trimester 2"
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Penting dicatat untuk kehati-hatian tindakan anestesi lokal dan resep obat.
                </p>
              </div>

              <div className="flex gap-2 justify-end pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setMedicalModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-xs"
                >
                  Simpan Catatan Medis
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Clinical Medical Resume Modal */}
      {printResumeOpen && selectedPatient && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-3xl w-full p-8 shadow-2xl space-y-6 printable-document my-8 text-slate-900">
            {/* Modal Bar: Non-printable */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 no-print">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-teal-600" />
                <span className="text-sm font-bold text-slate-800">
                  Pratinjau Lembar Resume Medis Pasien
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak / Simpan PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintResumeOpen(false)}
                  className="px-3 py-2 border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>

            {/* Document Body (Printable Paper) */}
            <div className="space-y-6 bg-white p-2">
              {/* Kop Surat Klinik */}
              <div className="border-b-2 border-slate-900 pb-3 text-center space-y-1">
                <h2 className="text-xl font-black tracking-tight text-slate-900 uppercase">
                  Praktek Mandiri Dokter Gigi MYDSC
                </h2>
                <p className="text-xs text-slate-600">
                  Jl. Kesehatan No. 42, Kota Bandung · Telp / WA: 0812-3456-7890 · Email: klinik@mydsc.example.com
                </p>
                <p className="text-[11px] font-mono text-slate-500">
                  Surat Izin Praktik (SIP): 503/SIP-DG/DPMPTSP/2024 · DPJP: drg. Miftah Nuralamsyah / drg. Sarah Farida
                </p>
                <div className="h-0.5 bg-slate-900 mt-2" />
              </div>

              {/* Document Title & Meta */}
              <div className="flex items-start justify-between text-xs">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 underline uppercase tracking-wide">
                    Resume Medis & Riwayat Perawatan Pasien
                  </h3>
                  <p className="text-slate-500 font-mono text-[11px] mt-0.5">
                    No. Rekam Medis: RM-{selectedPatient.id.toUpperCase()}
                  </p>
                </div>
                <div className="text-right text-[11px] text-slate-600">
                  <p>Tanggal Cetak: <strong>{new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</strong></p>
                  <p>Dicetak oleh: <strong>{user?.name || 'Dokter DPJP'}</strong></p>
                </div>
              </div>

              {/* Data Identitas Pasien */}
              <div className="border border-slate-300 rounded-xl p-3.5 bg-slate-50/50 text-xs space-y-2">
                <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                  I. Identitas Pasien
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block text-[10px]">Nama Pasien:</span>
                    <strong className="text-slate-900">{selectedPatient.name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Usia:</span>
                    <strong className="text-slate-900">{selectedPatient.age} Tahun</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Nomor Telepon:</span>
                    <strong className="text-slate-900 font-mono">{selectedPatient.phone || '-'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[10px]">Total Kunjungan:</span>
                    <strong className="text-slate-900">{selectedPatient.visitCount} Kali</strong>
                  </div>
                </div>
              </div>

              {/* Alergi & Kondisi Medis */}
              <div className="border border-slate-300 rounded-xl p-3.5 text-xs space-y-2">
                <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                  II. Catatan Medis & Riwayat Alergi
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-2 bg-rose-50/70 border border-rose-200 rounded-lg">
                    <span className="font-bold text-rose-900 text-[11px] block">Alergi Obat:</span>
                    <p className="text-rose-800 font-semibold mt-0.5">
                      {selectedPatient.allergies || 'Tidak ada riwayat alergi obat yang dilaporkan'}
                    </p>
                  </div>
                  <div className="p-2 bg-sky-50/70 border border-sky-200 rounded-lg">
                    <span className="font-bold text-sky-900 text-[11px] block">Penyakit Sistemik / Kondisi Khusus:</span>
                    <p className="text-sky-800 font-semibold mt-0.5">
                      {selectedPatient.medicalConditions || 'Tidak ada riwayat penyakit sistemik yang dilaporkan'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Gigi Terlibat (Odontogram Summary) */}
              <div className="border border-slate-300 rounded-xl p-3.5 text-xs space-y-2">
                <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                  III. Ringkasan Status Odontogram (Notasi FDI)
                </h4>
                {treatedTeethList.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {treatedTeethList.map((t) => (
                      <span
                        key={t}
                        className="px-2.5 py-1 bg-teal-50 border border-teal-300 rounded-lg font-mono font-bold text-teal-900 text-xs"
                      >
                        Gigi #{t}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-500 italic">Belum ada tindakan spesifik pada elemen gigi tercatat.</p>
                )}
              </div>

              {/* Riwayat Tindakan Klinis */}
              <div className="border border-slate-300 rounded-xl p-3.5 text-xs space-y-3">
                <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                  IV. Riwayat Tindakan Medis & Resep Obat
                </h4>
                <div className="space-y-3">
                  {selectedPatient.visits && selectedPatient.visits.length > 0 ? (
                    selectedPatient.visits.map((v, i) => (
                      <div key={v.visitId || i} className="border-b border-slate-200 pb-2.5 last:border-0 last:pb-0 text-xs">
                        <div className="flex justify-between font-bold text-slate-800 mb-1">
                          <span>{v.date} (Sesi {v.session}) · {v.service.name}</span>
                          <span className="text-slate-600 font-mono text-[11px]">DPJP: {v.note?.doctorName || 'drg. Miftah Nuralamsyah'}</span>
                        </div>
                        {v.note ? (
                          <div className="space-y-1 text-slate-700 text-[11px]">
                            {v.note.teeth && v.note.teeth.length > 0 && (
                              <p><strong>Elemen Gigi:</strong> {v.note.teeth.join(', ')}</p>
                            )}
                            <p><strong>Keluhan:</strong> {v.note.chiefComplaint || '-'}</p>
                            <p><strong>Tindakan:</strong> {v.note.treatment || '-'}</p>
                            <p><strong>Resep / Catatan:</strong> {v.note.notes || '-'}</p>
                            {v.note.followUp && (
                              <p className="text-teal-800"><strong>Anjuran Kontrol:</strong> {v.note.followUp}</p>
                            )}
                          </div>
                        ) : (
                          <p className="text-slate-400 italic">Catatan belum terinci.</p>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-slate-400 italic">Tidak ada riwayat kunjungan.</p>
                  )}
                </div>
              </div>

              {/* Tanda Tangan DPJP */}
              <div className="pt-6 flex justify-end">
                <div className="text-center w-64 space-y-12">
                  <p className="text-xs text-slate-600">
                    Kota Bandung, {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}<br />
                    Dokter Gigi Penanggung Jawab,
                  </p>
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-slate-900 underline">
                      {user?.name || 'drg. Miftah Nuralamsyah'}
                    </p>
                    <p className="text-[10px] text-slate-500 font-mono">
                      SIP: 503/SIP-DG/DPMPTSP/2024
                    </p>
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
