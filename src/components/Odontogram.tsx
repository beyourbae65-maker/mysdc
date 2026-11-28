import React, { useState } from 'react';
import { 
  Sparkles, 
  RotateCcw, 
  Info, 
  Check, 
  X, 
  Layers, 
  HelpCircle,
  AlertCircle
} from 'lucide-react';

export type ToothSurface = 'O' | 'M' | 'D' | 'B' | 'L';

export interface ToothConditionData {
  status: 'sound' | 'caries' | 'filling' | 'missing' | 'crown' | 'bridge' | 'impaction' | 'root_canal';
  surfaces?: ToothSurface[];
  notes?: string;
}

export interface OdontogramProps {
  selectedTeeth?: string[];
  onSelectTeeth?: (teeth: string[]) => void;
  conditions?: Record<string, ToothConditionData>;
  onChangeConditions?: (conditions: Record<string, ToothConditionData>) => void;
  readOnly?: boolean;
  initialType?: 'permanent' | 'deciduous';
  showSummary?: boolean;
  compact?: boolean;
}

// Tooth anatomical names in Indonesian
export const TOOTH_NAMES: Record<string, string> = {
  // Permanent Upper Right (18 - 11)
  '18': 'Geraham Ketiga (Bungsu) Atas Kanan',
  '17': 'Geraham Kedua Atas Kanan',
  '16': 'Geraham Pertama Atas Kanan',
  '15': 'Premolar Kedua Atas Kanan',
  '14': 'Premolar Pertama Atas Kanan',
  '13': 'Taring Atas Kanan',
  '12': 'Seri Kedua (Lateral) Atas Kanan',
  '11': 'Seri Pertama (Sentral) Atas Kanan',
  // Permanent Upper Left (21 - 28)
  '21': 'Seri Pertama (Sentral) Atas Kiri',
  '22': 'Seri Kedua (Lateral) Atas Kiri',
  '23': 'Taring Atas Kiri',
  '24': 'Premolar Pertama Atas Kiri',
  '25': 'Premolar Kedua Atas Kiri',
  '26': 'Geraham Pertama Atas Kiri',
  '27': 'Geraham Kedua Atas Kiri',
  '28': 'Geraham Ketiga (Bungsu) Atas Kiri',
  // Permanent Lower Left (31 - 38)
  '31': 'Seri Pertama (Sentral) Bawah Kiri',
  '32': 'Seri Kedua (Lateral) Bawah Kiri',
  '33': 'Taring Bawah Kiri',
  '34': 'Premolar Pertama Bawah Kiri',
  '35': 'Premolar Kedua Bawah Kiri',
  '36': 'Geraham Pertama Bawah Kiri',
  '37': 'Geraham Kedua Bawah Kiri',
  '38': 'Geraham Ketiga (Bungsu) Bawah Kiri',
  // Permanent Lower Right (48 - 41)
  '48': 'Geraham Ketiga (Bungsu) Bawah Kanan',
  '47': 'Geraham Kedua Bawah Kanan',
  '46': 'Geraham Pertama Bawah Kanan',
  '45': 'Premolar Kedua Bawah Kanan',
  '44': 'Premolar Pertama Bawah Kanan',
  '43': 'Taring Bawah Kanan',
  '42': 'Seri Kedua (Lateral) Bawah Kanan',
  '41': 'Seri Pertama (Sentral) Bawah Kanan',

  // Deciduous Upper Right (55 - 51)
  '55': 'Molar Kedua Susu Atas Kanan',
  '54': 'Molar Pertama Susu Atas Kanan',
  '53': 'Taring Susu Atas Kanan',
  '52': 'Seri Lateral Susu Atas Kanan',
  '51': 'Seri Sentral Susu Atas Kanan',
  // Deciduous Upper Left (61 - 65)
  '61': 'Seri Sentral Susu Atas Kiri',
  '62': 'Seri Lateral Susu Atas Kiri',
  '63': 'Taring Susu Atas Kiri',
  '64': 'Molar Pertama Susu Atas Kiri',
  '65': 'Molar Kedua Susu Atas Kiri',
  // Deciduous Lower Left (71 - 75)
  '71': 'Seri Sentral Susu Bawah Kiri',
  '72': 'Seri Lateral Susu Bawah Kiri',
  '73': 'Taring Susu Bawah Kiri',
  '74': 'Molar Pertama Susu Bawah Kiri',
  '75': 'Molar Kedua Susu Bawah Kiri',
  // Deciduous Lower Right (85 - 81)
  '85': 'Molar Kedua Susu Bawah Kanan',
  '84': 'Molar Pertama Susu Bawah Kanan',
  '83': 'Taring Susu Bawah Kanan',
  '82': 'Seri Lateral Susu Bawah Kanan',
  '81': 'Seri Sentral Susu Bawah Kanan',
};

export const STATUS_CONFIG: Record<
  ToothConditionData['status'],
  { label: string; color: string; bg: string; border: string; desc: string }
> = {
  sound: {
    label: 'Sehat / Utuh',
    color: 'text-slate-600',
    bg: 'bg-white',
    border: 'border-slate-300',
    desc: 'Gigi sehat tanpa karies maupun tambalan',
  },
  caries: {
    label: 'Karies (Berlubang)',
    color: 'text-rose-700',
    bg: 'bg-rose-500',
    border: 'border-rose-600',
    desc: 'Kavitas / lubang akibat demineralisasi',
  },
  filling: {
    label: 'Tambalan (Restorasi)',
    color: 'text-teal-700',
    bg: 'bg-teal-500',
    border: 'border-teal-600',
    desc: 'Tambalan komposit, GIC, atau amalgam',
  },
  missing: {
    label: 'Gigi Hilang / Dicabut',
    color: 'text-slate-700',
    bg: 'bg-slate-400',
    border: 'border-slate-500',
    desc: 'Gigi telah diekstraksi / agenesis',
  },
  crown: {
    label: 'Mahkota Tiruan (Crown)',
    color: 'text-amber-700',
    bg: 'bg-amber-400',
    border: 'border-amber-500',
    desc: 'Restorasi mahkota porselen/metal',
  },
  bridge: {
    label: 'Gigi Tiruan Jembatan',
    color: 'text-purple-700',
    bg: 'bg-purple-500',
    border: 'border-purple-600',
    desc: 'Pontik atau abutment protesa jembatan',
  },
  impaction: {
    label: 'Impaksi / Terpendam',
    color: 'text-orange-700',
    bg: 'bg-orange-500',
    border: 'border-orange-600',
    desc: 'Gigi tidak tumbuh sempurna / tertanam',
  },
  root_canal: {
    label: 'Perawatan Saluran Akar (PSA)',
    color: 'text-emerald-700',
    bg: 'bg-emerald-500',
    border: 'border-emerald-600',
    desc: 'Saluran akar terobturasi / endodontik',
  },
};

// 5-Surface Tooth SVG Component
const ToothSvg: React.FC<{
  toothNo: string;
  isUpper: boolean;
  isRight: boolean; // Patient right (left in diagram)
  condition?: ToothConditionData;
  isSelected: boolean;
  onClick: () => void;
  compact?: boolean;
}> = ({ toothNo, isUpper, isRight, condition, isSelected, onClick, compact }) => {
  const size = compact ? 34 : 42;
  const status = condition?.status || 'sound';
  const surfaces = condition?.surfaces || [];

  // Determine fill color for a specific surface
  const getSurfaceFill = (surf: ToothSurface) => {
    if (status === 'missing') return '#f1f5f9';
    if (surfaces.includes(surf)) {
      if (status === 'caries') return '#ef4444';
      if (status === 'filling') return '#0d9488';
      if (status === 'root_canal') return '#10b981';
      return '#3b82f6';
    }
    // If no specific surfaces specified but status is set for entire tooth
    if (surfaces.length === 0) {
      if (status === 'caries') return '#fecdd3';
      if (status === 'filling') return '#ccfbf1';
      if (status === 'crown') return '#fef3c7';
      if (status === 'bridge') return '#ede9fe';
      if (status === 'impaction') return '#ffedd5';
      if (status === 'root_canal') return '#d1fae5';
    }
    return '#ffffff';
  };

  // Surface positions:
  // Center is O (Occlusal) or I (Incisal)
  // Top is Buccal (B) for Upper teeth, or Lingual (L) for Lower teeth
  // Bottom is Lingual (L) for Upper teeth, or Buccal (B) for Lower teeth
  // Left: for Right side of patient (diagram left), Midline is towards the center!
  // Diagram layout: [18..11] (midline) [21..28]
  // For 18..11 (patient right): Midline is to the right of 11. So Mesial (M) is inner (right), Distal (D) is outer (left).
  // For 21..28 (patient left): Midline is to the left of 21. So Mesial (M) is inner (left), Distal (D) is outer (right).
  const topSurf: ToothSurface = isUpper ? 'B' : 'L';
  const bottomSurf: ToothSurface = isUpper ? 'L' : 'B';
  const leftSurf: ToothSurface = isRight ? 'D' : 'M';
  const rightSurf: ToothSurface = isRight ? 'M' : 'D';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex flex-col items-center transition-all p-1 rounded-xl cursor-pointer ${
        isSelected
          ? 'ring-2 ring-teal-500 bg-teal-50/70 shadow-xs scale-105'
          : 'hover:bg-slate-50 hover:scale-102'
      }`}
      title={`${toothNo} - ${TOOTH_NAMES[toothNo] || 'Gigi'} (${STATUS_CONFIG[status].label})`}
    >
      {/* FDI Tooth Number */}
      <span
        className={`font-mono text-[10px] font-bold mb-0.5 tracking-tight ${
          isSelected ? 'text-teal-700 underline font-black' : 'text-slate-600'
        }`}
      >
        {toothNo}
      </span>

      {/* SVG 5-surface tooth diagram */}
      <div className="relative">
        <svg
          width={size}
          height={size}
          viewBox="0 0 100 100"
          className="rounded-lg shadow-2xs transition-transform"
        >
          {/* Top trapezoid */}
          <polygon
            points="10,10 90,10 70,30 30,30"
            fill={getSurfaceFill(topSurf)}
            stroke="#94a3b8"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Bottom trapezoid */}
          <polygon
            points="30,70 70,70 90,90 10,90"
            fill={getSurfaceFill(bottomSurf)}
            stroke="#94a3b8"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Left trapezoid */}
          <polygon
            points="10,10 30,30 30,70 10,90"
            fill={getSurfaceFill(leftSurf)}
            stroke="#94a3b8"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Right trapezoid */}
          <polygon
            points="90,10 70,30 70,70 90,90"
            fill={getSurfaceFill(rightSurf)}
            stroke="#94a3b8"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Center square: O/I */}
          <polygon
            points="30,30 70,30 70,70 30,70"
            fill={getSurfaceFill('O')}
            stroke="#94a3b8"
            strokeWidth="3"
            strokeLinejoin="round"
          />

          {/* Missing tooth overlay: Big cross 'X' */}
          {status === 'missing' && (
            <g stroke="#dc2626" strokeWidth="8" strokeLinecap="round">
              <line x1="15" y1="15" x2="85" y2="85" />
              <line x1="85" y1="15" x2="15" y2="85" />
            </g>
          )}

          {/* Crown overlay: Golden ring border */}
          {status === 'crown' && (
            <rect
              x="6"
              y="6"
              width="88"
              height="88"
              rx="12"
              fill="none"
              stroke="#f59e0b"
              strokeWidth="6"
              strokeDasharray="6,4"
            />
          )}

          {/* Impaction overlay: Orange diagonal line */}
          {status === 'impaction' && (
            <g stroke="#ea580c" strokeWidth="5" strokeDasharray="5,3">
              <line x1="20" y1="80" x2="80" y2="20" />
            </g>
          )}

          {/* Root canal: Green line in center */}
          {status === 'root_canal' && (
            <line x1="50" y1="20" x2="50" y2="80" stroke="#10b981" strokeWidth="6" strokeLinecap="round" />
          )}
        </svg>

        {/* Small condition icon badge if not sound */}
        {status !== 'sound' && (
          <span
            className={`absolute -top-1 -right-1 w-3 h-3 rounded-full border border-white ${STATUS_CONFIG[status].bg}`}
          />
        )}
      </div>
    </button>
  );
};

export const Odontogram: React.FC<OdontogramProps> = ({
  selectedTeeth = [],
  onSelectTeeth,
  conditions = {},
  onChangeConditions,
  readOnly = false,
  initialType = 'permanent',
  showSummary = true,
  compact = false,
}) => {
  const [dentitionType, setDentitionType] = useState<'permanent' | 'deciduous'>(initialType);
  const [activeTooth, setActiveTooth] = useState<string | null>(null);

  // Inspector state for currently clicked tooth
  const [tempStatus, setTempStatus] = useState<ToothConditionData['status']>('sound');
  const [tempSurfaces, setTempSurfaces] = useState<ToothSurface[]>([]);
  const [tempNotes, setTempNotes] = useState<string>('');

  // Permanent Teeth Quadrants (FDI ISO-3950)
  const q1 = ['18', '17', '16', '15', '14', '13', '12', '11'];
  const q2 = ['21', '22', '23', '24', '25', '26', '27', '28'];
  const q4 = ['48', '47', '46', '45', '44', '43', '42', '41'];
  const q3 = ['31', '32', '33', '34', '35', '36', '37', '38'];

  // Deciduous Teeth Quadrants
  const q5 = ['55', '54', '53', '52', '51'];
  const q6 = ['61', '62', '63', '64', '65'];
  const q8 = ['85', '84', '83', '82', '81'];
  const q7 = ['71', '72', '73', '74', '75'];

  const handleToothClick = (toothNo: string) => {
    setActiveTooth(toothNo);
    const existing = conditions[toothNo] || { status: 'sound', surfaces: [], notes: '' };
    setTempStatus(existing.status);
    setTempSurfaces(existing.surfaces || []);
    setTempNotes(existing.notes || '');

    // If simple selection mode without custom condition editing
    if (onSelectTeeth) {
      if (selectedTeeth.includes(toothNo)) {
        // Already selected, keep open for inspection
      } else {
        onSelectTeeth([...selectedTeeth, toothNo]);
      }
    }
  };

  const handleToggleSurface = (surf: ToothSurface) => {
    if (tempSurfaces.includes(surf)) {
      setTempSurfaces(tempSurfaces.filter((s) => s !== surf));
    } else {
      setTempSurfaces([...tempSurfaces, surf]);
    }
  };

  const handleApplyToothCondition = () => {
    if (!activeTooth || !onChangeConditions) return;
    const nextConditions = {
      ...conditions,
      [activeTooth]: {
        status: tempStatus,
        surfaces: tempSurfaces,
        notes: tempNotes,
      },
    };
    onChangeConditions(nextConditions);

    // Also auto-add to selectedTeeth if condition is set away from sound
    if (onSelectTeeth && tempStatus !== 'sound' && !selectedTeeth.includes(activeTooth)) {
      onSelectTeeth([...selectedTeeth, activeTooth]);
    }

    setActiveTooth(null);
  };

  const handleToggleSelectTooth = (toothNo: string) => {
    if (!onSelectTeeth) return;
    if (selectedTeeth.includes(toothNo)) {
      onSelectTeeth(selectedTeeth.filter((t) => t !== toothNo));
    } else {
      onSelectTeeth([...selectedTeeth, toothNo]);
    }
  };

  const handleResetSelected = () => {
    if (onSelectTeeth) onSelectTeeth([]);
  };

  const handleSelectQuadrant = (teeth: string[]) => {
    if (!onSelectTeeth) return;
    const unique = Array.from(new Set([...selectedTeeth, ...teeth]));
    onSelectTeeth(unique);
  };

  // Affected teeth list
  const affectedTeeth = Object.entries(conditions).filter(
    ([, val]) => val.status !== 'sound'
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 font-bold">
            🦷
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <span>Odontogram Interaktif (Notasi FDI)</span>
              <span className="text-[10px] font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-full">
                ISO 3950
              </span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Peta klinis 5 permukaan gigi (O/I, Mesial, Distal, Bukal/Labial, Lingual/Palatal)
            </p>
          </div>
        </div>

        {/* Dentition Selector (Gigi Dewasa vs Gigi Susu) */}
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setDentitionType('permanent')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                dentitionType === 'permanent'
                  ? 'bg-white text-teal-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Gigi Dewasa (11 - 48)
            </button>
            <button
              type="button"
              onClick={() => setDentitionType('deciduous')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                dentitionType === 'deciduous'
                  ? 'bg-white text-teal-800 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Gigi Susu / Anak (51 - 85)
            </button>
          </div>

          {!readOnly && onSelectTeeth && selectedTeeth.length > 0 && (
            <button
              type="button"
              onClick={handleResetSelected}
              className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
              title="Kosongkan pilihan gigi"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Selected Teeth Pill Bar */}
      {showSummary && selectedTeeth.length > 0 && (
        <div className="bg-teal-50/80 border border-teal-200/80 rounded-xl p-2.5 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-teal-900 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-teal-600" />
            Gigi Terpilih ({selectedTeeth.length}):
          </span>
          {selectedTeeth.map((t) => {
            const cond = conditions[t]?.status || 'sound';
            return (
              <span
                key={t}
                className="inline-flex items-center gap-1 bg-white border border-teal-300 text-teal-900 px-2.5 py-0.5 rounded-lg font-mono font-bold shadow-2xs"
              >
                <span>{t}</span>
                {cond !== 'sound' && (
                  <span className="text-[10px] font-sans text-slate-500 font-normal">
                    ({STATUS_CONFIG[cond].label.split(' ')[0]})
                  </span>
                )}
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => handleToggleSelectTooth(t)}
                    className="hover:text-rose-600 ml-0.5 cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}

      {/* Dental Chart Matrix View */}
      <div className="w-full max-w-full overflow-x-auto pb-2 min-w-0">
        <div className="min-w-[540px] sm:min-w-[620px] max-w-full mx-auto space-y-4">
          {dentitionType === 'permanent' ? (
            /* ================= PERMANENT TEETH ================= */
            <>
              {/* Maxilla (Rahang Atas) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-2 uppercase tracking-wider">
                  <div className="flex items-center gap-2">
                    <span>Kuadran 1 (Kanan Pasien)</span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => handleSelectQuadrant(q1)}
                        className="text-[10px] font-semibold text-teal-700 hover:underline normal-case cursor-pointer"
                      >
                        + Pilih Q1
                      </button>
                    )}
                  </div>
                  <span className="text-teal-700 font-extrabold bg-teal-50 px-2 py-0.5 rounded-md">
                    Rahang Atas (Maxilla)
                  </span>
                  <div className="flex items-center gap-2">
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => handleSelectQuadrant(q2)}
                        className="text-[10px] font-semibold text-teal-700 hover:underline normal-case cursor-pointer"
                      >
                        + Pilih Q2
                      </button>
                    )}
                    <span>Kuadran 2 (Kiri Pasien)</span>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-1 sm:gap-1.5 p-2 bg-slate-50/70 border border-slate-200/80 rounded-2xl">
                  {/* Quadrant 1: 18 - 11 */}
                  <div className="flex items-center gap-0.5 sm:gap-1">
                    {q1.map((t) => (
                      <ToothSvg
                        key={t}
                        toothNo={t}
                        isUpper={true}
                        isRight={true}
                        condition={conditions[t]}
                        isSelected={selectedTeeth.includes(t)}
                        onClick={() => handleToothClick(t)}
                        compact={compact}
                      />
                    ))}
                  </div>

                  {/* Midline Divider */}
                  <div className="w-0.5 h-14 bg-teal-400 mx-1.5 relative flex items-center justify-center">
                    <span className="absolute -top-3 text-[9px] font-mono font-bold text-teal-700 bg-white px-1 border border-teal-200 rounded">
                      CL
                    </span>
                  </div>

                  {/* Quadrant 2: 21 - 28 */}
                  <div className="flex items-center gap-0.5 sm:gap-1">
                    {q2.map((t) => (
                      <ToothSvg
                        key={t}
                        toothNo={t}
                        isUpper={true}
                        isRight={false}
                        condition={conditions[t]}
                        isSelected={selectedTeeth.includes(t)}
                        onClick={() => handleToothClick(t)}
                        compact={compact}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Mandible (Rahang Bawah) */}
              <div className="space-y-1">
                <div className="flex items-center justify-center gap-1 sm:gap-1.5 p-2 bg-slate-50/70 border border-slate-200/80 rounded-2xl">
                  {/* Quadrant 4: 48 - 41 */}
                  <div className="flex items-center gap-0.5 sm:gap-1">
                    {q4.map((t) => (
                      <ToothSvg
                        key={t}
                        toothNo={t}
                        isUpper={false}
                        isRight={true}
                        condition={conditions[t]}
                        isSelected={selectedTeeth.includes(t)}
                        onClick={() => handleToothClick(t)}
                        compact={compact}
                      />
                    ))}
                  </div>

                  {/* Midline Divider */}
                  <div className="w-0.5 h-14 bg-teal-400 mx-1.5 relative flex items-center justify-center">
                    <span className="absolute -bottom-3 text-[9px] font-mono font-bold text-teal-700 bg-white px-1 border border-teal-200 rounded">
                      CL
                    </span>
                  </div>

                  {/* Quadrant 3: 31 - 38 */}
                  <div className="flex items-center gap-0.5 sm:gap-1">
                    {q3.map((t) => (
                      <ToothSvg
                        key={t}
                        toothNo={t}
                        isUpper={false}
                        isRight={false}
                        condition={conditions[t]}
                        isSelected={selectedTeeth.includes(t)}
                        onClick={() => handleToothClick(t)}
                        compact={compact}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-2 uppercase tracking-wider">
                  <div className="flex items-center gap-2">
                    <span>Kuadran 4 (Kanan Pasien)</span>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => handleSelectQuadrant(q4)}
                        className="text-[10px] font-semibold text-teal-700 hover:underline normal-case cursor-pointer"
                      >
                        + Pilih Q4
                      </button>
                    )}
                  </div>
                  <span className="text-teal-700 font-extrabold bg-teal-50 px-2 py-0.5 rounded-md">
                    Rahang Bawah (Mandibula)
                  </span>
                  <div className="flex items-center gap-2">
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => handleSelectQuadrant(q3)}
                        className="text-[10px] font-semibold text-teal-700 hover:underline normal-case cursor-pointer"
                      >
                        + Pilih Q3
                      </button>
                    )}
                    <span>Kuadran 3 (Kiri Pasien)</span>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* ================= DECIDUOUS TEETH ================= */
            <>
              {/* Maxilla Susu */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-2 uppercase tracking-wider">
                  <span>Kuadran 5 (Atas Kanan)</span>
                  <span className="text-amber-700 font-extrabold bg-amber-50 px-2 py-0.5 rounded-md">
                    Gigi Susu Rahang Atas
                  </span>
                  <span>Kuadran 6 (Atas Kiri)</span>
                </div>

                <div className="flex items-center justify-center gap-2 p-2 bg-slate-50/70 border border-slate-200/80 rounded-2xl">
                  {/* Quadrant 5 */}
                  <div className="flex items-center gap-1">
                    {q5.map((t) => (
                      <ToothSvg
                        key={t}
                        toothNo={t}
                        isUpper={true}
                        isRight={true}
                        condition={conditions[t]}
                        isSelected={selectedTeeth.includes(t)}
                        onClick={() => handleToothClick(t)}
                        compact={compact}
                      />
                    ))}
                  </div>

                  <div className="w-0.5 h-14 bg-amber-400 mx-2" />

                  {/* Quadrant 6 */}
                  <div className="flex items-center gap-1">
                    {q6.map((t) => (
                      <ToothSvg
                        key={t}
                        toothNo={t}
                        isUpper={true}
                        isRight={false}
                        condition={conditions[t]}
                        isSelected={selectedTeeth.includes(t)}
                        onClick={() => handleToothClick(t)}
                        compact={compact}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Mandible Susu */}
              <div className="space-y-1">
                <div className="flex items-center justify-center gap-2 p-2 bg-slate-50/70 border border-slate-200/80 rounded-2xl">
                  {/* Quadrant 8 */}
                  <div className="flex items-center gap-1">
                    {q8.map((t) => (
                      <ToothSvg
                        key={t}
                        toothNo={t}
                        isUpper={false}
                        isRight={true}
                        condition={conditions[t]}
                        isSelected={selectedTeeth.includes(t)}
                        onClick={() => handleToothClick(t)}
                        compact={compact}
                      />
                    ))}
                  </div>

                  <div className="w-0.5 h-14 bg-amber-400 mx-2" />

                  {/* Quadrant 7 */}
                  <div className="flex items-center gap-1">
                    {q7.map((t) => (
                      <ToothSvg
                        key={t}
                        toothNo={t}
                        isUpper={false}
                        isRight={false}
                        condition={conditions[t]}
                        isSelected={selectedTeeth.includes(t)}
                        onClick={() => handleToothClick(t)}
                        compact={compact}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-2 uppercase tracking-wider">
                  <span>Kuadran 8 (Bawah Kanan)</span>
                  <span className="text-amber-700 font-extrabold bg-amber-50 px-2 py-0.5 rounded-md">
                    Gigi Susu Rahang Bawah
                  </span>
                  <span>Kuadran 7 (Bawah Kiri)</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Clinical Legend & Surface Reference */}
      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-slate-700">Legenda Status:</span>
          {Object.entries(STATUS_CONFIG).map(([key, item]) => (
            <div key={key} className="flex items-center gap-1.5 text-[11px]">
              <span
                className={`w-3 h-3 rounded-full border ${item.border} ${
                  key === 'sound' ? 'bg-white' : item.bg
                }`}
              />
              <span className="text-slate-600 font-medium">{item.label}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
          <Info className="w-3.5 h-3.5 text-teal-600" />
          <span>
            <strong>5 Bidang:</strong> O = Oklusal/Insisal · M = Mesial · D = Distal · B = Bukal · L = Lingual/Palatal
          </span>
        </div>
      </div>

      {/* Active Tooth Detail Inspector Modal */}
      {activeTooth && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 bg-teal-600 text-white font-mono font-bold text-sm rounded-lg">
                    Gigi #{activeTooth}
                  </span>
                  <h4 className="text-sm font-bold text-slate-900">
                    {TOOTH_NAMES[activeTooth] || 'Pemeriksaan Gigi'}
                  </h4>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Pilih kondisi klinis, bidang karies/tambalan, atau tambahkan catatan khusus.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTooth(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Condition Status Buttons */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                Pilih Kondisi Gigi:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(Object.keys(STATUS_CONFIG) as ToothConditionData['status'][]).map((st) => {
                  const cfg = STATUS_CONFIG[st];
                  const isCur = tempStatus === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setTempStatus(st)}
                      className={`p-2.5 rounded-xl border text-xs font-bold text-left transition-all cursor-pointer flex flex-col justify-between h-16 ${
                        isCur
                          ? 'border-teal-500 bg-teal-50/80 ring-2 ring-teal-500/20 shadow-2xs'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            st === 'sound' ? 'border border-slate-400 bg-white' : cfg.bg
                          }`}
                        />
                        {isCur && <Check className="w-3.5 h-3.5 text-teal-600 font-bold" />}
                      </div>
                      <span className="text-[11px] leading-tight text-slate-800">
                        {cfg.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5-Surface Selector (Enabled for Caries & Filling) */}
            {(tempStatus === 'caries' || tempStatus === 'filling') && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-teal-600" />
                    <span>Pilih Bidang Permukaan Terlibat (Klik bidang):</span>
                  </label>
                  <span className="text-[10px] text-slate-500">
                    {tempSurfaces.length > 0 ? tempSurfaces.join(', ') : 'Belum ada bidang'}
                  </span>
                </div>

                <div className="flex items-center justify-center gap-6 py-2">
                  {/* Visual 5-Surface Interactive Selector Box */}
                  <div className="relative w-28 h-28 border border-slate-300 rounded-xl bg-white shadow-2xs p-1">
                    {/* Top Surface (B/L) */}
                    <button
                      type="button"
                      onClick={() => handleToggleSurface('B')}
                      className={`absolute top-1 left-7 right-7 h-6 rounded text-[10px] font-bold border transition-colors cursor-pointer flex items-center justify-center ${
                        tempSurfaces.includes('B')
                          ? 'bg-rose-500 text-white border-rose-600'
                          : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                      }`}
                      title="Bukal / Vestibular (B)"
                    >
                      B
                    </button>

                    {/* Bottom Surface (L/B) */}
                    <button
                      type="button"
                      onClick={() => handleToggleSurface('L')}
                      className={`absolute bottom-1 left-7 right-7 h-6 rounded text-[10px] font-bold border transition-colors cursor-pointer flex items-center justify-center ${
                        tempSurfaces.includes('L')
                          ? 'bg-rose-500 text-white border-rose-600'
                          : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                      }`}
                      title="Lingual / Palatal (L)"
                    >
                      L
                    </button>

                    {/* Left Surface (M/D) */}
                    <button
                      type="button"
                      onClick={() => handleToggleSurface('M')}
                      className={`absolute top-7 bottom-7 left-1 w-6 rounded text-[10px] font-bold border transition-colors cursor-pointer flex items-center justify-center ${
                        tempSurfaces.includes('M')
                          ? 'bg-rose-500 text-white border-rose-600'
                          : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                      }`}
                      title="Mesial (M)"
                    >
                      M
                    </button>

                    {/* Right Surface (D/M) */}
                    <button
                      type="button"
                      onClick={() => handleToggleSurface('D')}
                      className={`absolute top-7 bottom-7 right-1 w-6 rounded text-[10px] font-bold border transition-colors cursor-pointer flex items-center justify-center ${
                        tempSurfaces.includes('D')
                          ? 'bg-rose-500 text-white border-rose-600'
                          : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                      }`}
                      title="Distal (D)"
                    >
                      D
                    </button>

                    {/* Center Surface: Occlusal/Incisal (O) */}
                    <button
                      type="button"
                      onClick={() => handleToggleSurface('O')}
                      className={`absolute top-8 bottom-8 left-8 right-8 rounded text-[11px] font-black border transition-colors cursor-pointer flex items-center justify-center ${
                        tempSurfaces.includes('O')
                          ? 'bg-rose-600 text-white border-rose-700'
                          : 'bg-slate-200 text-slate-800 border-slate-300 hover:bg-slate-300'
                      }`}
                      title="Oklusal / Insisal (O)"
                    >
                      O
                    </button>
                  </div>

                  {/* Surface Quick Checkboxes */}
                  <div className="space-y-1.5 text-xs">
                    {(['O', 'M', 'D', 'B', 'L'] as ToothSurface[]).map((s) => {
                      const labels: Record<ToothSurface, string> = {
                        O: 'Oklusal / Insisal (Tengah)',
                        M: 'Mesial (Menghadap tengah)',
                        D: 'Distal (Menjauhi tengah)',
                        B: 'Bukal / Labial (Luar)',
                        L: 'Lingual / Palatal (Dalam)',
                      };
                      const active = tempSurfaces.includes(s);
                      return (
                        <label
                          key={s}
                          onClick={() => handleToggleSurface(s)}
                          className="flex items-center gap-2 cursor-pointer text-slate-700 hover:text-slate-900"
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            readOnly
                            className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                          />
                          <span className="font-mono font-bold text-teal-800">{s}</span>
                          <span className="text-[11px] text-slate-500">{labels[s]}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Notes on this tooth */}
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Catatan Diagnosa / Keterangan Tambahan:
              </label>
              <input
                type="text"
                value={tempNotes}
                onChange={(e) => setTempNotes(e.target.value)}
                placeholder="Contoh: Karies dentin dalam, perkusi (-), palpasi (-)"
                className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white text-slate-900 focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>

            {/* Action buttons */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handleToggleSelectTooth(activeTooth)}
                className={`text-xs font-semibold px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                  selectedTeeth.includes(activeTooth)
                    ? 'border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100'
                    : 'border-teal-200 text-teal-700 bg-teal-50 hover:bg-teal-100'
                }`}
              >
                {selectedTeeth.includes(activeTooth)
                  ? 'Hapus dari Daftar Terpilih'
                  : '+ Masukkan ke Daftar Terpilih'}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTooth(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                {!readOnly && onChangeConditions && (
                  <button
                    type="button"
                    onClick={handleApplyToothCondition}
                    className="px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    Terapkan Kondisi
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
