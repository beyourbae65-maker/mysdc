import React, { useState, useRef, useEffect } from 'react';
import { InformedConsent, PatientDetail } from '../api/types';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { 
  FileSignature, 
  Plus, 
  CheckCircle2, 
  Printer, 
  Trash2, 
  PenTool, 
  ShieldCheck, 
  AlertTriangle,
  RotateCcw,
  X,
  FileText
} from 'lucide-react';

interface InformedConsentTabProps {
  patient: PatientDetail;
  onRefresh: () => void;
}

interface ConsentTemplate {
  title: string;
  defaultDiagnosis: string;
  defaultProcedure: string;
  defaultRisks: string;
  defaultAlternatives: string;
}

const CONSENT_TEMPLATES: ConsentTemplate[] = [
  {
    title: 'Persetujuan Tindakan Pencabutan Gigi Permanen & Anestesi Lokal',
    defaultDiagnosis: 'Gangren Radix / Karies Profunda Perforasi gigi permanen',
    defaultProcedure: 'Pemberian anestesi lokal infiltrasi/blok dan ekstraksi gigi serta pembersihan soket tulang alveolar.',
    defaultRisks: 'Pendarahan pasca ekstraksi, pembengkakan gusi, rasa nyeri dan kaku rahang temporer (2-3 hari), risiko dry socket bila gumpalan darah lepas.',
    defaultAlternatives: 'Perawatan Saluran Akar (PSA) disertai mahkota tiruan bila jaringan mahkota masih memadai.',
  },
  {
    title: 'Persetujuan Perawatan Saluran Akar (PSA / Endodontik)',
    defaultDiagnosis: 'Pulpitis Irreversibel / Nekrosis Pulpa gigi',
    defaultProcedure: 'Pembukaan atap pulpa, pembersihan & sterilisasi saluran akar (kemomekanis), medikamen intra-kanal, dan obturasi gutaperca hermetis.',
    defaultRisks: 'Sensasi ngilu sementara pasca instrumentasi, flare-up jaringan periapikal, risiko fraktur instrumen file pada saluran akar yang sangat bengkok.',
    defaultAlternatives: 'Pencabutan gigi (ekstraksi) diikuti pembuatan gigi tiruan.',
  },
  {
    title: 'Persetujuan Tindakan Bedah Gigi Bungsu Terpendam (Odontektomi)',
    defaultDiagnosis: 'Impaksi Gigi Molar Ketiga (M3) dengan Perikoronitis berulang',
    defaultProcedure: 'Insisi mukoperiosteal flap, ostektomi (pengurangan tulang pendukung), separasi mahkota/akar gigi impaksi, dan penjahitan luka (suture).',
    defaultRisks: 'Pembengkakan pipi (edema) 3-5 hari, trismus (kesulitan membuka mulut lebar sementara), pendarahan, parestesia saraf alveolaris inferior/lingualis temporer.',
    defaultAlternatives: 'Operkulektomi (pemotongan gusi penutup) atau observasi berkala.',
  },
  {
    title: 'Persetujuan Pemutihan Gigi Estetik (In-Office Teeth Whitening)',
    defaultDiagnosis: 'Disklorisasi enamel gigi / Diskolorisasi ekstrinsik',
    defaultProcedure: 'Isolasi gingival barrier pelindung gusi dan aplikasi gel Hidrogen Peroksida 35% yang diaktivasi sinar LED dental bleaching.',
    defaultRisks: 'Sensitivitas atau ngilu gigi sementara (12-24 jam pasca bleaching), iritasi gusi ringan bila ada kebocoran barrier.',
    defaultAlternatives: 'Veneer komposit / porcelain.',
  },
];

export const InformedConsentTab: React.FC<InformedConsentTabProps> = ({ patient, onRefresh }) => {
  const { user } = useAuth();
  const { success, error } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [printConsent, setPrintConsent] = useState<InformedConsent | null>(null);

  // Form state
  const [formTitle, setFormTitle] = useState(CONSENT_TEMPLATES[0].title);
  const [formDiagnosis, setFormDiagnosis] = useState(CONSENT_TEMPLATES[0].defaultDiagnosis);
  const [formProcedure, setFormProcedure] = useState(CONSENT_TEMPLATES[0].defaultProcedure);
  const [formRisks, setFormRisks] = useState(CONSENT_TEMPLATES[0].defaultRisks);
  const [formAlternatives, setFormAlternatives] = useState(CONSENT_TEMPLATES[0].defaultAlternatives);
  const [formSignerName, setFormSignerName] = useState(patient.name);
  const [formSignerRelation, setFormSignerRelation] = useState<InformedConsent['signerRelation']>('diri_sendiri');

  // Canvas state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);

  const consents = patient.informedConsents || [];

  const handleSelectTemplate = (idx: number) => {
    const tpl = CONSENT_TEMPLATES[idx];
    if (!tpl) return;
    setFormTitle(tpl.title);
    setFormDiagnosis(tpl.defaultDiagnosis);
    setFormProcedure(tpl.defaultProcedure);
    setFormRisks(tpl.defaultRisks);
    setFormAlternatives(tpl.defaultAlternatives);
  };

  // Canvas touch & mouse handlers
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setIsDrawing(true);
    setHasSignature(true);
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(clientX - rect.left, clientY - rect.top);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    ctx.lineTo(clientX - rect.left, clientY - rect.top);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const handleSaveConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDiagnosis.trim() || !formProcedure.trim()) {
      error('Lengkapi diagnosa dan prosedur tindakan.');
      return;
    }

    if (!formSignerName.trim()) {
      error('Masukkan nama pemberi persetujuan.');
      return;
    }

    const canvas = canvasRef.current;
    let signatureDataUrl = '';
    if (canvas && hasSignature) {
      signatureDataUrl = canvas.toDataURL('image/png');
    }

    try {
      await api.addInformedConsent({
        patientId: patient.id,
        title: formTitle,
        diagnosis: formDiagnosis,
        procedure: formProcedure,
        risks: formRisks,
        alternatives: formAlternatives,
        signerName: formSignerName.trim(),
        signerRelation: formSignerRelation,
        doctorName: user?.name || 'drg. Miftah Nuralamsyah',
        patientSignature: signatureDataUrl,
        status: 'agreed',
      });

      success('Lembar Informed Consent berhasil ditandatangani dan disimpan.');
      setModalOpen(false);
      clearCanvas();
      onRefresh();
    } catch {
      error('Gagal menyimpan informed consent.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <FileSignature className="w-4 h-4 text-teal-600" />
            <span>Persetujuan Tindakan Kedokteran Gigi (Informed Consent Digital)</span>
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">
            Dokumentasi digital persetujuan tindakan invasif/bedah minor sesuai Permenkes RI No. 290/2008
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormSignerName(patient.name);
            setModalOpen(true);
          }}
          className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>+ Buat Informed Consent Baru</span>
        </button>
      </div>

      {/* List of Consents */}
      {consents.length > 0 ? (
        <div className="grid grid-cols-1 gap-4">
          {consents.map((c) => (
            <div
              key={c.id}
              className="border border-slate-200 rounded-2xl bg-white p-5 space-y-4 shadow-2xs hover:border-teal-300 transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>Telah Disetujui (Agreed)</span>
                    </span>
                    <h5 className="font-bold text-xs text-slate-900">{c.title}</h5>
                  </div>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Disetujui pada: {new Date(c.agreedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })} WIB · DPJP: {c.doctorName}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setPrintConsent(c)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-2xs shrink-0"
                >
                  <Printer className="w-3.5 h-3.5 text-teal-600" />
                  <span>Cetak Surat</span>
                </button>
              </div>

              {/* Consent Information Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl space-y-1">
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">
                    Diagnosa Klinis:
                  </span>
                  <p className="text-slate-800 font-medium">{c.diagnosis}</p>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl space-y-1">
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">
                    Prosedur Tindakan yang Disetujui:
                  </span>
                  <p className="text-slate-800 font-medium">{c.procedure}</p>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl space-y-1">
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">
                    Penjelasan Risiko & Komplikasi:
                  </span>
                  <p className="text-slate-600 leading-relaxed text-[11px]">{c.risks}</p>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl space-y-1">
                  <span className="text-slate-500 text-[10px] uppercase font-bold block">
                    Pemberi Persetujuan & Tanda Tangan:
                  </span>
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-slate-900">{c.signerName}</p>
                      <p className="text-[10px] text-slate-400 capitalize">Hubungan: {c.signerRelation.replace('_', ' ')}</p>
                    </div>
                    {c.patientSignature ? (
                      <div className="bg-white border border-slate-200 rounded p-1">
                        <img
                          src={c.patientSignature}
                          alt="Tanda Tangan Pasien"
                          className="h-10 w-24 object-contain"
                        />
                      </div>
                    ) : (
                      <span className="text-[10px] text-slate-400 italic">Tanda tangan tercatat digital</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-10 border border-dashed border-slate-200 rounded-2xl text-center space-y-2 bg-white">
          <FileSignature className="w-8 h-8 mx-auto text-slate-300" />
          <p className="text-xs font-bold text-slate-700">Belum Ada Informed Consent Tercatat</p>
          <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
            Gunakan tombol di atas sebelum melakukan tindakan invasif seperti pencabutan gigi, anestesi, atau perawatan saluran akar.
          </p>
        </div>
      )}

      {/* Modal Buat Informed Consent Baru */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-2xl w-full p-6 shadow-2xl space-y-5 my-6 max-h-[92vh] overflow-y-auto text-slate-900">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <FileSignature className="w-4 h-4 text-teal-600" />
                <span>Formulir Persetujuan Tindakan Kedokteran Gigi</span>
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveConsent} className="space-y-4 text-xs">
              {/* Template Presets */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Pilih Template Standar Tindakan
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CONSENT_TEMPLATES.map((tpl, idx) => (
                    <button
                      key={tpl.title}
                      type="button"
                      onClick={() => handleSelectTemplate(idx)}
                      className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-300 text-left transition-colors cursor-pointer text-slate-800"
                    >
                      <strong className="block text-slate-900 text-[11px] truncate">{tpl.title}</strong>
                      <span className="text-[10px] text-slate-500 block truncate">{tpl.defaultProcedure}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Title & Diagnosis */}
              <div className="space-y-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Judul Formulir Tindakan *
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Diagnosa Klinis Dokter *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Gangren Radix gigi 46, Pulpitis Irreversibel"
                    value={formDiagnosis}
                    onChange={(e) => setFormDiagnosis(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Tata Cara Prosedur Tindakan *
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={formProcedure}
                    onChange={(e) => setFormProcedure(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Risiko & Komplikasi yang Mungkin Terjadi
                  </label>
                  <textarea
                    rows={2}
                    value={formRisks}
                    onChange={(e) => setFormRisks(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Alternatif Tindakan Lain
                  </label>
                  <input
                    type="text"
                    value={formAlternatives}
                    onChange={(e) => setFormAlternatives(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              {/* Signer Identity */}
              <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <h5 className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                  Data Pemberi Persetujuan (Pasien / Keluarga)
                </h5>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Nama Lengkap Penandatangan *
                    </label>
                    <input
                      type="text"
                      required
                      value={formSignerName}
                      onChange={(e) => setFormSignerName(e.target.value)}
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Hubungan dengan Pasien *
                    </label>
                    <select
                      aria-label="Hubungan dengan pasien"
                      value={formSignerRelation}
                      onChange={(e) => setFormSignerRelation(e.target.value as InformedConsent['signerRelation'])}
                      className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                    >
                      <option value="diri_sendiri">Pasien Sendiri</option>
                      <option value="orang_tua">Orang Tua / Ibu / Ayah</option>
                      <option value="suami_istri">Suami / Istri</option>
                      <option value="anak">Anak Kandung</option>
                      <option value="wali">Wali / Keluarga Lainnya</option>
                    </select>
                  </div>
                </div>

                {/* Digital Signature Canvas */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-700 flex items-center gap-1.5">
                      <PenTool className="w-3.5 h-3.5 text-teal-600" />
                      <span>Tanda Tangan Digital Pasien / Wali (Sentuh / Mouse)</span>
                    </label>
                    <button
                      type="button"
                      onClick={clearCanvas}
                      className="text-[11px] font-bold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Ulangi Tanda Tangan</span>
                    </button>
                  </div>

                  <div className="border-2 border-dashed border-slate-300 rounded-xl bg-white p-1 overflow-hidden relative">
                    <canvas
                      ref={canvasRef}
                      width={560}
                      height={130}
                      onMouseDown={startDrawing}
                      onMouseMove={draw}
                      onMouseUp={stopDrawing}
                      onMouseLeave={stopDrawing}
                      onTouchStart={startDrawing}
                      onTouchMove={draw}
                      onTouchEnd={stopDrawing}
                      className="w-full h-32 touch-none cursor-crosshair bg-white"
                    />
                    {!hasSignature && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-slate-300 text-xs italic">
                        Bubuhkan tanda tangan di area kotak ini
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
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
                  Simpan Persetujuan (Informed Consent)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Informed Consent Modal */}
      {printConsent && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-2xl w-full p-8 shadow-2xl space-y-6 printable-document my-6 text-slate-900">
            {/* Non-print action header */}
            <div className="flex items-center justify-between border-b pb-3 no-print">
              <span className="text-xs font-bold text-slate-600">
                Pratinjau Surat Persetujuan Tindakan Kedokteran Gigi (Informed Consent)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak / Simpan PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintConsent(null)}
                  className="px-3 py-2 border rounded-xl text-xs font-bold"
                >
                  Tutup
                </button>
              </div>
            </div>

            {/* Document Body */}
            <div className="space-y-5 bg-white text-xs">
              {/* Letterhead */}
              <div className="text-center border-b-2 border-slate-900 pb-3 space-y-1">
                <h3 className="text-lg font-black uppercase tracking-tight text-slate-900">
                  Praktek Mandiri Dokter Gigi MYDSC
                </h3>
                <p className="text-xs text-slate-600">
                  Jl. Kesehatan No. 42, Kota Bandung · Telp / WA: 0812-3456-7890
                </p>
                <p className="text-[11px] font-mono text-slate-500">
                  Surat Izin Praktik (SIP): 503/SIP-DG/DPMPTSP/2024
                </p>
                <div className="h-0.5 bg-slate-900 mt-2" />
              </div>

              <div className="text-center space-y-0.5">
                <h4 className="font-extrabold text-sm uppercase underline text-slate-900">
                  Surat Persetujuan Tindakan Kedokteran Gigi (Informed Consent)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Sesuai Permenkes RI No. 290/Menkes/Per/III/2008 tentang Persetujuan Tindakan Kedokteran
                </p>
              </div>

              {/* Patient Meta */}
              <div className="border border-slate-300 p-3 rounded-xl bg-slate-50 space-y-1">
                <p>Saya yang bertanda tangan di bawah ini:</p>
                <div className="grid grid-cols-2 gap-2 pt-1 font-medium">
                  <p>Nama: <strong>{printConsent.signerName}</strong></p>
                  <p>Hubungan dengan Pasien: <strong className="capitalize">{printConsent.signerRelation.replace('_', ' ')}</strong></p>
                  <p>Nama Pasien: <strong>{patient.name}</strong> ({patient.age} tahun)</p>
                  <p>No. Rekam Medis: <strong className="font-mono">RM-{patient.id.toUpperCase()}</strong></p>
                </div>
              </div>

              <div className="space-y-3 border border-slate-300 p-3.5 rounded-xl">
                <div>
                  <strong className="block text-slate-900">1. Tindakan yang Diberikan Persetujuan:</strong>
                  <p className="text-slate-700">{printConsent.title}</p>
                </div>

                <div>
                  <strong className="block text-slate-900">2. Diagnosa Medis:</strong>
                  <p className="text-slate-700">{printConsent.diagnosis}</p>
                </div>

                <div>
                  <strong className="block text-slate-900">3. Tata Cara Pelaksanaan Tindakan:</strong>
                  <p className="text-slate-700">{printConsent.procedure}</p>
                </div>

                <div>
                  <strong className="block text-slate-900">4. Risiko & Komplikasi yang Mungkin Terjadi:</strong>
                  <p className="text-slate-700 leading-relaxed">{printConsent.risks}</p>
                </div>

                {printConsent.alternatives && (
                  <div>
                    <strong className="block text-slate-900">5. Alternatif Tindakan:</strong>
                    <p className="text-slate-700">{printConsent.alternatives}</p>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed text-justify">
                Dengan ini menyatakan bahwa saya telah mendapatkan penjelasan yang cukup dan memuaskan dari Dokter Gigi mengenai tujuan, tata cara, risiko, serta alternatif tindakan di atas, dan dengan penuh kesadaran <strong>MENYETUJUI</strong> pelaksanaan tindakan kedokteran gigi tersebut.
              </p>

              {/* Signatures */}
              <div className="grid grid-cols-2 gap-6 pt-6 text-center text-xs">
                <div className="space-y-3">
                  <p>Bandung, {new Date(printConsent.agreedAt).toLocaleDateString('id-ID')}<br />Pemberi Persetujuan,</p>
                  {printConsent.patientSignature ? (
                    <img
                      src={printConsent.patientSignature}
                      alt="Tanda Tangan"
                      className="h-14 mx-auto object-contain"
                    />
                  ) : (
                    <div className="h-14 flex items-center justify-center text-slate-400 italic">
                      (Tanda Tangan Digital)
                    </div>
                  )}
                  <p className="font-bold underline">({printConsent.signerName})</p>
                </div>

                <div className="space-y-3">
                  <p>Dokter Gigi Penanggung Jawab Pelayanan (DPJP),</p>
                  <div className="h-14 flex items-center justify-center">
                    <span className="text-[11px] font-mono text-teal-800 font-bold bg-teal-50 border border-teal-200 px-3 py-1 rounded">
                      DPJP TERVERIFIKASI
                    </span>
                  </div>
                  <p className="font-bold underline">({printConsent.doctorName})</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
