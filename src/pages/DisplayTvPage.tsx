import React, { useEffect, useState, useRef } from 'react';
import { api, API_BASE_URL, USE_MOCK } from '../api/client';
import { DisplayPayload, DisplaySettings, DisplayUnit } from '../api/types';
import { soundService } from '../utils/sound';
import { 
  Volume2, 
  VolumeX, 
  Wifi, 
  WifiOff, 
  Stethoscope, 
  ArrowLeft, 
  Sun, 
  Moon,
  Tv,
  Film,
  Sparkles,
  Info
} from 'lucide-react';

interface DisplayTvPageProps {
  onBack?: () => void;
  isPreview?: boolean;
}

export const DisplayTvPage: React.FC<DisplayTvPageProps> = ({ onBack, isPreview = false }) => {
  const [data, setData] = useState<DisplayPayload | null>(null);
  const [isError, setIsError] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(soundService.isEnabled());
  const [currentTime, setCurrentTime] = useState<string>('');
  const [currentDate, setCurrentDate] = useState<string>('');
  const [activeCallUnit, setActiveCallUnit] = useState<number | null>(null);
  const lastCallRef = useRef<string | null>(null);

  // Clock in WIB
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString('id-ID', {
          timeZone: 'Asia/Jakarta',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }) + ' WIB'
      );
      setCurrentDate(
        now.toLocaleDateString('id-ID', {
          timeZone: 'Asia/Jakarta',
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  // Real-time SSE stream + fast 2s polling fallback for guaranteed live updates
  useEffect(() => {
    let isMounted = true;
    let eventSource: EventSource | null = null;

    const applyPayload = (payload: DisplayPayload) => {
      if (!isMounted || !payload) return;
      setIsError(false);
      setData(payload);

      if (payload.lastCall) {
        const callKey = `${payload.lastCall.queueNo}-${payload.lastCall.unitId}-${payload.lastCall.at}-${payload.lastCall.recalled}`;
        if (callKey !== lastCallRef.current) {
          lastCallRef.current = callKey;
          setActiveCallUnit(payload.lastCall.unitId);

          if (soundService.isEnabled() && payload.settings?.voice?.enabled) {
            soundService.announceQueue(
              payload.lastCall.queueNo,
              payload.lastCall.unitId,
              payload.lastCall.recalled,
              {
                voiceName: payload.settings.voice.voiceName,
                rate: payload.settings.voice.rate,
                pitch: payload.settings.voice.pitch,
                volume: payload.settings.voice.volume,
                repeat: payload.settings.voice.repeat,
                template: payload.settings.voice.template,
              }
            );
          }

          setTimeout(() => {
            if (isMounted) setActiveCallUnit(null);
          }, 8000);
        }
      }
    };

    const fetchDisplay = async () => {
      try {
        const payload = await api.getDisplayPayload();
        applyPayload(payload);
      } catch {
        if (isMounted) setIsError(true);
      }
    };

    fetchDisplay();

    if (!USE_MOCK && typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource(`${API_BASE_URL}/display/stream`);
        eventSource.addEventListener('display', (evt) => {
          try {
            const parsed = JSON.parse((evt as MessageEvent).data) as DisplayPayload;
            applyPayload(parsed);
          } catch {
            // fallback poll handles malformed frames
          }
        });
        eventSource.onerror = () => {
          // Keep polling fallback running seamlessly
        };
      } catch {
        // SSE unsupported fallback
      }
    }

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void fetchDisplay();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    const interval = setInterval(fetchDisplay, 2000);
    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      if (eventSource) {
        eventSource.close();
      }
    };
  }, []);

  const handleEnableSound = () => {
    const ok = soundService.enableSound();
    setSoundEnabled(ok);
  };

  const settings: DisplaySettings = data?.settings || {
    mode: 'standard',
    clinicName: 'Praktek Mandiri Dokter Gigi MYDSC',
    elements: {
      showLogo: true,
      showClinicName: true,
      showClock: true,
      showDoctorName: true,
      showNextList: true,
    },
    logoUrl: null,
    theme: {
      preset: 'teal',
      accent: '#0d9488',
      mode: 'dark',
    },
    showNextCount: 3,
    ticker: {
      enabled: true,
      items: [
        'Selamat datang di Praktek Mandiri Dokter Gigi MYDSC.',
        'Harap menunggu nomor antrean dipanggil menuju dental unit.',
      ],
      speed: 'normal',
    },
    voice: {
      enabled: true,
      voiceName: null,
      rate: 0.9,
      pitch: 1.0,
      volume: 1.0,
      repeat: 1,
      template: 'Nomor antrian {queueNo}, silakan menuju {unit}.',
    },
    video: {
      enabled: false,
      layout: 'side',
      items: [],
      pauseDuringCall: true,
    },
    privacy: {
      showInitials: false,
    },
    updatedAt: '',
  };

  const isCustom = settings.mode === 'custom';
  const isDark = isCustom ? settings.theme.mode === 'dark' : true;
  const themePreset = isCustom ? settings.theme.preset : 'teal';

  // Get color styles based on preset
  const getThemeClasses = () => {
    if (!isDark) {
      switch (themePreset) {
        case 'navy':
          return {
            bg: 'bg-slate-50 text-slate-900',
            header: 'border-slate-200 bg-white shadow-2xs',
            card1: 'bg-white border-2 border-sky-300 shadow-md',
            card2: 'bg-white border-2 border-indigo-300 shadow-md',
            accentText: 'text-sky-700',
            accent2Text: 'text-indigo-700',
            badge1: 'bg-sky-50 text-sky-800 border-sky-200',
            badge2: 'bg-indigo-50 text-indigo-800 border-indigo-200',
            footer: 'bg-white border-slate-200',
          };
        case 'forest':
          return {
            bg: 'bg-emerald-50/40 text-slate-900',
            header: 'border-emerald-200 bg-white shadow-2xs',
            card1: 'bg-white border-2 border-emerald-400 shadow-md',
            card2: 'bg-white border-2 border-teal-400 shadow-md',
            accentText: 'text-emerald-700',
            accent2Text: 'text-teal-700',
            badge1: 'bg-emerald-50 text-emerald-800 border-emerald-200',
            badge2: 'bg-teal-50 text-teal-800 border-teal-200',
            footer: 'bg-white border-emerald-200',
          };
        case 'warm':
          return {
            bg: 'bg-amber-50/40 text-slate-900',
            header: 'border-amber-200 bg-white shadow-2xs',
            card1: 'bg-white border-2 border-amber-400 shadow-md',
            card2: 'bg-white border-2 border-orange-400 shadow-md',
            accentText: 'text-amber-700',
            accent2Text: 'text-orange-700',
            badge1: 'bg-amber-50 text-amber-800 border-amber-200',
            badge2: 'bg-orange-50 text-orange-800 border-orange-200',
            footer: 'bg-white border-amber-200',
          };
        case 'mono':
          return {
            bg: 'bg-white text-black',
            header: 'border-black/20 bg-white shadow-2xs',
            card1: 'bg-white border-2 border-black/30 shadow-md',
            card2: 'bg-white border-2 border-black/30 shadow-md',
            accentText: 'text-black',
            accent2Text: 'text-black',
            badge1: 'bg-zinc-100 text-black border-zinc-300',
            badge2: 'bg-zinc-100 text-black border-zinc-300',
            footer: 'bg-white border-zinc-200',
          };
        case 'teal':
        default:
          return {
            bg: 'bg-slate-50 text-slate-900',
            header: 'border-slate-200 bg-white shadow-2xs',
            card1: 'bg-white border-2 border-teal-400 shadow-md',
            card2: 'bg-white border-2 border-sky-400 shadow-md',
            accentText: 'text-teal-700',
            accent2Text: 'text-sky-700',
            badge1: 'bg-teal-50 text-teal-800 border-teal-200',
            badge2: 'bg-sky-50 text-sky-800 border-sky-200',
            footer: 'bg-white border-slate-200',
          };
      }
    } else {
      // Dark theme
      switch (themePreset) {
        case 'navy':
          return {
            bg: 'bg-[#0a1120] text-slate-100',
            header: 'border-slate-800 bg-[#0f172a]/95',
            card1: 'bg-[#0f172a] border border-sky-500/30',
            card2: 'bg-[#0f172a] border border-indigo-500/30',
            accentText: 'text-sky-400',
            accent2Text: 'text-indigo-400',
            badge1: 'bg-sky-950/80 text-sky-300 border-sky-800',
            badge2: 'bg-indigo-950/80 text-indigo-300 border-indigo-800',
            footer: 'bg-[#0f172a] border-slate-800',
          };
        case 'forest':
          return {
            bg: 'bg-[#06140d] text-slate-100',
            header: 'border-emerald-950 bg-[#0b2014]/95',
            card1: 'bg-[#0b2014] border border-emerald-500/30',
            card2: 'bg-[#0b2014] border border-teal-500/30',
            accentText: 'text-emerald-400',
            accent2Text: 'text-teal-400',
            badge1: 'bg-emerald-950/80 text-emerald-300 border-emerald-800',
            badge2: 'bg-teal-950/80 text-teal-300 border-teal-800',
            footer: 'bg-[#0b2014] border-emerald-950',
          };
        case 'warm':
          return {
            bg: 'bg-[#181109] text-slate-100',
            header: 'border-amber-950 bg-[#241a0e]/95',
            card1: 'bg-[#241a0e] border border-amber-500/30',
            card2: 'bg-[#241a0e] border border-orange-500/30',
            accentText: 'text-amber-400',
            accent2Text: 'text-orange-400',
            badge1: 'bg-amber-950/80 text-amber-300 border-amber-800',
            badge2: 'bg-orange-950/80 text-orange-300 border-orange-800',
            footer: 'bg-[#241a0e] border-amber-950',
          };
        case 'mono':
          return {
            bg: 'bg-black text-white',
            header: 'border-neutral-800 bg-neutral-950/95',
            card1: 'bg-neutral-950 border border-neutral-700',
            card2: 'bg-neutral-950 border border-neutral-700',
            accentText: 'text-white',
            accent2Text: 'text-white',
            badge1: 'bg-neutral-800 text-white border-neutral-700',
            badge2: 'bg-neutral-800 text-white border-neutral-700',
            footer: 'bg-neutral-950 border-neutral-800',
          };
        case 'teal':
        default:
          return {
            bg: 'bg-[#0b1519] text-slate-100',
            header: 'border-slate-800 bg-[#0f2128]/95',
            card1: 'bg-[#0f2128] border border-teal-500/30',
            card2: 'bg-[#0f2128] border border-sky-500/30',
            accentText: 'text-teal-400',
            accent2Text: 'text-sky-400',
            badge1: 'bg-teal-950/80 text-teal-300 border-teal-800',
            badge2: 'bg-sky-950/80 text-sky-300 border-sky-800',
            footer: 'bg-[#0f2128] border-slate-800',
          };
      }
    }
  };

  const themeClasses = getThemeClasses();
  const unit1 = data?.units.find((u) => u.id === 1);
  const unit2 = data?.units.find((u) => u.id === 2);

  // Extract YouTube ID if valid
  const getYouTubeId = (url: string) => {
    try {
      const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
      return match ? match[1] : null;
    } catch {
      return null;
    }
  };

  const activeVideo = settings.video.enabled && settings.video.items.length > 0 ? settings.video.items[0] : null;
  const youtubeId = activeVideo ? getYouTubeId(activeVideo.youtubeUrl) : null;
  const hasSideVideo = isCustom && settings.video.enabled && youtubeId && settings.video.layout === 'side';
  const hasBottomVideo = isCustom && settings.video.enabled && youtubeId && settings.video.layout === 'bottom';

  // Ticker animation speed
  const getTickerDuration = () => {
    if (settings.ticker.speed === 'slow') return 'animate-[marquee_35s_linear_infinite]';
    if (settings.ticker.speed === 'fast') return 'animate-[marquee_14s_linear_infinite]';
    return 'animate-[marquee_22s_linear_infinite]';
  };

  return (
    <div
      className={`min-h-screen flex flex-col justify-between selection:bg-teal-500 selection:text-white select-none overflow-hidden font-sans transition-colors duration-300 ${themeClasses.bg}`}
    >
      {/* Top Preview Banner (if rendered in preview mode) */}
      {isPreview && (
        <div className="bg-teal-700 text-white px-4 py-2 text-xs font-bold flex items-center justify-between shadow-md shrink-0">
          <div className="flex items-center gap-2">
            <Tv className="w-4 h-4 text-teal-200" />
            <span>Mode Preview Layar TV (Simulasi Tampilan Nyata)</span>
          </div>
          {onBack && (
            <button
              onClick={onBack}
              className="px-3 py-1 bg-white/20 hover:bg-white/30 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Kembali ke Pengaturan
            </button>
          )}
        </div>
      )}

      {/* Header Bar */}
      <header className={`px-6 py-4 lg:px-8 border-b transition-colors ${themeClasses.header}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            {onBack && !isPreview && (
              <button
                onClick={onBack}
                className={`p-2.5 rounded-xl transition-colors cursor-pointer ${
                  isDark ? 'bg-white/10 hover:bg-white/20 text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                }`}
                title="Kembali ke Meja Kerja"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}

            {/* Logo */}
            {(!isCustom || settings.elements.showLogo) && (
              settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt="Logo Klinik"
                  className="w-12 h-12 object-contain rounded-xl border border-slate-200 bg-white p-1"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-teal-600 flex items-center justify-center text-white shadow-md shadow-teal-600/20">
                  <Stethoscope className="w-6 h-6" />
                </div>
              )
            )}

            {/* Clinic Title */}
            {(!isCustom || settings.elements.showClinicName) && (
              <div>
                <h1 className="text-xl lg:text-2xl font-extrabold tracking-tight">
                  {settings.clinicName || 'Praktek Mandiri Dokter Gigi MYDSC'}
                </h1>
                <p className="text-xs font-bold text-teal-600 dark:text-teal-400">
                  Layar Panggilan Antrean Ruang Tunggu
                </p>
              </div>
            )}
          </div>

          {/* Right: Clock & Status */}
          <div className="flex items-center gap-5">
            {(!isCustom || settings.elements.showClock) && (
              <div className="text-right">
                <div className="text-2xl lg:text-3xl font-extrabold font-mono tracking-tight tabular-nums">
                  {currentTime || '--:--:-- WIB'}
                </div>
                <div className="text-xs text-slate-400 font-medium">
                  {currentDate}
                </div>
              </div>
            )}

            {/* Connection Status */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-white border-slate-200 shadow-2xs'
              }`}
            >
              {isError ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-rose-500 animate-pulse" />
                  <span className="text-rose-600">Menghubungkan...</span>
                </>
              ) : (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-emerald-500 font-medium">Online</span>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Floating Sound Warning (Browser Autoplay Requirement) */}
      {!soundEnabled && (
        <div className="mx-6 mt-3 bg-teal-50 border-2 border-teal-500 rounded-2xl p-3.5 flex items-center justify-between text-teal-900 shadow-sm animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
              <VolumeX className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold">
                Suara panggilan antrean otomatis belum aktif
              </p>
              <p className="text-[11px] text-teal-700">
                Tekan tombol di samping agar browser mengizinkan pemanggilan suara nomor antrean.
              </p>
            </div>
          </div>
          <button
            onClick={handleEnableSound}
            className="px-4 py-2 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white font-bold rounded-xl text-xs transition-all shadow-md shrink-0 cursor-pointer"
          >
            Aktifkan Suara Sekarang
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 px-6 lg:px-8 py-5 flex flex-col justify-center">
        <div className={`grid gap-6 items-stretch ${hasSideVideo ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'}`}>
          {/* Dental Units Grid (Span 8 if side video, else 12) */}
          <div className={`${hasSideVideo ? 'lg:col-span-8' : 'w-full'} grid grid-cols-1 md:grid-cols-2 gap-6`}>
            {/* ================================================= */}
            {/* DENTAL UNIT 1 CARD                                */}
            {/* ================================================= */}
            <div
              className={`relative rounded-3xl transition-all duration-300 flex flex-col justify-between p-6 lg:p-8 min-h-[380px] ${
                themeClasses.card1
              } ${
                activeCallUnit === 1
                  ? 'ring-6 ring-teal-500/30 scale-[1.01] animate-pulse'
                  : ''
              }`}
            >
              {/* Unit 1 Header */}
              <div className="flex items-start justify-between">
                <div>
                  <span className={`inline-flex items-center gap-1.5 text-xs font-black tracking-wider uppercase px-3 py-1 rounded-lg border ${themeClasses.badge1}`}>
                    <span className="w-2 h-2 rounded-full bg-teal-600" />
                    RUANG 1
                  </span>
                  <h2 className="text-2xl lg:text-3xl font-black tracking-tight mt-2">
                    {unit1?.name || 'DENTAL UNIT 1'}
                  </h2>

                  {/* Doctor Name (Controlled by Settings) */}
                  {(!isCustom || settings.elements.showDoctorName) && (
                    <p className="text-xs lg:text-sm font-semibold opacity-80 mt-0.5">
                      {unit1?.doctorName || 'drg. Miftah Nuralamsyah'}
                    </p>
                  )}
                </div>

                {data?.lastCall?.unitId === 1 && (
                  <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-400 text-amber-950 animate-pulse shadow-sm">
                    {data.lastCall.recalled ? 'DIPANGGIL ULANG' : 'DIPANGGIL'}
                  </span>
                )}
              </div>

              {/* Main Queue Display - NO PATIENT NAME EVER */}
              <div className="my-auto py-6 text-center">
                {unit1?.currentQueueNo ? (
                  <div className="space-y-2">
                    <span className="text-xs font-bold tracking-widest uppercase opacity-60">
                      NOMOR ANTREAN AKTIF
                    </span>
                    <div className={`text-7xl lg:text-9xl font-black font-mono tracking-tight tabular-nums drop-shadow-sm ${themeClasses.accentText}`}>
                      {unit1.currentQueueNo}
                    </div>

                    {/* Initials (Only if privacy.showInitials is true) */}
                    {settings.privacy.showInitials && unit1.initials && (
                      <div className="text-sm font-bold opacity-75 font-mono">
                        Inisial: {unit1.initials}
                      </div>
                    )}

                    <div className="inline-block mt-3 px-4 py-1.5 rounded-full text-xs font-bold border bg-teal-500/10 border-teal-500/30 text-teal-600 dark:text-teal-300">
                      {unit1.status === 'busy' ? 'Sedang Dilayani di Ruang 1' : 'Silakan Menuju Ruang 1'}
                    </div>
                  </div>
                ) : (
                  <div className="py-8">
                    <div className="text-4xl lg:text-5xl font-black opacity-30">
                      MENUNGGU
                    </div>
                    <p className="opacity-50 mt-2 text-xs font-medium">
                      Dental Unit 1 siap melayani
                    </p>
                  </div>
                )}
              </div>

              {/* Unit 1 Footer */}
              <div className="border-t border-current/10 pt-3 flex items-center justify-between text-xs opacity-70">
                <span>Status Unit: <strong>{unit1?.status === 'busy' ? 'Pelayanan' : unit1?.status === 'break' ? 'Istirahat' : 'Tersedia'}</strong></span>
                <span>Dental Unit 1</span>
              </div>
            </div>

            {/* ================================================= */}
            {/* DENTAL UNIT 2 CARD                                */}
            {/* ================================================= */}
            <div
              className={`relative rounded-3xl transition-all duration-300 flex flex-col justify-between p-6 lg:p-8 min-h-[380px] ${
                themeClasses.card2
              } ${
                activeCallUnit === 2
                  ? 'ring-6 ring-sky-500/30 scale-[1.01] animate-pulse'
                  : ''
              }`}
            >
              {/* Unit 2 Header */}
              <div className="flex items-start justify-between">
                <div>
                  <span className={`inline-flex items-center gap-1.5 text-xs font-black tracking-wider uppercase px-3 py-1 rounded-lg border ${themeClasses.badge2}`}>
                    <span className="w-2 h-2 rounded-full bg-sky-600" />
                    RUANG 2
                  </span>
                  <h2 className="text-2xl lg:text-3xl font-black tracking-tight mt-2">
                    {unit2?.name || 'DENTAL UNIT 2'}
                  </h2>

                  {/* Doctor Name (Controlled by Settings) */}
                  {(!isCustom || settings.elements.showDoctorName) && (
                    <p className="text-xs lg:text-sm font-semibold opacity-80 mt-0.5">
                      {unit2?.doctorName || 'drg. Yeyeh Nurwanti'}
                    </p>
                  )}
                </div>

                {data?.lastCall?.unitId === 2 && (
                  <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-amber-400 text-amber-950 animate-pulse shadow-sm">
                    {data.lastCall.recalled ? 'DIPANGGIL ULANG' : 'DIPANGGIL'}
                  </span>
                )}
              </div>

              {/* Main Queue Display - NO PATIENT NAME EVER */}
              <div className="my-auto py-6 text-center">
                {unit2?.currentQueueNo ? (
                  <div className="space-y-2">
                    <span className="text-xs font-bold tracking-widest uppercase opacity-60">
                      NOMOR ANTREAN AKTIF
                    </span>
                    <div className={`text-7xl lg:text-9xl font-black font-mono tracking-tight tabular-nums drop-shadow-sm ${themeClasses.accent2Text}`}>
                      {unit2.currentQueueNo}
                    </div>

                    {/* Initials (Only if privacy.showInitials is true) */}
                    {settings.privacy.showInitials && unit2.initials && (
                      <div className="text-sm font-bold opacity-75 font-mono">
                        Inisial: {unit2.initials}
                      </div>
                    )}

                    <div className="inline-block mt-3 px-4 py-1.5 rounded-full text-xs font-bold border bg-sky-500/10 border-sky-500/30 text-sky-600 dark:text-sky-300">
                      {unit2.status === 'busy' ? 'Sedang Dilayani di Ruang 2' : 'Silakan Menuju Ruang 2'}
                    </div>
                  </div>
                ) : (
                  <div className="py-8">
                    <div className="text-4xl lg:text-5xl font-black opacity-30">
                      MENUNGGU
                    </div>
                    <p className="opacity-50 mt-2 text-xs font-medium">
                      Dental Unit 2 siap melayani
                    </p>
                  </div>
                )}
              </div>

              {/* Unit 2 Footer */}
              <div className="border-t border-current/10 pt-3 flex items-center justify-between text-xs opacity-70">
                <span>Status Unit: <strong>{unit2?.status === 'busy' ? 'Pelayanan' : unit2?.status === 'break' ? 'Istirahat' : 'Tersedia'}</strong></span>
                <span>Dental Unit 2</span>
              </div>
            </div>
          </div>

          {/* Educational Video: SIDE LAYOUT */}
          {hasSideVideo && activeVideo && (
            <div className="lg:col-span-4 rounded-3xl overflow-hidden border border-slate-700/50 bg-black/60 shadow-xl flex flex-col">
              <div className="p-3 bg-black/80 text-white flex items-center justify-between text-xs">
                <span className="font-bold flex items-center gap-1.5 text-teal-400">
                  <Film className="w-4 h-4" />
                  Edukasi Kesehatan Gigi
                </span>
                <span className="text-[10px] text-slate-400 truncate max-w-[150px]">
                  {activeVideo.title}
                </span>
              </div>
              <div className="relative flex-1 min-h-[260px] bg-black">
                <iframe
                  src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&mute=1&loop=1&playlist=${youtubeId}&controls=0`}
                  title={activeVideo.title}
                  className="w-full h-full border-0 absolute inset-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                />
                {settings.video.pauseDuringCall && activeCallUnit !== null && (
                  <div className="absolute inset-0 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center text-center p-4 z-10">
                    <div className="space-y-1">
                      <Volume2 className="w-8 h-8 text-amber-400 mx-auto animate-bounce" />
                      <p className="text-sm font-bold text-white">Panggilan Antrean Berlangsung</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Educational Video: BOTTOM LAYOUT */}
        {hasBottomVideo && activeVideo && (
          <div className="mt-4 rounded-2xl overflow-hidden border border-slate-700/50 bg-black/60 max-h-[160px] flex items-center shadow-lg">
            <div className="w-1/3 h-full min-h-[140px] relative bg-black shrink-0">
              <iframe
                src={`https://www.youtube.com/embed/${youtubeId}?autoplay=1&mute=1&loop=1&playlist=${youtubeId}&controls=0`}
                title={activeVideo.title}
                className="w-full h-full border-0 absolute inset-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              />
            </div>
            <div className="p-4 flex-1 text-xs">
              <span className="text-teal-400 font-bold uppercase tracking-wider text-[10px]">
                Video Edukasi Gigi MYDSC
              </span>
              <h4 className="font-bold text-sm mt-0.5">{activeVideo.title}</h4>
              <p className="opacity-70 mt-1 text-[11px]">
                Jaga kebersihan gigi dengan menyikat gigi minimal 2 kali sehari setelah makan dan sebelum tidur.
              </p>
            </div>
          </div>
        )}
      </main>

      {/* Footer Area: Next Queue Numbers & Running Text */}
      <footer className={`border-t transition-colors ${themeClasses.footer}`}>
        {/* Next Queue Numbers Bar (Controlled by Settings) */}
        {(!isCustom || settings.elements.showNextList) && (
          <div className="px-6 lg:px-8 py-3.5 border-b border-current/10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
              <span className="text-xs font-black tracking-wider uppercase opacity-80">
                ANTREAN BERIKUTNYA:
              </span>
            </div>

            <div className="flex items-center gap-3 overflow-x-auto py-1">
              {data?.next && data.next.length > 0 ? (
                data.next.slice(0, settings.showNextCount || 3).map((item, idx) => (
                  <div
                    key={item.queueNo || idx}
                    className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border border-current/15 bg-current/5 shadow-2xs shrink-0"
                  >
                    <span className="text-xs opacity-50 font-mono">#{idx + 1}</span>
                    <span className="text-xl font-black font-mono tracking-tight tabular-nums">
                      {item.queueNo}
                    </span>
                  </div>
                ))
              ) : (
                <span className="text-xs opacity-50 italic">
                  Tidak ada antrean berikutnya di ruang tunggu
                </span>
              )}
            </div>

            <div className="text-[11px] opacity-60 shrink-0">
              Harap bersiap saat nomor Anda mendekati giliran
            </div>
          </div>
        )}

        {/* Running Text / Ticker Bar */}
        {settings.ticker.enabled && settings.ticker.items.length > 0 && (
          <div className="bg-teal-700 text-white overflow-hidden py-2 px-4 flex items-center shadow-inner">
            <span className="text-[10px] font-black uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded mr-3 shrink-0">
              INFO KLINIK
            </span>
            <div className="whitespace-nowrap overflow-hidden flex-1">
              <div className={`inline-block font-medium text-xs tracking-wide ${getTickerDuration()}`}>
                {settings.ticker.items.join('  ✦  ')}
              </div>
            </div>
          </div>
        )}
      </footer>
    </div>
  );
};
