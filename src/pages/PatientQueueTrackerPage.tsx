import React, { useState, useEffect, useRef } from 'react';
import { api, API_BASE_URL, USE_MOCK } from '../api/client';
import { QueueItem, Unit } from '../api/types';
import {
  Search,
  Smartphone,
  Clock,
  CheckCircle2,
  AlertCircle,
  BellRing,
  Volume2,
  VolumeX,
  RefreshCw,
  Sparkles,
  ArrowLeft,
  Building2,
  Stethoscope,
  MapPin,
  Phone,
  User,
  ShieldCheck,
  ChevronRight
} from 'lucide-react';

interface PatientQueueTrackerPageProps {
  onBack?: () => void;
}

export const PatientQueueTrackerPage: React.FC<PatientQueueTrackerPageProps> = ({ onBack }) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedQueueItem, setSelectedQueueItem] = useState<QueueItem | null>(null);
  const [allQueue, setAllQueue] = useState<QueueItem[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [clinicName, setClinicName] = useState<string>('Praktek Mandiri Dokter Gigi MYDSC');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [hasNotifiedCall, setHasNotifiedCall] = useState<boolean>(false);
  const [searchResults, setSearchResults] = useState<QueueItem[]>([]);

  const previousStatusRef = useRef<string | null>(null);

  // Play ding-dong chime using Web Audio API
  const playAlertChime = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      const now = audioCtx.currentTime;

      // Note 1: E5 (659.25 Hz)
      const osc1 = audioCtx.createOscillator();
      const gain1 = audioCtx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(659.25, now);
      gain1.gain.setValueAtTime(0.3, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc1.connect(gain1);
      gain1.connect(audioCtx.destination);
      osc1.start(now);
      osc1.stop(now + 0.4);

      // Note 2: C5 (523.25 Hz)
      const osc2 = audioCtx.createOscillator();
      const gain2 = audioCtx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(523.25, now + 0.35);
      gain2.gain.setValueAtTime(0.4, now + 0.35);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
      osc2.connect(gain2);
      gain2.connect(audioCtx.destination);
      osc2.start(now + 0.35);
      osc2.stop(now + 1.2);

      // Vibrate if mobile supported
      if ('vibrate' in navigator) {
        navigator.vibrate([300, 150, 300, 150, 500]);
      }
    } catch {
      // Audio autoplay policy fallback
    }
  };

  // Fetch live sanitized state from public API
  const fetchData = async (isBackground = false): Promise<{ queueData: QueueItem[] } | null> => {
    if (!isBackground) setIsRefreshing(true);
    try {
      const [queueData, unitsData, displaySettings] = await Promise.all([
        api.getPublicQueue(),
        api.getPublicUnits(),
        api.getDisplaySettings(),
      ]);
      setAllQueue(queueData);
      setUnits(unitsData);
      if (displaySettings?.clinicName) {
        setClinicName(displaySettings.clinicName);
      }

      // If a patient is already selected, update their real-time state
      setSelectedQueueItem((prev) => {
        if (!prev) return null;
        const updated = queueData.find((q) => q.id === prev.id);
        if (updated) {
          if (
            updated.status === 'called' &&
            previousStatusRef.current !== 'called' &&
            soundEnabled
          ) {
            playAlertChime();
            setHasNotifiedCall(true);
          }
          previousStatusRef.current = updated.status;
          return updated;
        }
        return prev;
      });

      return { queueData };
    } catch {
      return null;
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const handleSearchWithQuery = async (queryText: string) => {
    const q = queryText.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }

    try {
      const matched = await api.lookupPublicQueue(q);
      setSearchResults(matched);
      if (matched.length > 0) {
        setSelectedQueueItem(matched[0]);
        previousStatusRef.current = matched[0].status;
      }
    } catch {
      setSearchResults([]);
    }
  };

  // Initial load & URL query param check
  useEffect(() => {
    const init = async () => {
      setIsLoading(true);
      await fetchData();

      // Check query parameters (e.g. /cek?q=B04 or /cek?hp=08123456789)
      const params = new URLSearchParams(window.location.search);
      const queryParam = params.get('q') || params.get('hp') || params.get('nama') || '';

      if (queryParam) {
        setSearchQuery(queryParam);
        await handleSearchWithQuery(queryParam);
      } else {
        // Fallback: check recent ticket from this browser session
        try {
          const sessionTicket = sessionStorage.getItem('mydsc_my_queue_no');
          if (sessionTicket) {
            setSearchQuery(sessionTicket);
            await handleSearchWithQuery(sessionTicket);
          }
        } catch {}
      }
    };
    init();

    let eventSource: EventSource | null = null;
    if (!USE_MOCK && typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource(`${API_BASE_URL}/display/stream`);
        eventSource.addEventListener('display', () => {
          void fetchData(true);
        });
      } catch {
        // fallback polling continues
      }
    }

    // Auto-refresh every 3 seconds
    const interval = setInterval(() => {
      void fetchData(true);
    }, 3000);

    return () => {
      clearInterval(interval);
      if (eventSource) {
        eventSource.close();
      }
    };
  }, []);

  const handleFormSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void handleSearchWithQuery(searchQuery);
  };

  const handleSelectPatient = (item: QueueItem) => {
    setSelectedQueueItem(item);
    previousStatusRef.current = item.status;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Calculate position ahead of current patient
  const calculatePositionAhead = (current: QueueItem): number => {
    const activeWaiting = allQueue.filter(
      (q) =>
        (q.status === 'arrived' || q.status === 'scheduled') &&
        q.session === current.session
    );
    const currentIndex = activeWaiting.findIndex((q) => q.id === current.id);
    return currentIndex > 0 ? currentIndex : 0;
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-teal-500 selection:text-white pb-16">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-2xs">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {onBack && (
              <button
                onClick={onBack}
                className="p-1.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer mr-1"
                title="Kembali"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold shadow-xs">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold text-slate-900 leading-tight">
                {clinicName}
              </h1>
              <p className="text-[11px] text-teal-700 font-semibold leading-tight">
                Portal Cek Status Antrean Pasien
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Audio Toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`p-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                soundEnabled
                  ? 'bg-teal-50 text-teal-800 border-teal-200'
                  : 'bg-slate-100 text-slate-400 border-slate-200'
              }`}
              title={soundEnabled ? 'Suara bel panggilan aktif' : 'Suara bel dibisukan'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-teal-600" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Refresh Indicator */}
            <button
              type="button"
              onClick={() => fetchData()}
              disabled={isRefreshing}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer disabled:opacity-50"
              title="Perbarui status sekarang"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-teal-600' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-xl mx-auto w-full px-4 pt-4 space-y-4 flex-1">
        {/* If patient is selected, display Live Tracking Card */}
        {selectedQueueItem ? (
          <div className="space-y-4">
            {/* Live Status Card */}
            <div
              className={`rounded-3xl border p-6 shadow-sm transition-all relative overflow-hidden ${
                selectedQueueItem.status === 'called'
                  ? 'bg-gradient-to-b from-emerald-500 to-teal-700 text-white border-emerald-400 ring-4 ring-emerald-400/30 animate-pulse'
                  : selectedQueueItem.status === 'in_treatment'
                  ? 'bg-teal-700 text-white border-teal-600'
                  : selectedQueueItem.status === 'done'
                  ? 'bg-white text-slate-900 border-slate-200'
                  : 'bg-white text-slate-900 border-slate-200'
              }`}
            >
              {/* Badge Header */}
              <div className="flex items-center justify-between mb-4">
                <span
                  className={`text-[11px] font-extrabold uppercase px-3 py-1 rounded-full tracking-wider ${
                    selectedQueueItem.status === 'called'
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : selectedQueueItem.status === 'in_treatment'
                      ? 'bg-white/20 text-white backdrop-blur-xs'
                      : selectedQueueItem.status === 'done'
                      ? 'bg-slate-100 text-slate-700'
                      : 'bg-teal-50 text-teal-800 border border-teal-200'
                  }`}
                >
                  {selectedQueueItem.status === 'called'
                    ? '📢 SEDANG DIPANGGIL!'
                    : selectedQueueItem.status === 'in_treatment'
                    ? '🩺 DALAM PERAWATAN'
                    : selectedQueueItem.status === 'done'
                    ? '✅ SELESAI'
                    : selectedQueueItem.status === 'arrived'
                    ? '⏳ MENUNGGU DI RUANG TUNGGU'
                    : '📅 TERJADWAL'}
                </span>

                <div className="flex items-center gap-1.5 text-xs opacity-90 font-medium">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Sesi {selectedQueueItem.session}</span>
                </div>
              </div>

              {/* Huge Ticket Number */}
              <div className="text-center py-2">
                <div className="text-xs uppercase tracking-widest font-bold opacity-80 mb-1">
                  Nomor Antrean Anda
                </div>
                <div className="text-6xl sm:text-7xl font-black tracking-tight font-mono">
                  {selectedQueueItem.queueNo}
                </div>
                <div className="text-lg font-bold mt-2 truncate">
                  {selectedQueueItem.patientName}
                </div>
                <div className="text-xs opacity-85 mt-0.5">
                  Layanan: <span className="font-semibold">{selectedQueueItem.service.name}</span>
                </div>
              </div>

              {/* Call to Action Message */}
              {selectedQueueItem.status === 'called' && (
                <div className="mt-5 p-4 rounded-2xl bg-white/20 backdrop-blur-xs border border-white/30 text-center space-y-1">
                  <div className="text-base font-extrabold flex items-center justify-center gap-2">
                    <BellRing className="w-5 h-5 animate-bounce" />
                    <span>GILIRAN ANDA TELAH TIBA!</span>
                  </div>
                  <p className="text-xs leading-relaxed text-white/95">
                    Silakan langsung menuju ke{' '}
                    <strong className="underline text-amber-200">
                      {selectedQueueItem.unitId ? `Dental Unit ${selectedQueueItem.unitId}` : 'Ruang Tindakan'}
                    </strong>
                    {selectedQueueItem.unitId && units.find((u) => u.id === selectedQueueItem.unitId)?.doctorName && (
                      <span> ({units.find((u) => u.id === selectedQueueItem.unitId)?.doctorName})</span>
                    )}.
                  </p>
                </div>
              )}

              {/* In Treatment Notice */}
              {selectedQueueItem.status === 'in_treatment' && (
                <div className="mt-5 p-3.5 rounded-2xl bg-white/10 backdrop-blur-xs text-center text-xs">
                  Pasien sedang berada di dalam ruang perawatan dokter gigi.
                </div>
              )}

              {/* Waiting Status Breakdown (tanpa estimasi waktu untuk pasien) */}
              {(selectedQueueItem.status === 'arrived' || selectedQueueItem.status === 'scheduled') && (
                <div className="mt-6 pt-5 border-t border-slate-100 space-y-2.5 text-center">
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <div className="text-[11px] text-slate-500 font-semibold mb-1">
                      Sisa Antrean di Depan Anda
                    </div>
                    <div className="text-3xl font-black text-teal-700">
                      {calculatePositionAhead(selectedQueueItem)}
                      <span className="text-xs font-normal text-slate-500 ml-1.5">pasien menunggu</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Halaman ini otomatis berbunyi &amp; berkedip saat dokter memanggil nomor antrean Anda.
                  </p>
                </div>
              )}

              {/* Done Status */}
              {selectedQueueItem.status === 'done' && (
                <div className="mt-5 p-4 rounded-2xl bg-teal-50 border border-teal-200 text-teal-900 text-center space-y-1">
                  <CheckCircle2 className="w-6 h-6 text-teal-600 mx-auto" />
                  <div className="text-sm font-bold">Pemeriksaan Dokter Telah Selesai</div>
                  <p className="text-xs text-teal-700">
                    Silakan menuju ke Meja Kasir untuk pengambilan lembar resep obat dan pembayaran.
                  </p>
                </div>
              )}
            </div>

            {/* Live Units Display (Poli yang sedang aktif) */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-teal-600" />
                  <span>Kondisi Dental Unit Saat Ini</span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  <span>Live Update</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {units.map((unit) => (
                  <div
                    key={unit.id}
                    className="p-3 rounded-2xl border border-slate-100 bg-slate-50/80 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-700">Unit {unit.id}</span>
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                          unit.status === 'busy'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {unit.status === 'busy' ? 'Sedang Merawat' : 'Tersedia'}
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {unit.doctorName || 'Dokter Gigi'}
                    </div>

                    <div className="text-[11px] text-teal-800 font-mono font-bold pt-0.5">
                      {unit.current ? `Melayani: ${unit.current.queueNo}` : 'Menunggu panggilan'}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Back to Search Button */}
            <button
              type="button"
              onClick={() => {
                setSelectedQueueItem(null);
                setSearchResults([]);
              }}
              className="w-full py-3 bg-white hover:bg-slate-100 text-slate-700 font-bold rounded-2xl border border-slate-200 text-xs flex items-center justify-center gap-2 cursor-pointer shadow-2xs transition-colors"
            >
              <Search className="w-4 h-4 text-slate-500" />
              <span>Cari Nomor Pasien / Tiket Lain</span>
            </button>
          </div>
        ) : (
          /* Search & Welcome View */
          <div className="space-y-4">
            {/* Search Input Card */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="text-center space-y-1">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center mx-auto shadow-xs">
                  <Smartphone className="w-6 h-6" />
                </div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Cek Status Antrean Anda
                </h2>
                <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                  Pantau posisi antrean langsung dari HP Anda. Masukkan nomor tiket, nama, atau nomor HP yang Anda daftarkan.
                </p>
              </div>

              <form onSubmit={handleFormSearch} className="space-y-3 pt-2">
                <div className="relative">
                  <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Ketik No. HP / Nama / No. Tiket (Misal: B04 atau 0812...)"
                    className="w-full pl-11 pr-4 py-3.5 rounded-2xl border border-slate-200 bg-white text-slate-900 text-sm focus:ring-2 focus:ring-teal-500 outline-none shadow-2xs"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-2xl text-xs flex items-center justify-center gap-2 cursor-pointer shadow-sm shadow-teal-600/20 transition-all"
                >
                  <Search className="w-4 h-4" />
                  <span>Cari Antrean Saya</span>
                </button>
              </form>

              {/* Quick hints */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-3 text-[11px] text-slate-500">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-600" /> Privasi Terjaga
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <BellRing className="w-3.5 h-3.5 text-teal-600" /> Notifikasi Suara Bel
                </span>
              </div>
            </div>

            {/* Search Results List (If multiple found) */}
            {searchResults.length > 0 && (
              <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
                <div className="text-xs font-bold text-slate-700">
                  Ditemukan {searchResults.length} antrean:
                </div>
                <div className="space-y-2">
                  {searchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectPatient(item)}
                      className="w-full p-3.5 rounded-2xl border border-slate-200 hover:border-teal-500 hover:bg-teal-50/50 transition-all text-left flex items-center justify-between cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-teal-600 text-white flex items-center justify-center font-mono font-black text-lg shadow-2xs">
                          {item.queueNo}
                        </div>
                        <div>
                          <div className="text-sm font-bold text-slate-900 group-hover:text-teal-900">
                            {item.patientName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {item.service.name} · Sesi {item.session}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-1 rounded-lg ${
                            item.status === 'called'
                              ? 'bg-emerald-100 text-emerald-800 animate-pulse'
                              : item.status === 'in_treatment'
                              ? 'bg-teal-100 text-teal-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {item.status === 'called'
                            ? 'Dipanggil'
                            : item.status === 'in_treatment'
                            ? 'Dirawat'
                            : item.status === 'done'
                            ? 'Selesai'
                            : 'Menunggu'}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Active Queue Snapshot (Semua antrean yang sedang menunggu hari ini) */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Daftar Antrean Saat Ini (Sesi Aktif)
                </div>
                <span className="text-[11px] text-teal-700 font-bold">
                  Total: {allQueue.filter((q) => q.status !== 'done' && q.status !== 'cancelled').length} Pasien
                </span>
              </div>

              {allQueue.filter((q) => q.status !== 'done' && q.status !== 'cancelled').length === 0 ? (
                <div className="text-center py-6 text-slate-400 text-xs">
                  Belum ada antrean aktif saat ini.
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {allQueue
                    .filter((q) => q.status !== 'done' && q.status !== 'cancelled')
                    .slice(0, 8)
                    .map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectPatient(item)}
                        className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                          item.status === 'called'
                            ? 'bg-emerald-500 text-white border-emerald-600 animate-pulse'
                            : item.status === 'in_treatment'
                            ? 'bg-teal-700 text-white border-teal-800'
                            : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-teal-50'
                        }`}
                      >
                        <div className="font-mono font-black text-sm">{item.queueNo}</div>
                        <div className="text-[10px] truncate opacity-80">
                          {item.patientName.split(' ')[0]}
                        </div>
                      </button>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Footer Info */}
      <footer className="max-w-xl mx-auto w-full px-4 pt-6 text-center text-xs text-slate-400 space-y-1">
        <p className="font-medium text-slate-500">
          Praktek Mandiri Dokter Gigi MYDSC · Sistem Antrean Mandiri
        </p>
        <p className="text-[11px]">
          Hubungi Resepsionis jika Anda membutuhkan bantuan saat menunggu.
        </p>
      </footer>
    </div>
  );
};
