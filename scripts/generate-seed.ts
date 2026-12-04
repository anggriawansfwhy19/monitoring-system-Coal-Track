import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const mulberry32 = (seed: number): (() => number) => () => { let t = seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const random = mulberry32(20261125);
const origins = ['Indexim Coalindo', 'Kelanis', 'Sempayau (PT Ganda Alam Makmur)', 'Kideco (TMCT - Tanah Merah Coal Terminal)', 'PKN (Sekayan)', 'BSS (Benamakmur)'];
const statuses = ['Initial Draft', 'Final Draft', 'Dokumen Diunggah', 'Sampling', 'Discharge Selesai', 'Menunggu BAST Kosong', 'Menunggu BAST TTD', 'Verifikasi Admin', 'Perlu Revisi', 'Menunggu COA', 'Complete'];
const shipments = Array.from({ length: 120 }, (_, index) => ({
  id: `shp-${1001 + index}`,
  fileNumber: String(1001 + index),
  origin: origins[Math.floor(random() * origins.length)],
  initialDraftStart: null,
  finalDraftStart: null,
  status: index < 97 ? 'Complete' : statuses[index - 97] ?? 'Complete',
}));
writeFileSync(resolve('src/data/seed-shipments.json'), `${JSON.stringify(shipments, null, 2)}\n`);
