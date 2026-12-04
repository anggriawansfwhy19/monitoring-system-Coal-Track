import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');

const IMPORTED_BY = 'Imported from Monitoring DP KAI 2026';
const STATUS_UNAVAILABLE = 'Status tidak tersedia';
const ORIGINS = new Map([
  ['INDEXIM COALINDO', 'Indexim Coalindo'],
  ['SEMPAYAU (GAM)', 'Sempayau (PT Ganda Alam Makmur)'],
  ['PKN (SEKAYAN)', 'PKN (Sekayan)'],
  ['KELANIS', 'Kelanis'],
  ['BSS', 'BSS (Benamakmur)'],
  ['LAMINDO (BUNYU)', 'Lamindo (Bunyu)'],
]);
const DOCUMENT_COLUMNS = [
  { column: 10, type: 'COA' },
  { column: 11, type: 'BAST_SIGNED' },
  { column: 12, type: 'LP_PROVISIONAL' },
  { column: 13, type: 'DOC_INITIAL_FINAL' },
];
const MONTHS = new Map([
  ['jan', 1], ['january', 1], ['januari', 1],
  ['feb', 2], ['february', 2], ['februari', 2],
  ['mar', 3], ['march', 3], ['maret', 3],
  ['apr', 4], ['april', 4],
  ['may', 5], ['mei', 5],
  ['jun', 6], ['june', 6], ['juni', 6],
  ['jul', 7], ['july', 7], ['juli', 7],
  ['aug', 8], ['august', 8], ['agustus', 8],
  ['sep', 9], ['sept', 9], ['september', 9],
  ['oct', 10], ['october', 10], ['oktober', 10],
  ['nov', 11], ['november', 11],
  ['dec', 12], ['december', 12], ['desember', 12],
]);

const text = (value) => value === null || value === undefined ? '' : String(value).trim();

function toLocalIso(year, month, day, hour, minute) {
  const date = new Date(year, month - 1, day, hour, minute);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute
  ) return null;

  const pad = (value) => String(value).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`;
}

export function parseSourceDateTime(value) {
  const source = text(value);
  if (!source) return { start: null, end: null, invalid: false };

  const match = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})[,.]?\s*(\d{1,4})[:.](\d{2})(?:\s*-\s*(\d{1,2})[:.](\d{2}))?\s*(?:LT)?$/i.exec(source);
  if (!match) return { start: null, end: null, invalid: true };

  const [, dayText, monthText, yearText, hourText, minuteText, endHourText, endMinuteText] = match;
  const month = MONTHS.get(monthText.toLowerCase());
  const year = Number(yearText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const start = month ? toLocalIso(year, month, day, hour, minute) : null;
  if (!start) return { start: null, end: null, invalid: true };

  if (!endHourText) return { start, end: null, invalid: false };
  const end = toLocalIso(year, month, day, Number(endHourText), Number(endMinuteText));
  if (!end) return { start: null, end: null, invalid: true };
  return { start, end, invalid: false };
}

function getLink(sheet, rowIndex, columnIndex) {
  const address = XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex });
  return sheet[address]?.l?.Target ?? sheet[address]?.l?.target ?? '';
}

function getExtension(fileName) {
  return /\.([A-Za-z0-9]+)$/.exec(fileName)?.[1]?.toLowerCase() ?? '';
}

function parseCargoKg(value, sourceRow) {
  const source = text(value);
  if (!source) return null;
  const metricTons = Number(source.replace(/,/g, ''));
  if (!Number.isFinite(metricTons) || metricTons < 0) {
    throw new Error(`Invalid Cargo (MT) at Excel row ${sourceRow}: ${source}`);
  }
  const kg = Math.round(metricTons * 1000);
  if (!Number.isSafeInteger(kg)) {
    throw new Error(`Cargo (MT) exceeds the safe integer range at Excel row ${sourceRow}: ${source}`);
  }
  return kg;
}

function readDocument(row, sheet, sourceRow, rowIndex, { column, type }) {
  const cellAddress = XLSX.utils.encode_cell({ r: rowIndex, c: column });
  const cell = sheet[cellAddress];
  const driveUrl = getLink(sheet, rowIndex, column);
  const fileName = text(cell?.w ?? cell?.v ?? row[column]) || text(driveUrl.split(/[?#]/)[0].split('/').pop());
  if (!fileName) return null;

  return {
    id: `kai-row-${sourceRow}-${type}`,
    type,
    fileName,
    extension: getExtension(fileName),
    ...(driveUrl ? { driveUrl } : {}),
  };
}

export function mapShipmentRow(row, sheet, sourceRow, rowIndex, warnings = []) {
  const initial = parseSourceDateTime(row[4]);
  const commenced = parseSourceDateTime(row[5]);
  const completed = parseSourceDateTime(row[6]);
  const final = parseSourceDateTime(row[7]);

  for (const [field, raw] of [
    ['Initial', row[4]],
    ['Commenced Discharge', row[5]],
    ['Completed Discharge', row[6]],
    ['Final', row[7]],
  ]) {
    const parsed = parseSourceDateTime(raw);
    if (parsed.invalid) warnings.push({ sourceRow, field, value: text(raw) });
  }

  const bargeAndTugboat = text(row[2]);
  const combinedVessel = /^(.*?)\s*\/\s*(TB\..+)$/i.exec(bargeAndTugboat);
  const sourceOrigin = text(row[3]);
  const origin = ORIGINS.get(sourceOrigin.toUpperCase()) ?? sourceOrigin;

  return {
    id: `kai-row-${sourceRow}`,
    fileNumber: text(row[1]),
    gar: null,
    origin,
    tugboat: combinedVessel?.[2].trim() ?? '',
    barge: combinedVessel?.[1].trim() ?? bargeAndTugboat,
    initialDraftStart: initial.start,
    initialDraftEnd: initial.end,
    finalDraftStart: final.start,
    finalDraftEnd: final.end,
    cargoLoadingPortKg: null,
    cargoDischargePortKg: parseCargoKg(row[8], sourceRow),
    commencedDischarge: commenced.start,
    completedDischarge: completed.start,
    subLots: [],
    status: STATUS_UNAVAILABLE,
    remarks: text(row[9]),
    revisionNote: '',
    createdBy: IMPORTED_BY,
    createdAt: '',
    updatedAt: '',
    documents: DOCUMENT_COLUMNS
      .map((document) => readDocument(row, sheet, sourceRow, rowIndex, document))
      .filter(Boolean),
    timeline: [],
    archivedAt: null,
    archivedBy: null,
    archiveReason: null,
  };
}

export function convertWorkbook(workbook) {
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error('The workbook contains no worksheets.');
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: false });
  const shipments = [];
  const warnings = [];

  rows.forEach((row, rowIndex) => {
    if (!/^\d+$/.test(text(row[0]))) return;
    const sourceRow = rowIndex + 1;
    shipments.push(mapShipmentRow(row, sheet, sourceRow, rowIndex, warnings));
  });

  if (shipments.length === 0) throw new Error('No shipment rows with a numeric No. value were found.');
  return { shipments, warnings };
}

function main() {
  const inputPath = process.argv[2];
  if (!inputPath) {
    throw new Error('Usage: node scripts/import-kai-monitoring.mjs "C:\\path\\to\\Monitoring DP KAI 2026.xlsx"');
  }

  const workbook = XLSX.readFile(inputPath, { cellDates: false });
  const { shipments, warnings } = convertWorkbook(workbook);
  const outputPath = resolve('src/data/seed-shipments.json');
  writeFileSync(outputPath, `${JSON.stringify(shipments, null, 2)}\n`);
  console.log(`Imported ${shipments.length} shipments into ${outputPath}.`);
  if (warnings.length) {
    console.warn(`${warnings.length} source date value(s) could not be parsed and were left unavailable:`);
    warnings.forEach(({ sourceRow, field, value }) => console.warn(`Excel row ${sourceRow} (${field}): ${value}`));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
