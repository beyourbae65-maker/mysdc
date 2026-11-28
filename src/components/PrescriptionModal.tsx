import React, { useState } from 'react';
import { Printer, MessageSquare, X, Plus, Trash2, Pill, Check } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export interface PrescriptionItem {
  id: string;
  name: string;
  dosage: string;
  quantity: string;
  instruction: string;
}

interface PrescriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  patientName: string;
  patientAge: number;
  patientPhone?: string | null;
  allergies?: string | null;
  doctorName?: string;
  defaultNotes?: string;
}

export const PrescriptionModal: React.FC<PrescriptionModalProps> = ({
  isOpen,
  onClose,
  patientName,
  patientAge,
  patientPhone,
  allergies,
  doctorName,
  defaultNotes = '',
}) => {
  const { user } = useAuth();
  const { success } = useToast();

  const currentDoctor = doctorName || user?.name || 'drg. Miftah Nuralamsyah';
  const sipNumber = currentDoctor.includes('Sarah') 
    ? '503/SIP-DG/028/DPMPTSP/2023' 
    : '503/SIP-DG/015/DPMPTSP/2024';

  const [items, setItems] = useState<PrescriptionItem[]>(() => {
    // If defaultNotes contain text, try to extract or provide sensible defaults
    if (defaultNotes && (defaultNotes.toLowerCase().includes('amox') || defaultNotes.toLowerCase().includes('obat'))) {
      return [
        {
          id: '1',
          name: 'Amoxicillin 500 mg',
          dosage: '500 mg',
          quantity: 'X (Sepuluh)',
          instruction: '3 x sehari 1 tablet setelah makan sampai habis',
        },
        {
          id: '2',
          name: 'Asam Mefenamat 500 mg',
          dosage: '500 mg',
          quantity: 'X (Sepuluh)',
          instruction: '3 x sehari 1 tablet bila timbul rasa nyeri (setelah makan)',
        },
      ];
    }
    return [
      {
        id: '1',
        name: 'Amoxicillin / Antibiotik',
        dosage: '500 mg',
        quantity: 'XII',
        instruction: '3 x sehari 1 tablet sesudah makan (habiskan)',
      },
      {
        id: '2',
        name: 'Asam Mefenamat / Paracetamol',
        dosage: '500 mg',
        quantity: 'X',
        instruction: '3 x sehari 1 tablet bila sakit / ngilu',
      },
      {
        id: '3',
        name: 'Chlorhexidine Gluconate 0.2% Obat Kumur',
        dosage: '60 mL',
        quantity: '1 Fls',
        instruction: '2 x sehari 10-15 ml kumur selama 1 menit (pagi & malam)',
      },
    ];
  });

  const [newItemName, setNewItemName] = useState('');
  const [newItemDosage, setNewItemDosage] = useState('');
  const [newItemQty, setNewItemQty] = useState('');
  const [newItemInstruction, setNewItemInstruction] = useState('');

  if (!isOpen) return null;

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;
    const item: PrescriptionItem = {
      id: Date.now().toString(),
      name: newItemName.trim(),
      dosage: newItemDosage.trim() || '-',
      quantity: newItemQty.trim() || 'X',
      instruction: newItemInstruction.trim() || 'Sesuai anjuran',
    };
    setItems([...items, item]);
    setNewItemName('');
    setNewItemDosage('');
    setNewItemQty('');
    setNewItemInstruction('');
  };

  const handleRemoveItem = (id: string) => {
    setItems(items.filter((it) => it.id !== id));
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSendWA = () => {
    if (!patientPhone) {
      alert('Nomor WhatsApp pasien belum terdaftar pada data rekam medis.');
      return;
    }
    const cleanPhone = patientPhone.replace(/[^0-9]/g, '').replace(/^0/, '62');
    const rxText = items
      .map((it, idx) => `${idx + 1}. *${it.name}* (Jml: ${it.quantity})\n   Aturan: ${it.instruction}`)
      .join('\n\n');

    const message = `Halo Kak *${patientName}*, berikut adalah salinan resep obat dari *${currentDoctor}* (Praktek Mandiri Dokter Gigi MYDSC):\n\n${rxText}\n\n⚠️ *Perhatian:* Harap konsumsi obat sesuai aturan pakai dan habiskan antibiotik bila diresepkan.\nSemoga lekas pulih! 🦷✨`;

    const url = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(message)}`;
    window.open(url, '_blank');
    success('Membuka WhatsApp untuk mengirim salinan resep.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl border border-slate-200 max-w-2xl w-full p-6 sm:p-8 shadow-2xl space-y-6 printable-document my-8 text-slate-900">
        {/* Action Bar (Screen Only) */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 no-print">
          <div className="flex items-center gap-2">
            <Pill className="w-5 h-5 text-teal-600" />
            <h3 className="font-extrabold text-base text-slate-900">
              Lembar Resep Dokter Gigi (R/)
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Resep</span>
            </button>
            {patientPhone && (
              <button
                type="button"
                onClick={handleSendWA}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
              >
                <MessageSquare className="w-4 h-4" />
                <span>Kirim WA</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Prescription Paper Document */}
        <div className="border border-slate-200 p-6 sm:p-8 rounded-2xl bg-white space-y-5">
          {/* Header Dokter & Klinik */}
          <div className="border-b-2 border-slate-900 pb-3 text-center space-y-0.5">
            <h2 className="text-lg font-black tracking-tight uppercase text-slate-900">
              PRAKTEK MANDIRI DOKTER GIGI MYDSC
            </h2>
            <p className="text-xs font-bold text-slate-800">
              {currentDoctor}
            </p>
            <p className="text-[11px] font-mono text-slate-600">
              SIP: {sipNumber}
            </p>
            <p className="text-[10px] text-slate-500">
              Jl. Kesehatan No. 42 Bandung · Telp: (022) 8765-4321 / WA: 0812-3456-7890
            </p>
            <div className="h-0.5 bg-slate-900 mt-2" />
          </div>

          {/* Tanggal & Lokasi */}
          <div className="flex justify-between items-center text-xs text-slate-700">
            <span>Bandung, {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
            {allergies && (
              <span className="font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200 text-[11px]">
                ⚠️ Alergi Obat: {allergies}
              </span>
            )}
          </div>

          {/* R/ Medication List */}
          <div className="space-y-4 min-h-[180px] py-2">
            {items.map((item, index) => (
              <div key={item.id} className="relative group border-b border-slate-100 pb-3">
                <div className="flex items-start gap-3">
                  <span className="text-2xl font-serif italic font-bold text-teal-800 select-none">
                    R/
                  </span>
                  <div className="flex-1 space-y-0.5">
                    <div className="flex justify-between items-baseline font-bold text-sm text-slate-900">
                      <span>{item.name}</span>
                      <span className="font-mono text-xs text-slate-700">No. {item.quantity}</span>
                    </div>
                    <p className="text-xs text-slate-700 italic">
                      ∫ {item.instruction}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveItem(item.id)}
                    className="no-print opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 transition-opacity cursor-pointer"
                    title="Hapus obat"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {items.length === 0 && (
              <p className="text-center text-xs text-slate-400 py-6 italic">
                Belum ada obat yang dimasukkan ke dalam lembar resep.
              </p>
            )}
          </div>

          {/* Form Tambah Obat (Screen Only) */}
          <form onSubmit={handleAddItem} className="no-print bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
            <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
              <Plus className="w-3.5 h-3.5 text-teal-600" />
              <span>Tambah Item Obat Baru ke Resep</span>
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                placeholder="Nama Obat (misal: Amoxicillin 500mg)"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                className="text-xs p-2 rounded-lg border border-slate-200 bg-white sm:col-span-2"
              />
              <input
                type="text"
                placeholder="Jumlah (mis: X / 1 Fls)"
                value={newItemQty}
                onChange={(e) => setNewItemQty(e.target.value)}
                className="text-xs p-2 rounded-lg border border-slate-200 bg-white"
              />
              <input
                type="text"
                placeholder="Dosis (mis: 500mg)"
                value={newItemDosage}
                onChange={(e) => setNewItemDosage(e.target.value)}
                className="text-xs p-2 rounded-lg border border-slate-200 bg-white"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Aturan Pakai (mis: 3 x sehari 1 tablet sesudah makan)"
                value={newItemInstruction}
                onChange={(e) => setNewItemInstruction(e.target.value)}
                className="text-xs p-2 rounded-lg border border-slate-200 bg-white flex-1"
              />
              <button
                type="submit"
                className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-lg cursor-pointer"
              >
                + Masukkan
              </button>
            </div>
          </form>

          {/* Patient Footer & Doctor Signature */}
          <div className="pt-4 border-t border-slate-200 flex justify-between items-end text-xs">
            <div className="space-y-1">
              <p className="font-bold text-slate-900">
                Pro : <span className="underline uppercase">{patientName}</span>
              </p>
              <p className="text-slate-600">
                Umur : {patientAge} Tahun
              </p>
              <p className="text-slate-600">
                No. Telp : {patientPhone || '-'}
              </p>
            </div>

            <div className="text-center w-48 space-y-8">
              <p className="text-[11px] text-slate-600">Dokter yang Meresepkan,</p>
              <div>
                <p className="font-bold text-slate-900 underline">{currentDoctor}</p>
                <p className="text-[10px] text-slate-500 font-mono">SIP: {sipNumber}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
