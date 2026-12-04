import { CARGO_TOLERANCE_PERMILLE } from '@/config/app';
import { formatMT } from '@/lib/mt';

export type CargoVariance =
  | { state: 'unknown'; diffKg: null; percentHundredths: null }
  | { state: 'ok' | 'outside'; diffKg: number; percentHundredths: number };

export function getCargoVariance(lpKg: number | null | undefined, dpKg: number | null | undefined): CargoVariance {
  if (lpKg == null || dpKg == null || lpKg <= 0) {
    return { state: 'unknown', diffKg: null, percentHundredths: null };
  }
  const diffKg = dpKg - lpKg;
  const outside = Math.abs(diffKg) * 1000 > lpKg * CARGO_TOLERANCE_PERMILLE;
  return {
    state: outside ? 'outside' : 'ok',
    diffKg,
    percentHundredths: Math.round(Math.abs(diffKg) * 10000 / lpKg),
  };
}

export function formatDiffMT(diffKg: number): string {
  if (diffKg === 0) return `${formatMT(0)} MT`;
  return `${diffKg > 0 ? '+' : '-'}${formatMT(Math.abs(diffKg))} MT`;
}

export function formatPercent(hundredths: number): string {
  const whole = Math.floor(hundredths / 100);
  const decimal = String(hundredths % 100).padStart(2, '0');
  return `${whole}.${decimal}%`;
}

export function formatTolerancePercent(): string {
  const whole = Math.floor(CARGO_TOLERANCE_PERMILLE / 10);
  const decimal = CARGO_TOLERANCE_PERMILLE % 10;
  return `${whole}.${decimal}%`;
}

export function formatCargoVarianceTooltip(variance: CargoVariance, note?: string): string {
  if (variance.state !== 'outside') return '';
  const noteText = note?.trim() ? `; Keterangan: ${note.trim()}` : '';
  return `DP - LP = ${formatDiffMT(variance.diffKg)} (${formatPercent(variance.percentHundredths)}), batas ${formatTolerancePercent()}${noteText}`;
}
