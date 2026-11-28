import { VisitStatus } from '../api/types';

export interface StatusMeta {
  label: string;
  badgeClass: string;
  dotClass: string;
}

export function getStatusMeta(status: VisitStatus, urgent: boolean = false): StatusMeta {
  if (urgent && (status === 'scheduled' || status === 'arrived' || status === 'pending')) {
    return {
      label: 'Darurat (Prioritas)',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/80 dark:text-rose-200 dark:border-rose-700 font-bold',
      dotClass: 'bg-rose-600',
    };
  }

  switch (status) {
    case 'called':
      return {
        label: 'Dipanggil',
        badgeClass: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/80 dark:text-amber-200 dark:border-amber-700 font-semibold',
        dotClass: 'bg-amber-500',
      };
    case 'in_treatment':
      return {
        label: 'Dalam Perawatan',
        badgeClass: 'bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-950/80 dark:text-teal-200 dark:border-teal-700 font-semibold',
        dotClass: 'bg-teal-500',
      };
    case 'done':
      return {
        label: 'Selesai',
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-700',
        dotClass: 'bg-emerald-500',
      };
    case 'skipped':
      return {
        label: 'Dilewati',
        badgeClass: 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/80 dark:text-orange-200 dark:border-orange-700',
        dotClass: 'bg-orange-500',
      };
    case 'cancelled':
      return {
        label: 'Batal',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
        dotClass: 'bg-rose-500',
      };
    case 'arrived':
      return {
        label: 'Hadir di Ruang Tunggu',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold',
        dotClass: 'bg-emerald-500',
      };
    case 'scheduled':
      return {
        label: 'Belum Hadir',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300 font-medium',
        dotClass: 'bg-slate-400',
      };
    case 'pending':
    default:
      return {
        label: 'Menunggu',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300 font-medium',
        dotClass: 'bg-slate-400',
      };
  }
}

export function formatWIBTime(isoOrTimeStr: string | null): string {
  if (!isoOrTimeStr) return '-';
  if (isoOrTimeStr.length <= 8 && isoOrTimeStr.includes(':')) {
    return isoOrTimeStr.slice(0, 5) + ' WIB';
  }
  try {
    const d = new Date(isoOrTimeStr);
    return d.toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB';
  } catch {
    return isoOrTimeStr;
  }
}
