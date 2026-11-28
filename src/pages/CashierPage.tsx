import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { BillingInvoice, BillingItem, ClinicProfile } from '../api/types';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { 
  CreditCard, 
  Search, 
  Plus, 
  CheckCircle2, 
  Clock, 
  Printer, 
  Download, 
  QrCode, 
  Banknote, 
  Receipt, 
  X, 
  Check, 
  FileSpreadsheet, 
  User, 
  Sparkles, 
  TrendingUp, 
  AlertCircle 
} from 'lucide-react';
import { downloadCsv } from '../utils/export';

// Currency formatter
export const formatIDR = (val: number): string => {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(val);
};

export const CashierPage: React.FC = () => {
  const { user } = useAuth();
  const { success, error, info } = useToast();

  const [invoices, setInvoices] = useState<BillingInvoice[]>([]);
  const [clinicProfile, setClinicProfile] = useState<ClinicProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'all' | 'unpaid' | 'paid'>('unpaid');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Pay Modal State
  const [payModal, setPayModal] = useState<{
    open: boolean;
    invoice: BillingInvoice | null;
    paidAmountStr: string;
    paymentMethod: BillingInvoice['paymentMethod'];
    notes: string;
    extraItems: BillingItem[];
    discountStr: string;
  }>({
    open: false,
    invoice: null,
    paidAmountStr: '',
    paymentMethod: 'cash',
    notes: '',
    extraItems: [],
    discountStr: '0',
  });

  // Print Invoice Modal State
  const [printInvoiceModal, setPrintInvoiceModal] = useState<BillingInvoice | null>(null);

  // New item draft inside pay modal
  const [newItemName, setNewItemName] = useState<string>('');
  const [newItemCategory, setNewItemCategory] = useState<BillingItem['category']>('medication');
  const [newItemPrice, setNewItemPrice] = useState<string>('35000');

  const loadInvoices = useCallback(async () => {
    try {
      setLoading(true);
      const list = await api.getInvoices({
        status: activeTab,
        query: searchTerm,
      });
      setInvoices(list);
    } catch (e: unknown) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [activeTab, searchTerm]);

  useEffect(() => {
    loadInvoices();
    api.getConfig().then((cfg) => {
      if (cfg.profile) setClinicProfile(cfg.profile);
    }).catch(() => {});
  }, [loadInvoices]);

  // Open Pay Modal
  const handleOpenPay = (inv: BillingInvoice) => {
    setPayModal({
      open: true,
      invoice: inv,
      paidAmountStr: inv.total.toString(),
      paymentMethod: inv.paymentMethod || 'cash',
      notes: inv.notes || '',
      extraItems: [...inv.items],
      discountStr: inv.discount.toString() || '0',
    });
  };

  // Add extra item (e.g. medication or extra treatment)
  const handleAddExtraItem = () => {
    if (!newItemName.trim()) return;
    const priceNum = parseInt(newItemPrice.replace(/\D/g, ''), 10) || 0;
    const newItem: BillingItem = {
      id: `item-${Date.now()}`,
      name: newItemName.trim(),
      category: newItemCategory,
      price: priceNum,
      qty: 1,
    };
    setPayModal((prev) => ({
      ...prev,
      extraItems: [...prev.extraItems, newItem],
    }));
    setNewItemName('');
    setNewItemPrice('35000');
  };

  const handleRemoveItem = (itemId: string) => {
    setPayModal((prev) => ({
      ...prev,
      extraItems: prev.extraItems.filter((i) => i.id !== itemId),
    }));
  };

  // Calculate totals in pay modal
  const modalSubtotal = payModal.extraItems.reduce((acc, it) => acc + it.price * it.qty, 0);
  const modalDiscount = parseInt(payModal.discountStr.replace(/\D/g, ''), 10) || 0;
  const modalTotal = Math.max(0, modalSubtotal - modalDiscount);
  const modalPaid = parseInt(payModal.paidAmountStr.replace(/\D/g, ''), 10) || 0;
  const modalChange = Math.max(0, modalPaid - modalTotal);

  // Submit Payment
  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModal.invoice) return;

    if (payModal.paymentMethod === 'cash' && modalPaid < modalTotal) {
      error(`Uang tunai diterima (${formatIDR(modalPaid)}) kurang dari total tagihan (${formatIDR(modalTotal)})!`);
      return;
    }

    try {
      const inv = payModal.invoice;
      inv.items = payModal.extraItems;
      inv.subtotal = modalSubtotal;
      inv.discount = modalDiscount;
      inv.total = modalTotal;

      const updated = await api.payInvoice(inv.id, {
        paidAmount: payModal.paymentMethod === 'cash' ? modalPaid : modalTotal,
        paymentMethod: payModal.paymentMethod,
        notes: payModal.notes,
      });

      success(`Pembayaran tagihan ${inv.queueNo} (${inv.patientName}) berhasil lunas!`);
      setPayModal({ ...payModal, open: false });
      setPrintInvoiceModal(updated);
      loadInvoices();
    } catch (err: unknown) {
      error(err instanceof Error ? err.message : 'Gagal memproses pembayaran');
    }
  };

  // Export Invoices to CSV
  const handleExportInvoicesCsv = () => {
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
      `"${inv.id}"`,
      `"${inv.date}"`,
      `"${inv.queueNo}"`,
      `"${inv.patientName}"`,
      `"Sesi ${inv.session}"`,
      `"${inv.serviceName}"`,
      inv.subtotal,
      inv.discount,
      inv.total,
      inv.paidAmount,
      inv.changeAmount,
      `"${inv.paymentMethod.toUpperCase()}"`,
      `"${inv.paymentStatus === 'paid' ? 'LUNAS' : 'BELUM DIBAYAR'}"`,
      `"${inv.cashierName}"`,
      `"${inv.notes || '-'}"`,
    ]);

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    downloadCsv(`MYDSC_Laporan_Kasir_${new Date().toISOString().slice(0, 10)}.csv`, csv);
    success('Laporan kasir & billing berhasil diekspor ke CSV.');
  };

  // Metrics
  const totalRevenue = invoices
    .filter((i) => i.paymentStatus === 'paid')
    .reduce((acc, i) => acc + i.total, 0);
  const totalUnpaid = invoices
    .filter((i) => i.paymentStatus === 'unpaid')
    .reduce((acc, i) => acc + i.total, 0);
  const unpaidCount = invoices.filter((i) => i.paymentStatus === 'unpaid').length;
  const paidCount = invoices.filter((i) => i.paymentStatus === 'paid').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Title & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <span>Kasir & Billing Pembayaran</span>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800">
              Modul Keuangan R6
            </span>
          </h1>
          <p className="text-xs text-slate-500">
            Pencatatan tagihan tindakan dental, kasir tunai & QRIS, cetak struk kwitansi resmi, dan rekapitulasi pendapatan
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportInvoicesCsv}
          className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-teal-600" />
          <span>Ekspor Laporan Kasir (CSV)</span>
        </button>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Pendapatan Lunas Hari Ini
          </span>
          <p className="text-2xl font-black text-teal-700 font-mono">
            {formatIDR(totalRevenue)}
          </p>
          <p className="text-[11px] text-slate-500">{paidCount} Transaksi Selesai</p>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Menunggu Pembayaran
          </span>
          <p className="text-2xl font-black text-amber-600 font-mono">
            {formatIDR(totalUnpaid)}
          </p>
          <p className="text-[11px] text-amber-800 font-medium">{unpaidCount} Pasien di Kasir</p>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Metode Pembayaran
          </span>
          <p className="text-lg font-bold text-slate-800 mt-1">Tunai & QRIS</p>
          <p className="text-[11px] text-teal-700 font-medium">BCA, Mandiri, BRI, BNI</p>
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Petugas Kasir Aktif
          </span>
          <p className="text-lg font-bold text-slate-800 mt-1">{user?.name || 'Staf Kasir'}</p>
          <p className="text-[11px] text-slate-500 font-mono">Shift Sesi B (Siang-Sore)</p>
        </div>
      </div>

      {/* Tabs & Search Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Status Tabs */}
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs">
            <button
              onClick={() => setActiveTab('unpaid')}
              className={`px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'unpaid'
                  ? 'bg-white text-amber-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              <span>Menunggu Bayar</span>
              {unpaidCount > 0 && (
                <span className="w-5 h-5 rounded-full bg-amber-500 text-white flex items-center justify-center text-[10px] font-black ml-1">
                  {unpaidCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('paid')}
              className={`px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'paid'
                  ? 'bg-white text-emerald-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>Riwayat Lunas ({paidCount})</span>
            </button>
            <button
              onClick={() => setActiveTab('all')}
              className={`px-3.5 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Tagihan
            </button>
          </div>

          {/* Search Box */}
          <div className="relative max-w-xs w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari no antrean, nama, ID tagihan..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full text-xs pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
            />
          </div>
        </div>

        {/* Invoice List Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">No. Antrean</th>
                <th className="py-3 px-4">Pasien & Tanggal</th>
                <th className="py-3 px-4">Tindakan / Item Tagihan</th>
                <th className="py-3 px-4">Total Biaya</th>
                <th className="py-3 px-4">Metode Bayar</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi Kasir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-4">
                    <span className="font-mono text-base font-black text-slate-900 block">
                      {inv.queueNo}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      #{inv.id}
                    </span>
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-900 text-xs">{inv.patientName}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {inv.date} · Sesi {inv.session}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 max-w-xs">
                    <span className="font-semibold text-slate-800 block">
                      {inv.serviceName}
                    </span>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {inv.items.map((it: BillingItem) => (
                        <span
                          key={it.id}
                          className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded border border-slate-200 font-medium"
                        >
                          {it.name} ({formatIDR(it.price)})
                        </span>
                      ))}
                    </div>
                  </td>

                  <td className="py-3.5 px-4 font-mono font-bold text-slate-900 text-sm">
                    {formatIDR(inv.total)}
                    {inv.discount > 0 && (
                      <span className="text-[10px] font-sans text-rose-600 block font-normal">
                        Hemat {formatIDR(inv.discount)}
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-4">
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                      {inv.paymentMethod}
                    </span>
                  </td>

                  <td className="py-3.5 px-4">
                    {inv.paymentStatus === 'paid' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Lunas</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        <Clock className="w-3 h-3 text-amber-600" />
                        <span>Menunggu Kasir</span>
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {inv.paymentStatus === 'unpaid' ? (
                        <button
                          type="button"
                          onClick={() => handleOpenPay(inv)}
                          className="px-3.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl text-xs flex items-center gap-1 shadow-2xs transition-colors cursor-pointer"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>Bayar Sekarang</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPrintInvoiceModal(inv)}
                          className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs flex items-center gap-1 border border-slate-200 transition-colors cursor-pointer"
                          title="Cetak Kwitansi Pembayaran"
                        >
                          <Printer className="w-3.5 h-3.5 text-teal-600" />
                          <span>Kwitansi</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}

              {invoices.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                    Tidak ada transaksi billing yang sesuai.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL PEMBAYARAN KASIR */}
      {payModal.open && payModal.invoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-xl w-full p-6 shadow-2xl space-y-5 my-6 text-slate-900 animate-in fade-in zoom-in-95">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Banknote className="w-5 h-5 text-teal-600" />
                  <span>Kasir Pembayaran: Antrean {payModal.invoice.queueNo}</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Pasien: <strong>{payModal.invoice.patientName}</strong> · Sesi {payModal.invoice.session}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModal({ ...payModal, open: false })}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPayment} className="space-y-4 text-xs">
              {/* Items List */}
              <div className="space-y-2">
                <label className="block font-bold text-slate-700">
                  Rincian Tindakan & Obat:
                </label>
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-48 overflow-y-auto bg-slate-50/50">
                  {payModal.extraItems.map((it) => (
                    <div key={it.id} className="p-2.5 flex items-center justify-between">
                      <div>
                        <span className="font-bold text-slate-800 block">{it.name}</span>
                        <span className="text-[10px] text-slate-500 uppercase font-mono">
                          {it.category === 'treatment' ? 'Tindakan' : it.category === 'medication' ? 'Obat / Resep' : 'Bahan / Admin'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-slate-900">
                          {formatIDR(it.price * it.qty)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(it.id)}
                          className="text-slate-400 hover:text-rose-600 p-1"
                          title="Hapus item"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add Quick Item */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Nama obat / tindakan tambahan..."
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                    className="flex-1 p-2 rounded-xl border border-slate-200 bg-white text-xs"
                  />
                  <select
                    value={newItemCategory}
                    onChange={(e) => setNewItemCategory(e.target.value as BillingItem['category'])}
                    className="p-2 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    <option value="medication">Obat / Resep</option>
                    <option value="treatment">Tindakan</option>
                    <option value="material">Bahan Tambahan</option>
                  </select>
                  <input
                    type="number"
                    placeholder="Harga (Rp)"
                    value={newItemPrice}
                    onChange={(e) => setNewItemPrice(e.target.value)}
                    className="w-24 p-2 rounded-xl border border-slate-200 bg-white font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddExtraItem}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-teal-600" />
                    <span>Tambah</span>
                  </button>
                </div>
              </div>

              {/* Subtotal, Diskon & Total */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal Item:</span>
                  <span className="font-mono font-bold">{formatIDR(modalSubtotal)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Diskon / Potongan (Rp):</span>
                  <input
                    type="number"
                    min={0}
                    value={payModal.discountStr}
                    onChange={(e) => setPayModal({ ...payModal, discountStr: e.target.value })}
                    className="w-28 p-1.5 rounded-lg border border-slate-200 bg-white font-mono text-right text-xs"
                  />
                </div>
                <div className="border-t border-slate-200 pt-2 flex justify-between text-sm font-black text-slate-900">
                  <span>Total Tagihan:</span>
                  <span className="text-teal-700 font-mono text-base">{formatIDR(modalTotal)}</span>
                </div>
              </div>

              {/* Metode Pembayaran */}
              <div className="space-y-1.5">
                <label className="block font-bold text-slate-700">
                  Metode Pembayaran:
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['cash', 'qris', 'debit', 'transfer'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayModal({ ...payModal, paymentMethod: m })}
                      className={`p-2.5 rounded-xl border text-xs font-bold text-center transition-all cursor-pointer uppercase ${
                        payModal.paymentMethod === m
                          ? 'border-teal-500 bg-teal-50 text-teal-900 ring-2 ring-teal-500/20'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {m === 'cash' ? 'Tunai' : m.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cash Input & Change calculation if cash */}
              {payModal.paymentMethod === 'cash' && (
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-amber-900">Uang Diterima (Rp):</label>
                    <input
                      type="number"
                      min={modalTotal}
                      step={5000}
                      value={payModal.paidAmountStr}
                      onChange={(e) => setPayModal({ ...payModal, paidAmountStr: e.target.value })}
                      className="w-36 p-2 rounded-xl border border-amber-300 bg-white font-mono font-bold text-right text-sm"
                      required
                    />
                  </div>
                  <div className="flex justify-between items-center text-xs pt-1 border-t border-amber-200">
                    <span className="text-amber-800 font-medium">Uang Kembalian:</span>
                    <span className="font-mono font-black text-amber-900 text-sm">
                      {formatIDR(modalChange)}
                    </span>
                  </div>
                </div>
              )}

              {/* Notes */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Catatan Transaksi (Opsional):
                </label>
                <input
                  type="text"
                  placeholder="Contoh: No. Ref QRIS 89201928, Pasien minta kuitansi rangkap"
                  value={payModal.notes}
                  onChange={(e) => setPayModal({ ...payModal, notes: e.target.value })}
                  className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs"
                />
              </div>

              {/* Action buttons */}
              <div className="flex gap-2 pt-3 border-t border-slate-100 justify-end">
                <button
                  type="button"
                  onClick={() => setPayModal({ ...payModal, open: false })}
                  className="px-4 py-2.5 border border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  <span>Selesaikan Pembayaran ({formatIDR(modalTotal)})</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL PRINT KWITANSI RESMI (INVOICE SLIP) */}
      {printInvoiceModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full p-6 shadow-2xl space-y-5 printable-document text-slate-900 my-6">
            {/* Action Bar (Non-print) */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 no-print">
              <span className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-teal-600" />
                <span>Kwitansi Pembayaran Pasien</span>
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Kwitansi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintInvoiceModal(null)}
                  className="px-3 py-2 border rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>

            {/* Printable Paper Body */}
            <div className="space-y-4 bg-white p-2 text-xs">
              {/* Kop Klinik Dinamis */}
              <div className="text-center space-y-1 border-b-2 border-slate-900 pb-2.5">
                {clinicProfile?.logoUrl && (
                  <img
                    src={clinicProfile.logoUrl}
                    alt="Logo Klinik"
                    className="h-10 mx-auto object-contain mb-1 drop-shadow-2xs"
                  />
                )}
                <h2 className="text-base font-black uppercase tracking-tight text-slate-900 leading-tight">
                  {clinicProfile?.name || 'Praktek Mandiri Dokter Gigi MYDSC'}
                </h2>
                <p className="text-[10px] text-slate-600 leading-tight">
                  {clinicProfile?.address || 'Jl. Boulevard Utama No. 88, Cibubur, Jakarta Timur'} · Telp / WA: {clinicProfile?.phone || clinicProfile?.whatsapp || '0812-3456-7890'}
                </p>
                <p className="text-[9px] font-mono text-slate-500">
                  Dokter: {clinicProfile?.doctorName || 'drg. Miftah Nuralamsyah'} · SIP: {clinicProfile?.sipNumber || '503/048/SIP-DG/DPMPTSP/2024'}
                </p>
              </div>

              {/* Invoice Meta */}
              <div className="flex justify-between items-start text-[11px] pt-1">
                <div>
                  <p className="font-bold text-slate-900">BUKTI PEMBAYARAN / KWITANSI</p>
                  <p className="font-mono text-slate-500">No: {printInvoiceModal.id.toUpperCase()}</p>
                  <p className="text-slate-600 mt-1">
                    Pasien: <strong>{printInvoiceModal.patientName}</strong>
                  </p>
                </div>
                <div className="text-right text-slate-600">
                  <p className="font-mono font-black text-teal-700 text-sm">
                    Antrean {printInvoiceModal.queueNo}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">{printInvoiceModal.date}</p>
                  <p className="text-[10px]">Sesi {printInvoiceModal.session}</p>
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden mt-2">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <tr>
                      <th className="p-2">Item Tindakan / Obat</th>
                      <th className="p-2 text-right">Harga</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {printInvoiceModal.items.map((it: BillingItem) => (
                      <tr key={it.id}>
                        <td className="p-2">
                          <span className="font-semibold text-slate-800">{it.name}</span>
                        </td>
                        <td className="p-2 text-right font-mono font-bold">
                          {formatIDR(it.price * it.qty)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Calculation Summary */}
              <div className="space-y-1.5 text-xs pt-1 border-t border-slate-100">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span className="font-mono">{formatIDR(printInvoiceModal.subtotal)}</span>
                </div>
                {printInvoiceModal.discount > 0 && (
                  <div className="flex justify-between text-rose-600 font-semibold">
                    <span>Diskon:</span>
                    <span className="font-mono">- {formatIDR(printInvoiceModal.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-black text-slate-900 text-sm border-t border-slate-200 pt-1.5">
                  <span>Total Tagihan:</span>
                  <span className="font-mono text-teal-800">{formatIDR(printInvoiceModal.total)}</span>
                </div>
                <div className="flex justify-between text-slate-700 pt-1">
                  <span>Dibayar ({printInvoiceModal.paymentMethod.toUpperCase()}):</span>
                  <span className="font-mono font-bold">{formatIDR(printInvoiceModal.paidAmount)}</span>
                </div>
                {printInvoiceModal.changeAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Kembalian:</span>
                    <span className="font-mono font-bold">{formatIDR(printInvoiceModal.changeAmount)}</span>
                  </div>
                )}
              </div>

              {/* Cashier Sign & Footer */}
              <div className="pt-4 flex justify-between items-end border-t border-dashed border-slate-300">
                <div className="text-[10px] text-slate-500 space-y-0.5 max-w-[240px]">
                  <p>Status: <strong className="text-emerald-700">LUNAS / PAID</strong></p>
                  <p className="italic text-slate-600">
                    {clinicProfile?.footerNotes || 'Terima kasih atas kunjungan Anda. Menjaga senyum sehat Anda adalah prioritas kami.'}
                  </p>
                </div>
                <div className="text-center w-36">
                  <p className="text-[10px] text-slate-500">Kasir Klinik,</p>
                  <div className="h-8" />
                  <p className="text-xs font-bold text-slate-800 underline">
                    {printInvoiceModal.cashierName}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
