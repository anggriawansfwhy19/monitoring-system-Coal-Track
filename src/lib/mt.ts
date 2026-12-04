export type MTParseResult = { kg: number | null; error?: string };

const INVALID = 'Format salah. Gunakan koma untuk ribuan dan titik untuk desimal, contoh: 10,313.046';

export function formatMT(kg: number): string {
  const sign = kg < 0 ? '-' : '';
  const absolute = Math.abs(Math.round(kg));
  const whole = Math.floor(absolute / 1000).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const decimals = String(absolute % 1000).padStart(3, '0');
  return `${sign}${whole}.${decimals}`;
}

export function parseMT(value: string): MTParseResult {
  const input = value.trim();
  if (!input) return { kg: null, error: 'Cargo wajib diisi.' };
  if (!/^\d{1,3}(,\d{3})*(\.\d{1,3})?$|^\d+(\.\d{1,3})?$/.test(input)) return { kg: null, error: INVALID };
  const [wholePart, decimalPart = ''] = input.split('.');
  const wholeDigits = wholePart.replace(/,/g, '');
  const kg = Number(wholeDigits) * 1000 + Number(decimalPart.padEnd(3, '0'));
  if (!Number.isSafeInteger(kg)) return { kg: null, error: INVALID };
  return { kg };
}

export function sumMT(values: number[]): number { return values.reduce((total, value) => total + Math.round(value), 0); }
export function formatCount(value: number | null): string { return value === null ? '-' : Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
