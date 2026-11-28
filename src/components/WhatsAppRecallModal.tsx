import React, { useState } from 'react';
import { MessageSquare, X, Send, Copy, Check, Clock, Calendar, AlertCircle } from 'lucide-react';
import { useToast } from '../context/ToastContext';

interface WhatsAppRecallModalProps {
  isOpen: boolean;
  onClose: () => void;
  patientName: string;
  patientPhone?: string | null;
  lastService?: string;
  lastDate?: string;
  doctorName?: string;
  followUpPlan?: string;
}

export const WhatsAppRecallModal: React.FC<WhatsAppRecallModalProps> = ({
  isOpen,
  onClose,
  patientName,
  patientPhone,
  lastService = 'Perawatan Gigi',
  lastDate = 'hari ini',
  doctorName = 'drg. Miftah Nuralamsyah',
  followUpPlan = 'Kontrol evaluasi 2 minggu lagi',
}) => {
  const { success, error } = useToast();
  const [copied, setCopied] = useState(false);

  const [templateType, setTemplateType] = useState<'evaluation' | 'control' | 'hygiene'>('evaluation');

  const getDefaultMessage = (type: 'evaluation' | 'control' | 'hygiene') => {
    switch (type) {
      case 'evaluation':
        return `Halo Kak *${patientName}*, salam hangat dari Klinik Gigi MYDSC! 👋\n\nBagaimana kondisi giginya setelah perawatan *${lastService}* pada ${lastDate}? Apakah rasa ngilunya sudah berangsur reda?\n\nSesuai anjuran ${doctorName}: _"${followUpPlan}"_.\n\nBila ada keluhan atau rasa tidak nyaman, silakan balas pesan ini ya Kak agar dokter kami dapat memberikan saran tindak lanjut. Semoga lekas pulih! 🦷✨`;
      case 'control':
        return `Halo Kak *${patientName}*, ini pengingat jadwal kontrol gigi berkala dari Praktek Dokter Gigi MYDSC 🦷\n\nBerdasarkan rekam medis, Kakak dijadwalkan untuk kontrol rutin *${lastService}* (${followUpPlan}).\n\nApakah Kakak berkenan menjadwalkan kunjungan di minggu ini? Kami buka Sesi Pagi (09:00 - 12:00) dan Sesi Siang/Sore. Terima kasih! 🙏`;
      case 'hygiene':
        return `Halo Kak *${patientName}*! Jangan lupa instruksi pasca tindakan dari ${doctorName}:\n1. Hindari makan/minum yang terlalu panas/dingin hari ini.\n2. Tetap sikat gigi dengan perlahan menggunakan bulu halus.\n3. Habiskan obat sesuai resep bila diberikan.\n\nSalam sehat selalu dari keluarga besar Klinik Gigi MYDSC! 🦷`;
    }
  };

  const [message, setMessage] = useState<string>(() => getDefaultMessage('evaluation'));

  if (!isOpen) return null;

  const handleTemplateChange = (type: 'evaluation' | 'control' | 'hygiene') => {
    setTemplateType(type);
    setMessage(getDefaultMessage(type));
  };

  const cleanPhone = (patientPhone || '').replace(/[^0-9]/g, '').replace(/^0/, '62');

  const handleSendWA = () => {
    if (!cleanPhone) {
      error('Nomor telepon / WhatsApp pasien belum terdaftar.');
      return;
    }
    const url = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
    success('Membuka WhatsApp untuk mengirim pesan pengingat.');
    onClose();
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(message);
    setCopied(true);
    success('Teks pesan WhatsApp berhasil disalin ke clipboard.');
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full p-6 sm:p-7 shadow-2xl space-y-5 my-8 text-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900">
                Kirim Pengingat WhatsApp
              </h3>
              <p className="text-xs text-slate-500">
                Penerima: <strong>{patientName}</strong> ({patientPhone || 'Belum ada nomor'})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Warning if no phone */}
        {!cleanPhone && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Nomor telepon pasien belum diisi di profil. Kakak tetap bisa menyalin teks di bawah ini ke clipboard.
            </span>
          </div>
        )}

        {/* Template Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 block">
            Pilih Template Pesan:
          </label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleTemplateChange('evaluation')}
              className={`p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer text-center ${
                templateType === 'evaluation'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Evaluasi Pasca Perawatan
            </button>
            <button
              type="button"
              onClick={() => handleTemplateChange('control')}
              className={`p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer text-center ${
                templateType === 'control'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Pengingat Kontrol Rutin
            </button>
            <button
              type="button"
              onClick={() => handleTemplateChange('hygiene')}
              className={`p-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer text-center ${
                templateType === 'hygiene'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Instruksi Kebersihan
            </button>
          </div>
        </div>

        {/* Message Editor */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700 block">
            Pratinjau Isi Pesan (Dapat Diedit):
          </label>
          <textarea
            rows={7}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full text-xs p-3 rounded-2xl border border-slate-200 bg-slate-50 text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none font-sans leading-relaxed"
          />
        </div>

        {/* Actions */}
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4 text-slate-500" />}
            <span>{copied ? 'Tersalin!' : 'Salin Teks'}</span>
          </button>

          <button
            type="button"
            onClick={handleSendWA}
            disabled={!cleanPhone}
            className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer ${
              cleanPhone
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Send className="w-4 h-4" />
            <span>Kirim via WhatsApp</span>
          </button>
        </div>
      </div>
    </div>
  );
};
