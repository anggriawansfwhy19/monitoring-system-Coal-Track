export const ORIGINS = [
  'Indexim Coalindo',
  'Kelanis',
  'Sempayau (PT Ganda Alam Makmur)',
  'Kideco (TMCT - Tanah Merah Coal Terminal)',
  'PKN (Sekayan)',
  'BSS (Benamakmur)',
  'Lamindo (Bunyu)',
] as const;

export type Origin = (typeof ORIGINS)[number];

export const ORIGIN_COLORS: Record<Origin, { fill: string; legendLabel: string }> = {
  'Indexim Coalindo': { fill: 'C5E0B3', legendLabel: 'INDEXIM COALINDO' },
  Kelanis: { fill: '92D050', legendLabel: 'KELANIS' },
  'Sempayau (PT Ganda Alam Makmur)': { fill: 'FFE598', legendLabel: 'SEMPAYAU, PT. GANDA ALAM MAKMUR' },
  'Kideco (TMCT - Tanah Merah Coal Terminal)': { fill: 'BDD6EE', legendLabel: 'KIDECO (TMCT-TANAH MERAH COAL TERMINAL)' },
  'PKN (Sekayan)': { fill: 'F7CAAC', legendLabel: 'PKN (SEKAYAN)' },
  'BSS (Benamakmur)': { fill: 'C27BA0', legendLabel: 'BSS (BENAMAKMUR)' },
  'Lamindo (Bunyu)': { fill: 'E7E6E6', legendLabel: 'LAMINDO (BUNYU)' },
};

export const UNKNOWN_ORIGIN_COLOR = 'E7E6E6';

export function getOriginColor(origin: string): string {
  return ORIGIN_COLORS[origin as Origin]?.fill ?? UNKNOWN_ORIGIN_COLOR;
}

export function getOriginLegendLabel(origin: string): string {
  return ORIGIN_COLORS[origin as Origin]?.legendLabel ?? `${origin} (warna belum ditentukan)`;
}
