import React, { useState, useEffect } from 'react';
import { api } from '../api/client';
import { ClinicConfig, Service, SessionCode } from '../api/types';
import { useToast } from '../context/ToastContext';
import { getSessionDetail } from '../utils/schedule';
import { 
  Stethoscope, 
  CheckCircle2, 
  Clock, 
  Calendar, 
  ShieldCheck, 
  ArrowLeft, 
  Sparkles,
  QrCode,
  Download,
  AlertCircle,
  Smartphone,
  ExternalLink
} from 'lucide-react';
import { generateQrDataUrl } from '../utils/pureQr';
import { getPortalLink } from '../utils/portalUrls';

interface WalkInPageProps {
  onBack?: () => void;
}

export const WalkInPage: React.FC<WalkInPageProps> = ({ onBack }) => {
  const { success, error } = useToast();

  const [clinicConfig, setClinicConfig] = useState<ClinicConfig | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [age, setAge] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [consent, setConsent] = useState<boolean>(true);
  const [offlineOnlyMode, setOfflineOnlyMode] = useState<boolean>(false);
  const [honeypot, setHoneypot] = useState<string>(''); // Spam protection
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const [result, setResult] = useState<{
    queueNo: string;
    session: SessionCode;
    patientName: string;
    serviceName: string;
  } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const trackerLinkHref = result
    ? getPortalLink('cek', `?q=${result.queueNo}&hp=${encodeURIComponent(phone)}`).href
    : '';

  useEffect(() => {
    if (result) {
      const linkInfo = getPortalLink('cek', `?q=${result.queueNo}&hp=${encodeURIComponent(phone)}`);
      const trackerUrl = linkInfo.isExternalSubdomain
        ? linkInfo.href
        : `${window.location.origin}${linkInfo.href}`;
      try {
        const dataUrl = generateQrDataUrl(trackerUrl, 200);
        setQrDataUrl(dataUrl);
      } catch (e) {
        console.error('Gagal generate QR', e);
      }
    }
  }, [result, phone]);

  useEffect(() => {
    api.getPublicConfig().then((cfg) => {
      setClinicConfig(cfg);
      setServices(cfg.services);
      setOfflineOnlyMode(!!cfg.offlineOnlyMode);
      if (cfg.services.length > 0) {
        setSelectedServiceId(cfg.services[0].id);
      }
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      error('Silakan isi nama lengkap pasien.');
      return;
    }
    const numAge = parseInt(age, 10);
    if (isNaN(numAge) || numAge <= 0 || numAge > 120) {
      error('Silakan masukkan umur yang valid (1-120).');
      return;
    }
    if (!consent) {
      error('Harap setujui ketentuan penggunaan data kesehatan.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.createWalkin({
        patientName: name.trim(),
        age: numAge,
        phone: phone.trim(),
        serviceId: selectedServiceId,
        consent,
        hp_field: honeypot,
      });

      try {
        sessionStorage.setItem('mydsc_my_queue_no', res.queueNo);
        if (phone.trim()) sessionStorage.setItem('mydsc_my_phone', phone.trim());
      } catch {}

      const svc = services.find((s) => s.id === selectedServiceId);
      setResult({
        queueNo: res.queueNo,
        session: res.session,
        patientName: name.trim(),
        serviceName: svc?.name || 'Pemeriksaan Gigi',
      });
      success(`Pendaftaran berhasil! Nomor antrean Anda: ${res.queueNo}`);
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'Gagal mendaftar antrean.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setName('');
    setAge('');
    setPhone('');
    setResult(null);
  };

  return (
    <div className="min-h-screen bg-white py-8 px-4 flex flex-col items-center justify-center font-sans">
      <div className="max-w-md w-full space-y-6">
        {/* Clinic Header */}
        <div className="text-center space-y-2">
          {onBack && (
            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 mb-2 cursor-pointer font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Halaman Utama</span>
            </button>
          )}

          <div className="w-16 h-16 bg-teal-600 rounded-3xl flex items-center justify-center text-white mx-auto shadow-md shadow-teal-600/20">
            <Stethoscope className="w-9 h-9" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {clinicConfig?.profile?.name || 'Praktek Mandiri Dokter Gigi MYDSC'}
          </h1>
          <p className="text-xs font-medium text-slate-500">
            Pendaftaran Mandiri & Ambil Nomor Antrean (Walk-in / Online)
          </p>
        </div>

        {/* Success Ticket Screen */}
        {result ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-sm space-y-6 text-center animate-in zoom-in-95">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-teal-700 bg-teal-50 px-3 py-1 rounded-full border border-teal-200">
                NOMOR ANTREAN ANDA
              </span>
              <div className="text-7xl font-black font-mono text-slate-900 mt-3 tabular-nums">
                {result.queueNo}
              </div>
              <p className="text-sm font-bold text-slate-800 mt-2">
                {result.patientName}
              </p>
              <p className="text-xs text-slate-500 font-medium">
                {result.serviceName}
              </p>
            </div>

            {/* Ticket details (tanpa estimasi jam dipanggil untuk pasien mandiri) */}
            <div className="bg-slate-50 rounded-2xl p-4 text-xs space-y-2 border border-slate-200">
              <div className="flex justify-between text-slate-600">
                <span>Sesi Praktek:</span>
                <span className="font-bold text-slate-900">
                  {clinicConfig
                    ? (() => {
                        const s = getSessionDetail(clinicConfig, result.session);
                        return `${s.name} (${s.startsAt} - ${s.endsAt} WIB)`;
                      })()
                    : `Sesi ${result.session}`}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Status Antrean:</span>
                <span className="font-bold text-teal-700">
                  Terdaftar (Menunggu Panggilan Dokter)
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Ruang Pelayanan:</span>
                <span className="font-semibold text-slate-800">
                  Dental Unit 1 atau Dental Unit 2
                </span>
              </div>
            </div>

            {/* QR Code Pantau Antrean di HP */}
            {qrDataUrl && (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col items-center gap-2">
                <div className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-teal-600" />
                  <span>Pantau Antrean Live dari HP</span>
                </div>
                <div className="p-2 bg-white rounded-xl shadow-2xs border border-slate-200">
                  <img src={qrDataUrl} alt="QR Code Cek Antrean" className="w-32 h-32" />
                </div>
                <p className="text-[11px] text-slate-500 max-w-xs text-center leading-tight">
                  Arahkan kamera HP ke QR Code ini untuk memantau status dan sisa antrean Anda secara real-time.
                </p>
                <a
                  href={trackerLinkHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-teal-700 hover:text-teal-900 font-bold underline mt-1"
                >
                  <span>Buka Status Antrean di HP Ini</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-left text-xs text-amber-900 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>Petunjuk Ruang Tunggu Pasien:</span>
              </p>
              <p className="text-[11px] text-amber-800 leading-relaxed">
                Silakan duduk di ruang tunggu klinik. Nomor antrean dan nama Anda akan ditampilkan pada layar TV utama serta diumumkan melalui pengeras suara otomatis saat giliran Anda tiba.
              </p>
            </div>

            <div className="space-y-2 pt-2">
              <button
                onClick={() => window.print()}
                className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Cetak / Simpan Bukti Antrean</span>
              </button>

              <button
                onClick={handleResetForm}
                className="w-full py-2.5 text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Daftar Pasien Baru Lainnya
              </button>
            </div>
          </div>
        ) : (
          /* Registration Form */
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-sm space-y-5"
          >
            {/* Spam Honeypot Field */}
            <input
              type="text"
              name="hp_field"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="hidden"
              tabIndex={-1}
              autoComplete="off"
            />

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Nama Lengkap Pasien *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Rian Pratama"
                className="w-full text-sm p-3 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Umur (Tahun) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={120}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="25"
                  className="w-full text-sm p-3 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Nomor WhatsApp / HP
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                  className="w-full text-sm p-3 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
                />
              </div>
            </div>

            {/* Service Selection Cards */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-2">
                Pilih Jenis Layanan Gigi *
              </label>
              <div className="grid grid-cols-1 gap-2 max-h-[220px] overflow-y-auto pr-1">
                {services.map((svc) => (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => setSelectedServiceId(svc.id)}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                      selectedServiceId === svc.id
                        ? 'bg-teal-50 border-teal-500 ring-2 ring-teal-500/20'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-xs text-slate-900">
                        {svc.name}
                      </div>
                      {svc.description && (
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {svc.description}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Health Data Consent Checkbox */}
            <div className="flex items-start gap-2.5 pt-1">
              <input
                id="consent"
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
              />
              <label
                htmlFor="consent"
                className="text-xs text-slate-600 cursor-pointer select-none leading-relaxed"
              >
                Saya menyetujui penggunaan data identitas dan keluhan ini semata-mata untuk kepentingan antrean dan rekam medis dental klinik MYDSC sesuai standar etika profesi kedokteran gigi.
              </label>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white font-bold rounded-xl text-sm transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Memproses Antrean...</span>
              ) : (
                <>
                  <QrCode className="w-4 h-4" />
                  <span>Ambil Nomor Antrean Sekarang</span>
                </>
              )}
            </button>

            {/* Direct WhatsApp booking option (Only when not offline-only) */}
            {!offlineOnlyMode ? (
              <div className="pt-3 border-t border-slate-100 text-center space-y-2">
                <p className="text-xs text-slate-500">
                  Atau ingin tanya jadwal & mendaftar via WhatsApp?
                </p>
                <a
                  href={`https://api.whatsapp.com/send?phone=6281234567890&text=${encodeURIComponent("Halo Admin Praktek Mandiri Dokter Gigi MYDSC, saya ingin mendaftar janji temu periksa gigi...")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition-colors shadow-2xs"
                >
                  <span>💬 Chat & Daftar via WhatsApp Klinik</span>
                </a>
              </div>
            ) : (
              <div className="pt-3 border-t border-slate-100 text-center space-y-1">
                <p className="text-[11px] text-teal-800 font-medium bg-teal-50 border border-teal-200 py-2 px-3 rounded-xl">
                  🏥 <strong>Mode Standalone Mandiri:</strong> Nomor antrean langsung terhubung ke layar TV ruang periksa tanpa membutuhkan internet atau WhatsApp.
                </p>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
