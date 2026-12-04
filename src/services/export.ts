import { EXPORT_BARGE_INCLUDES_TUGBOAT, SHOW_TIME_IN_EXPORT, PNG_FOOTER_NOTE } from '@/config/app';
import { ORIGIN_COLORS, UNKNOWN_ORIGIN_COLOR, getOriginColor, getOriginLegendLabel } from '@/config/origins';
import { STATUSES } from '@/config/status';
import { formatDate, formatDateTime, formatMonthYear } from '@/lib/date';
import { buildDashboardStats } from '@/lib/dashboardStats';
import { getDocumentsByType } from '@/lib/documents';
import { formatMT } from '@/lib/mt';
import { buildChartFiltersText } from '@/lib/chartImage';
import type { DashboardChartImages } from '@/components/dashboardChartImages';
import type { DocumentType, Shipment, Status } from '@/types';
import type { Cell, Row, Workbook, Worksheet } from 'exceljs';

export const EXPORT_COLUMNS = [
  'No.',
  'File no',
  'Nama Barge',
  'Origin/Asal',
  'Initial',
  'Commenced Discharge',
  'Completed Discharge',
  'Final',
  'Cargo (MT)',
  'LP',
  'DP',
  'COA',
  'BAST TTD',
  'Status',
  'Initial (sort)',
  'Commenced Discharge (sort)',
  'Completed Discharge (sort)',
  'Final (sort)',
] as const;

const DATE_FIELDS = [
  'initialDraftStart',
  'commencedDischarge',
  'completedDischarge',
  'finalDraftStart',
] as const;
const CLIENT_ORIGINS = Object.keys(ORIGIN_COLORS);
const EMPTY_CHART_NOTE = 'Gambar grafik tidak dapat dibuat, gunakan tombol Unduh PNG di Dashboard';
const CHART_IMAGE_SCALE = 2;

export interface ExportOptions {
  cargoAsText?: boolean;
  includeDashboard?: boolean;
  filtersText?: string;
  bargeIncludesTugboat?: boolean;
}

export interface ExportDependencies {
  chartImages?: DashboardChartImages | (() => Promise<DashboardChartImages>);
}

type ExportRowValue = string | number | Date | { text: string; hyperlink: string } | null;
type ExportRow = ExportRowValue[];

function localDate(value: string | null): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour = '0', minute = '0', second = '0', millisecond = '0'] = match;
  return new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second), Number(millisecond.padEnd(3, '0')));
}

export function formatExportDate(value: string | null, showTime = SHOW_TIME_IN_EXPORT): string {
  if (!value) return '-';
  return showTime ? formatDateTime(value) : formatDate(value);
}

function documentCell(shipment: Shipment, type: DocumentType): ExportRowValue {
  const documents = getDocumentsByType(shipment, type);
  const document = documents[0];
  if (!document) return '-';
  const text = `${document.fileName}${documents.length > 1 ? ` (+${documents.length - 1})` : ''}`;
  return document.driveUrl ? { text, hyperlink: document.driveUrl } : text;
}

function localDateTimeText(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function displayBarge(shipment: Shipment, bargeIncludesTugboat: boolean): string {
  return bargeIncludesTugboat && shipment.tugboat ? `${shipment.barge} / ${shipment.tugboat}` : shipment.barge;
}

function exportRow(shipment: Shipment, index: number, options: ExportOptions): ExportRow {
  const dates = DATE_FIELDS.map((field) => shipment[field]);
  const cargo = shipment.cargoDischargePortKg === null
    ? '-'
    : options.cargoAsText
      ? formatMT(shipment.cargoDischargePortKg)
      : shipment.cargoDischargePortKg / 1000;
  return [
    index + 1,
    shipment.fileNumber || '-',
    displayBarge(shipment, options.bargeIncludesTugboat ?? EXPORT_BARGE_INCLUDES_TUGBOAT),
    shipment.origin || '-',
    ...dates.map((date) => formatExportDate(date)),
    cargo,
    documentCell(shipment, 'LP_PROVISIONAL'),
    documentCell(shipment, 'DP_PROVISIONAL'),
    documentCell(shipment, 'COA'),
    documentCell(shipment, 'BAST_SIGNED'),
    shipment.status,
    ...dates.map(localDate),
  ];
}

export function buildExportRows(shipments: Shipment[], options: ExportOptions = {}): ExportRow[] {
  return shipments.map((shipment, index) => exportRow(shipment, index, options));
}

function csvValue(value: ExportRowValue): string {
  const text = value instanceof Date
    ? localDateTimeText(value)
    : value === null
      ? ''
      : typeof value === 'object'
        ? value.text
        : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildExportCsv(shipments: Shipment[]): string {
  const rows = buildExportRows(shipments, { cargoAsText: true });
  return `\uFEFF${[EXPORT_COLUMNS, ...rows].map((row) => row.map(csvValue).join(',')).join('\r\n')}`;
}

function excelDateFromCell(value: ExportRowValue): Date | null {
  return value instanceof Date ? value : null;
}

function setSolidFill(cell: Cell, color: string): void {
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${color}` } };
}

function styleBorders(row: Row, numberOfColumns: number): void {
  for (let column = 1; column <= numberOfColumns; column += 1) {
    row.getCell(column).border = {
      top: { style: 'thin', color: { argb: 'FFBFBFBF' } },
      bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } },
      left: { style: 'thin', color: { argb: 'FFBFBFBF' } },
      right: { style: 'thin', color: { argb: 'FFBFBFBF' } },
    };
  }
}

function setLegend(worksheet: Worksheet, exportedOrigins: string[]): void {
  const legendItems = [
    ...CLIENT_ORIGINS.map((origin) => ({ origin, fill: getOriginColor(origin), label: getOriginLegendLabel(origin) })),
    ...Array.from(new Set(exportedOrigins.filter((origin) => !(origin in ORIGIN_COLORS))))
      .map((origin) => ({ origin, fill: UNKNOWN_ORIGIN_COLOR, label: getOriginLegendLabel(origin) })),
  ];
  legendItems.forEach((item, index) => {
    const rowNumber = 4 + Math.floor(index / 4);
    const startColumn = 1 + (index % 4) * 4;
    const endColumn = startColumn + 3;
    worksheet.mergeCells(rowNumber, startColumn, rowNumber, endColumn);
    for (let column = startColumn; column <= endColumn; column += 1) setSolidFill(worksheet.getCell(rowNumber, column), item.fill);
    const cell = worksheet.getCell(rowNumber, startColumn);
    cell.value = item.label;
    cell.font = { color: { argb: 'FF000000' }, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: false, shrinkToFit: true };
  });
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return formatDateTime(value.toISOString());
  if (typeof value === 'object' && 'text' in value) return String(value.text);
  return String(value);
}

function buildMasterSheet(workbook: Workbook, shipments: Shipment[], options: ExportOptions): Worksheet {
  const worksheet = workbook.addWorksheet('Master Tracking');
  const filtersText = options.filtersText ?? buildChartFiltersText({ month: 'Semua bulan', status: 'Semua status', origin: 'Semua origin' });
  const lastColumnLetter = worksheet.getColumn(EXPORT_COLUMNS.length).letter;
  worksheet.mergeCells(`A1:${lastColumnLetter}1`);
  worksheet.getCell('A1').value = 'Master Shipment Tracking';
  worksheet.getCell('A1').font = { bold: true, size: 14 };
  worksheet.mergeCells(`A2:${lastColumnLetter}2`);
  worksheet.getCell('A2').value = `Diekspor: ${formatDate(new Date().toISOString())}  |  Filter: ${filtersText}  |  Jumlah: ${shipments.length} shipment`;
  worksheet.mergeCells(`A3:${lastColumnLetter}3`);
  worksheet.getCell('A3').value = 'Keterangan warna (berdasarkan Origin/Asal):';
  worksheet.getCell('A3').font = { bold: true };
  setLegend(worksheet, shipments.map((shipment) => shipment.origin));

  const headerRowNumber = 7;
  const headerRow = worksheet.getRow(headerRowNumber);
  headerRow.values = [...EXPORT_COLUMNS];
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    setSolidFill(cell, '023664');
    cell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: false };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFBFBFBF' } },
      bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } },
      left: { style: 'thin', color: { argb: 'FFBFBFBF' } },
      right: { style: 'thin', color: { argb: 'FFBFBFBF' } },
    };
  });

  const dataRows = buildExportRows(shipments, options);
  const cargoColumn = EXPORT_COLUMNS.indexOf('Cargo (MT)') + 1;
  const sortDateColumns = EXPORT_COLUMNS.flatMap((column, index) => column.endsWith('(sort)') ? [index + 1] : []);
  dataRows.forEach((values, index) => {
    const row = worksheet.addRow(values);
    const shipment = shipments[index];
    for (let column = 1; column <= EXPORT_COLUMNS.length; column += 1) {
      const cell = row.getCell(column);
      setSolidFill(cell, getOriginColor(shipment.origin));
      cell.font = { color: { argb: 'FF000000' } };
      cell.alignment = { vertical: 'middle', wrapText: false, shrinkToFit: true };
      if (column === cargoColumn && typeof cell.value === 'number') {
        cell.numFmt = '#,##0.000';
        cell.alignment = { horizontal: 'right', vertical: 'middle', wrapText: false, shrinkToFit: true };
      }
      if (sortDateColumns.includes(column) && excelDateFromCell(values[column - 1])) {
        cell.numFmt = 'yyyy-mm-dd hh:mm';
      }
    }
    styleBorders(row, EXPORT_COLUMNS.length);
  });

  worksheet.autoFilter = { from: { row: headerRowNumber, column: 1 }, to: { row: worksheet.rowCount, column: EXPORT_COLUMNS.length } };
  worksheet.views = [{ state: 'frozen', ySplit: headerRowNumber, topLeftCell: `A${headerRowNumber + 1}` }];
  worksheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  worksheet.pageSetup.printTitlesRow = `${headerRowNumber}:${headerRowNumber}`;

  for (let column = 1; column <= EXPORT_COLUMNS.length; column += 1) {
    const header = EXPORT_COLUMNS[column - 1];
    let maxLength = header.length;
    for (let rowNumber = headerRowNumber + 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
      maxLength = Math.max(maxLength, cellText(worksheet.getCell(rowNumber, column).value).length);
    }
    worksheet.getColumn(column).width = Math.min(45, maxLength + 2);
  }
  return worksheet;
}

function setDashboardTitle(worksheet: Worksheet, title: string, row: number): void {
  worksheet.getCell(row, 1).value = title;
  worksheet.getCell(row, 1).font = { bold: true, size: 12, color: { argb: 'FF023664' } };
}

function setDashboardTableHeader(worksheet: Worksheet, row: number, labels: string[]): void {
  labels.forEach((label, index) => {
    const cell = worksheet.getCell(row, index + 1);
    cell.value = label;
    cell.font = { bold: true, color: { argb: 'FF000000' } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } } };
  });
}

function getPngDisplaySize(bytes: Uint8Array): { width: number; height: number } {
  if (bytes.length < 24) throw new Error('Chart image data is not a valid PNG.');
  const readDimension = (offset: number): number =>
    ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
  return {
    width: readDimension(16) / CHART_IMAGE_SCALE,
    height: readDimension(20) / CHART_IMAGE_SCALE,
  };
}

async function getChartImages(
  stats: ReturnType<typeof buildDashboardStats>,
  filtersText: string,
  dependencies: ExportDependencies,
): Promise<{ images: DashboardChartImages; failed: boolean }> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const provider = dependencies.chartImages === undefined
      ? import('@/components/dashboardChartImages').then(({ renderDashboardChartImages }) =>
        renderDashboardChartImages(stats, filtersText, PNG_FOOTER_NOTE))
      : typeof dependencies.chartImages === 'function'
        ? dependencies.chartImages()
        : Promise.resolve(dependencies.chartImages);
    const timedOut = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Chart image generation timed out.')), 5000);
    });
    const images = await Promise.race([provider, timedOut]);
    return { images, failed: !images.monthly || !images.origin || !images.status };
  } catch {
    return { images: {}, failed: true };
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

async function addDashboardSheet(
  workbook: Workbook,
  shipments: Shipment[],
  options: ExportOptions,
  dependencies: ExportDependencies,
): Promise<boolean> {
  const worksheet = workbook.addWorksheet('Dashboard');
  const filtersText = options.filtersText ?? buildChartFiltersText({ month: 'Semua bulan', status: 'Semua status', origin: 'Semua origin' });
  const stats = buildDashboardStats(shipments);
  worksheet.mergeCells('A1:J1');
  worksheet.getCell('A1').value = 'Dashboard Shipment';
  worksheet.getCell('A1').font = { bold: true, size: 14 };
  worksheet.mergeCells('A2:J2');
  worksheet.getCell('A2').value = `Dihitung dari ${shipments.length} shipment yang diekspor (filter: ${filtersText})`;
  const chartResult = await getChartImages(stats, filtersText, dependencies);
  if (chartResult.failed) {
    worksheet.mergeCells('A3:D3');
    worksheet.getCell('A3').value = EMPTY_CHART_NOTE;
    worksheet.getCell('A3').font = { italic: true, color: { argb: 'FF687785' } };
  }

  let nextSectionRow = 4;
  setDashboardTitle(worksheet, 'Ringkasan', nextSectionRow);
  const summaryItems: Array<[string, number, string?]> = [
    ['Total Shipment', stats.totalShipment],
    ['Total Cargo (MT)', stats.totalCargoKg / 1000, '#,##0.000'],
    ['In Progress/Active', stats.active],
    ['Complete', stats.complete],
  ];
  summaryItems.forEach(([label, value, numFmt], index) => {
    const row = nextSectionRow + index + 1;
    worksheet.getCell(row, 1).value = label;
    worksheet.getCell(row, 2).value = value;
    if (numFmt) worksheet.getCell(row, 2).numFmt = numFmt;
  });
  nextSectionRow += summaryItems.length + 3;

  const chartSectionNames = ['Monthly Shipment Volume', 'Shipment by Origin', 'Shipment by Status'];
  const chartKeys = ['monthly', 'origin', 'status'] as const;
  const monthlyStart = nextSectionRow;
  setDashboardTitle(worksheet, chartSectionNames[0], monthlyStart);
  setDashboardTableHeader(worksheet, monthlyStart + 1, ['Bulan', 'Jumlah']);
  stats.monthly.forEach((item, index) => {
    const row = worksheet.getRow(monthlyStart + index + 2);
    row.getCell(1).value = formatMonthYear(`${item.key}-01T12:00:00`);
    row.getCell(2).value = item.count;
  });
  let nextChartRow = monthlyStart + Math.max(stats.monthly.length + 3, 24);
  const originStart = nextChartRow;
  setDashboardTitle(worksheet, chartSectionNames[1], originStart);
  setDashboardTableHeader(worksheet, originStart + 1, ['Origin', 'Jumlah']);
  stats.byOrigin.forEach((item, index) => {
    const row = worksheet.getRow(originStart + index + 2);
    row.getCell(1).value = item.name;
    row.getCell(2).value = item.count;
    setSolidFill(row.getCell(1), getOriginColor(item.name));
    setSolidFill(row.getCell(2), getOriginColor(item.name));
  });
  nextChartRow = originStart + Math.max(stats.byOrigin.length + 3, 24);
  const statusStart = nextChartRow;
  setDashboardTitle(worksheet, chartSectionNames[2], statusStart);
  setDashboardTableHeader(worksheet, statusStart + 1, ['Status', 'Jumlah']);
  const orderedStatusStats = STATUSES.map((status: Status) => ({
    name: status,
    count: stats.byStatus.find((item) => item.name === status)?.count ?? 0,
  }));
  orderedStatusStats.forEach((item, index) => {
    const row = worksheet.getRow(statusStart + index + 2);
    row.getCell(1).value = item.name;
    row.getCell(2).value = item.count;
  });

  const imageIdByKey: Record<(typeof chartKeys)[number], number> = {} as Record<(typeof chartKeys)[number], number>;
  chartKeys.forEach((key) => {
    const bytes = chartResult.images[key];
    if (bytes) imageIdByKey[key] = workbook.addImage({ buffer: bytes, extension: 'png' });
  });
  const imageRows = [monthlyStart, originStart, statusStart];
  chartKeys.forEach((key, index) => {
    const imageId = imageIdByKey[key];
    if (imageId !== undefined) {
      const size = getPngDisplaySize(chartResult.images[key]!);
      worksheet.addImage(imageId, { tl: { col: 5, row: imageRows[index] - 1 }, ext: size });
    }
  });
  worksheet.getColumn(1).width = 38;
  worksheet.getColumn(2).width = 16;
  for (let column = 3; column <= 4; column += 1) worksheet.getColumn(column).width = 14;
  for (let column = 6; column <= 10; column += 1) worksheet.getColumn(column).width = 12;
  return chartResult.failed;
}

export async function buildExcelFile(
  shipments: Shipment[],
  options: ExportOptions = {},
  dependencies: ExportDependencies = {},
): Promise<{ bytes: Uint8Array; chartImagesFailed: boolean }> {
  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Coal Track';
  workbook.created = new Date();
  buildMasterSheet(workbook, shipments, options);
  const chartImagesFailed = options.includeDashboard === false
    ? false
    : await addDashboardSheet(workbook, shipments, options, dependencies);
  const buffer = await workbook.xlsx.writeBuffer();
  return { bytes: new Uint8Array(buffer), chartImagesFailed };
}

function triggerDownload(bytes: Uint8Array, filename: string, contentType: string): void {
  const exactBuffer = Uint8Array.from(bytes).buffer;
  const blob = new Blob([exactBuffer], { type: contentType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function fileDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export async function exportExcel(
  shipments: Shipment[],
  options: ExportOptions = {},
  dependencies: ExportDependencies = {},
): Promise<boolean> {
  const result = await buildExcelFile(shipments, options, dependencies);
  triggerDownload(result.bytes, `Master_Shipment_Tracking_${fileDate()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  return result.chartImagesFailed;
}

export function exportCsv(shipments: Shipment[]): void {
  const csv = buildExportCsv(shipments);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Master_Shipment_Tracking_${fileDate()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export { EMPTY_CHART_NOTE };
