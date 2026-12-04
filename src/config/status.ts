import type { Status } from '@/types';

export const STATUSES: Status[] = ['Initial Draft', 'Final Draft', 'Dokumen Diunggah', 'Sampling', 'Discharge Selesai', 'Menunggu BAST Kosong', 'Menunggu BAST TTD', 'Verifikasi Admin', 'Perlu Revisi', 'Menunggu COA', 'Complete', 'Status tidak tersedia'];
export const RESUME_STEP_BY_STATUS: Partial<Record<Status, number>> = {
  'Initial Draft': 2,
  'Final Draft': 3,
  'Dokumen Diunggah': 4,
  Sampling: 5,
};
export const STATUS_COLORS: Record<Status, string> = {
  'Initial Draft': 'status-gray', 'Final Draft': 'status-blue', 'Dokumen Diunggah': 'status-blue', Sampling: 'status-amber', 'Discharge Selesai': 'status-teal',
  'Menunggu BAST Kosong': 'status-amber', 'Menunggu BAST TTD': 'status-amber', 'Verifikasi Admin': 'status-blue', 'Perlu Revisi': 'status-red', 'Menunggu COA': 'status-amber', Complete: 'status-green', 'Status tidak tersedia': 'status-gray',
};
export const NEXT_STATUS: Partial<Record<Status, Status>> = {
  'Initial Draft': 'Final Draft', 'Final Draft': 'Dokumen Diunggah', 'Dokumen Diunggah': 'Sampling', Sampling: 'Discharge Selesai', 'Discharge Selesai': 'Menunggu BAST Kosong', 'Menunggu BAST Kosong': 'Menunggu BAST TTD', 'Menunggu BAST TTD': 'Verifikasi Admin', 'Verifikasi Admin': 'Menunggu COA', 'Menunggu COA': 'Complete',
};
