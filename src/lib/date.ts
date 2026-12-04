import { MONTH_NAME_STYLE, TIME_SUFFIX } from '@/config/app';
import type { MonthNameStyle } from '@/config/app';

const MONTH_NAMES: Record<MonthNameStyle, string[]> = {
  'id-long': ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
  'id-short': ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  'en-short': ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

const getMonthName = (monthIndex: number, style: MonthNameStyle = MONTH_NAME_STYLE): string =>
  MONTH_NAMES[style][monthIndex] ?? '?';

const parse = (iso: string | Date | null | undefined): Date | null => {
  if (!iso) return null;
  const d = iso instanceof Date ? new Date(iso.getTime()) : new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};

const pad2 = (n: number): string => String(n).padStart(2, '0');

export function formatDate(iso: string | Date | null | undefined): string {
  const d = parse(iso);
  if (!d) return '-';
  return `${pad2(d.getDate())} ${getMonthName(d.getMonth())} ${d.getFullYear()}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  const d = parse(iso);
  if (!d) return '-';
  const suffix = TIME_SUFFIX ? ` ${TIME_SUFFIX}` : '';
  return `${pad2(d.getDate())} ${getMonthName(d.getMonth())} ${d.getFullYear()}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}${suffix}`;
}

export function formatDischargeStamp(iso: string | null | undefined): string {
  const d = parse(iso);
  if (!d) return '-';
  const suffix = TIME_SUFFIX ? ` ${TIME_SUFFIX}` : '';
  return `${getMonthName(d.getMonth(), 'en-short')} ${pad2(d.getDate())}, ${d.getFullYear()} / at ${pad2(d.getHours())}:${pad2(d.getMinutes())}${suffix}`;
}

export function formatDateTimeRange(startIso: string | null | undefined, endIso: string | null | undefined): string {
  const start = parse(startIso);
  if (!start) return '-';
  const end = parse(endIso);
  const suffix = TIME_SUFFIX ? ` ${TIME_SUFFIX}` : '';
  const startStr = `${pad2(start.getDate())} ${getMonthName(start.getMonth())} ${start.getFullYear()}`;
  if (!end) return `${startStr}, ${pad2(start.getHours())}:${pad2(start.getMinutes())}${suffix}`;
  const endStr = `${pad2(end.getDate())} ${getMonthName(end.getMonth())} ${end.getFullYear()}`;
  const startTime = `${pad2(start.getHours())}:${pad2(start.getMinutes())}`;
  const endTime = `${pad2(end.getHours())}:${pad2(end.getMinutes())}`;
  if (start.toDateString() === end.toDateString()) {
    return `${startStr}, ${startTime} - ${endTime}${suffix}`;
  }
  return `${startStr}, ${startTime} - ${endStr}, ${endTime}${suffix}`;
}

export function formatMonthYear(isoOrYearMonth: string | number | null | undefined, short = false): string {
  if (isoOrYearMonth === null || isoOrYearMonth === undefined || isoOrYearMonth === '') return '-';
  if (typeof isoOrYearMonth === 'number') return '-';
  const d = parse(isoOrYearMonth);
  if (!d) return '-';
  return `${getMonthName(d.getMonth(), short ? resolveShortStyle() : MONTH_NAME_STYLE)} ${d.getFullYear()}`;
}

function resolveShortStyle(): MonthNameStyle {
  return MONTH_NAME_STYLE === 'en-short' ? 'en-short' : 'id-short';
}

export function getMonthNames(): string[] {
  return MONTH_NAMES[MONTH_NAME_STYLE];
}

export function getShortMonthNames(): string[] {
  return MONTH_NAMES[resolveShortStyle()];
}
