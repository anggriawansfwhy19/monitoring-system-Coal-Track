import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { ORIGIN_COLORS, ORIGINS, UNKNOWN_ORIGIN_COLOR } from '@/config/origins';
import { STATUSES } from '@/config/status';
import { buildDashboardStats } from '@/lib/dashboardStats';
import { buildExportCsv, buildExportRows, buildExcelFile, EXPORT_COLUMNS, EMPTY_CHART_NOTE, formatExportDate } from './export';
import type { Shipment } from '@/types';

const mockShipment = (overrides: Partial<Shipment> = {}): Shipment => ({
  id: 'shp-test',
  fileNumber: '1234',
  gar: 4000,
  origin: 'Indexim Coalindo',
  tugboat: 'TB. TEST',
  barge: 'BG. TEST',
  initialDraftStart: '2026-10-07T14:30:00',
  initialDraftEnd: '2026-10-07T18:00:00',
  finalDraftStart: '2026-10-09T08:00:00',
  finalDraftEnd: '2026-10-09T14:00:00',
  cargoLoadingPortKg: 10000000,
  cargoDischargePortKg: 10313046,
  commencedDischarge: '2026-10-08T06:00:00',
  completedDischarge: '2026-10-09T12:00:00',
  subLots: [],
  status: 'Complete',
  remarks: '',
  revisionNote: '',
  createdBy: 'Test',
  createdAt: '2026-10-07T10:00:00',
  updatedAt: '2026-10-07T10:00:00',
  documents: [],
  timeline: [],
  archivedAt: null,
  archivedBy: null,
  archiveReason: null,
  ...overrides,
});

async function loadWorkbook(bytes: Uint8Array): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Uint8Array.from(bytes).buffer);
  return workbook;
}

const testPng = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII='), (character) => character.charCodeAt(0));
const images = { monthly: testPng, origin: testPng, status: testPng };
const noImages = { chartImages: {} };

function findRowByTitle(worksheet: ExcelJS.Worksheet, title: string): number | undefined {
  let result: number | undefined;
  worksheet.eachRow((row, rowNumber) => {
    if (row.getCell(1).value === title) result = rowNumber;
  });
  return result;
}

function rowValues(row: ExcelJS.Row): ExcelJS.CellValue[] {
  return Array.from({ length: row.cellCount }, (_, index) => row.getCell(index + 1).value);
}

function solidFillColor(cell: ExcelJS.Cell): string | undefined {
  return cell.fill.type === 'pattern' ? cell.fill.fgColor?.argb : undefined;
}

describe('Excel export', () => {
  it('formats time, midnight, null, and date-only export values', () => {
    expect(formatExportDate('2026-06-01T23:00:00')).toBe('01 Juni 2026, 23:00 LT');
    expect(formatExportDate('2026-06-01T00:00:00')).toBe('01 Juni 2026, 00:00 LT');
    expect(formatExportDate(null)).toBe('-');
    expect(formatExportDate('2026-06-01T23:00:00', false)).toBe('01 Juni 2026');
  });

  it('writes the exact 18 headers in order and includes both sheets', async () => {
    const { bytes } = await buildExcelFile([mockShipment()], { filtersText: 'Status: Semua' }, { chartImages: images });
    const workbook = await loadWorkbook(bytes);
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(['Master Tracking', 'Dashboard']);
    expect(rowValues(workbook.getWorksheet('Master Tracking')!.getRow(7))).toEqual([...EXPORT_COLUMNS]);
    expect(EXPORT_COLUMNS).toEqual([
      'No.', 'File no', 'Nama Barge', 'Origin/Asal', 'Initial', 'Commenced Discharge',
      'Completed Discharge', 'Final', 'Cargo (MT)', 'LP', 'DP', 'COA', 'BAST TTD',
      'Status', 'Initial (sort)', 'Commenced Discharge (sort)',
      'Completed Discharge (sort)', 'Final (sort)',
    ]);
    expect(EXPORT_COLUMNS).not.toContain('Remarks');
    expect(EXPORT_COLUMNS).not.toContain('Tugboat');
  });

  it('does not add the derived variance or its note to export rows or headers', () => {
    const shipment = mockShipment({ cargoVarianceNote: 'Periksa timbang' });
    const row = buildExportRows([shipment])[0];

    expect(row).toHaveLength(EXPORT_COLUMNS.length);
    expect(row).not.toContain('Periksa timbang');
    expect(EXPORT_COLUMNS).not.toContain('Selisih');
  });

  it('combines the tugboat into Nama Barge unless the setting disables it', () => {
    expect(buildExportRows([mockShipment()])[0][2]).toBe('BG. TEST / TB. TEST');
    expect(buildExportRows([mockShipment()], { bargeIncludesTugboat: false })[0][2]).toBe('BG. TEST');
  });

  it('fills all 18 data cells using the row origin color, including unknown origins', async () => {
    const shipments = [
      ...ORIGINS.map((origin, index) => mockShipment({ id: `s${index}`, fileNumber: String(index + 1), origin })),
      mockShipment({ id: 'unknown', fileNumber: '7', origin: 'Other Terminal' }),
    ];
    const { bytes } = await buildExcelFile(shipments, { includeDashboard: false }, {});
    const sheet = (await loadWorkbook(bytes)).getWorksheet('Master Tracking');
    shipments.forEach((shipment, index) => {
      const expected = shipment.origin in ORIGIN_COLORS
        ? ORIGIN_COLORS[shipment.origin as keyof typeof ORIGIN_COLORS].fill
        : UNKNOWN_ORIGIN_COLOR;
      const row = sheet?.getRow(index + 8);
      for (let column = 1; column <= EXPORT_COLUMNS.length; column += 1) {
        expect(row && solidFillColor(row.getCell(column))).toBe(`FF${expected}`);
      }
    });
    expect(sheet?.autoFilter).toBe(`A7:R${shipments.length + 7}`);
  });

  it('writes all configured legend labels and only adds the gray legend for unknown exported origins', async () => {
    const withUnknown = await buildExcelFile([mockShipment({ origin: 'Other Terminal' })], { includeDashboard: false }, {});
    const sheetWithUnknown = (await loadWorkbook(withUnknown.bytes)).getWorksheet('Master Tracking');
    const legendCells = [4, 5].flatMap((row) => Array.from({ length: 4 }, (_, column) => sheetWithUnknown?.getCell(row, column * 4 + 1)));
    Object.values(ORIGIN_COLORS).forEach(({ legendLabel, fill }) => {
      const cell = legendCells.find((candidate) => candidate?.value === legendLabel);
      expect(cell).toBeDefined();
      expect(cell && solidFillColor(cell)).toBe(`FF${fill}`);
    });
    const unknownLabel = 'Other Terminal (warna belum ditentukan)';
    expect(legendCells.some((cell) => cell?.value === unknownLabel)).toBe(true);

    const withoutUnknown = await buildExcelFile([mockShipment()], { includeDashboard: false }, {});
    const sheetWithoutUnknown = (await loadWorkbook(withoutUnknown.bytes)).getWorksheet('Master Tracking');
    expect(sheetWithoutUnknown ? [4, 5].some((rowNumber) => rowValues(sheetWithoutUnknown.getRow(rowNumber)).includes(unknownLabel)) : false).toBe(false);
  });

  it('writes numeric and text Cargo values with required formatting', async () => {
    const numeric = await buildExcelFile([
      mockShipment(),
      mockShipment({ id: 's2', fileNumber: '2', cargoDischargePortKg: 7923730 }),
    ], { includeDashboard: false }, {});
    const numericSheet = (await loadWorkbook(numeric.bytes)).getWorksheet('Master Tracking');
    expect(numericSheet?.getCell(8, 9).value).toBe(10313.046);
    expect(numericSheet?.getCell(8, 9).numFmt).toBe('#,##0.000');
    expect(numericSheet?.getCell(9, 9).value).toBe(7923.73);
    expect(numericSheet?.getCell(9, 9).numFmt).toBe('#,##0.000');

    const text = await buildExcelFile([mockShipment()], { cargoAsText: true, includeDashboard: false }, {});
    const textCell = (await loadWorkbook(text.bytes)).getWorksheet('Master Tracking')?.getCell(8, 9);
    expect(textCell?.value).toBe('10,313.046');
  });

  it('writes month-name date text, local Date sort cells, and empty values for null dates', async () => {
    const { bytes } = await buildExcelFile([mockShipment({ commencedDischarge: null, completedDischarge: null })], { includeDashboard: false }, {});
    const sheet = (await loadWorkbook(bytes)).getWorksheet('Master Tracking');
    expect(sheet?.getCell(8, 5).value).toBe('07 Oktober 2026, 14:30 LT');
    expect(typeof sheet?.getCell(8, 5).value).toBe('string');
    expect(sheet?.getCell(8, 15).value).toBeInstanceOf(Date);
    const initialSort = sheet?.getCell(8, 15).value as Date;
    expect([initialSort.getFullYear(), initialSort.getMonth(), initialSort.getDate(), initialSort.getHours(), initialSort.getMinutes()])
      .toEqual([2026, 9, 7, 14, 30]);
    expect(sheet?.getCell(8, 15).numFmt).toBe('yyyy-mm-dd hh:mm');
    expect(sheet?.getCell(8, 16).value).toBeNull();
    expect(sheet?.getCell(8, 17).value).toBeNull();
  });

  it('writes all four date text values with one time and fits their longest value', async () => {
    const shipment = mockShipment({
      initialDraftStart: '2026-06-01T23:00:00',
      initialDraftEnd: '2026-06-02T00:30:00',
      commencedDischarge: '2026-06-01T00:00:00',
      completedDischarge: '2026-06-02T00:00:00',
      finalDraftStart: '2026-06-03T08:00:00',
      finalDraftEnd: '2026-06-30T23:59:00',
    });
    const longestDateShipment = mockShipment({ id: 'longest', initialDraftStart: '2026-09-30T23:59:00' });
    const { bytes } = await buildExcelFile([shipment, longestDateShipment], { includeDashboard: false }, {});
    const sheet = (await loadWorkbook(bytes)).getWorksheet('Master Tracking');
    const expectedText = [
      '01 Juni 2026, 23:00 LT',
      '01 Juni 2026, 00:00 LT',
      '02 Juni 2026, 00:00 LT',
      '03 Juni 2026, 08:00 LT',
    ];
    expectedText.forEach((value, index) => {
      expect(sheet?.getCell(8, index + 5).value).toBe(value);
      expect(typeof sheet?.getCell(8, index + 5).value).toBe('string');
    });
    expect(sheet?.getCell(8, 5).value).not.toContain('23:00 - 00:30');
    const longestText = '30 September 2026, 23:59 LT';
    expect(sheet?.getCell(9, 5).value).toBe(longestText);
    expect(sheet?.getColumn(5).width).toBe(longestText.length + 2);
    for (let column = 15; column <= 18; column += 1) {
      expect(sheet?.getCell(8, column).value).toBeInstanceOf(Date);
      expect(sheet?.getCell(8, column).numFmt).toBe('yyyy-mm-dd hh:mm');
    }
  });

  it('exports LP and DP documents using the latest version and uploaded date', async () => {
    const shipmentWithDocuments = mockShipment({
      documents: [
        {
          id: 'lp-old', type: 'LP_PROVISIONAL', fileName: 'lp-old.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
          uploadedBy: 'Test', uploadedAt: '2026-10-12T00:00:00', version: 3, driveUrl: 'https://drive.example/lp-old',
        },
        {
          id: 'lp-latest', type: 'LP_PROVISIONAL', fileName: 'lp-latest.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
          uploadedBy: 'Test', uploadedAt: '2026-10-13T00:00:00', version: 3, driveUrl: 'https://drive.example/lp-latest',
        },
        {
          id: 'lp-new-version', type: 'LP_PROVISIONAL', fileName: 'lp-v4.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
          uploadedBy: 'Test', uploadedAt: '2026-10-01T00:00:00', version: 4, driveUrl: 'https://drive.example/lp-v4',
        },
        {
          id: 'dp', type: 'DP_PROVISIONAL', fileName: 'dp.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
          uploadedBy: 'Test', uploadedAt: '2026-10-10T00:00:00', version: 1, driveUrl: 'https://drive.example/dp',
        },
      ],
    });
    const withoutDocuments = mockShipment({ id: 'without-documents', fileNumber: '5678' });
    const { bytes } = await buildExcelFile([shipmentWithDocuments, withoutDocuments], { includeDashboard: false }, {});
    const sheet = (await loadWorkbook(bytes)).getWorksheet('Master Tracking');

    expect(sheet?.getCell(8, 10).value).toEqual(expect.objectContaining({ text: 'lp-v4.pdf (+2)', hyperlink: 'https://drive.example/lp-v4' }));
    expect(sheet?.getCell(8, 11).value).toEqual(expect.objectContaining({ text: 'dp.pdf', hyperlink: 'https://drive.example/dp' }));
    expect(sheet?.getColumn(10).width).toBe('lp-v4.pdf (+2)'.length + 2);
    expect(sheet?.getCell(8, 12).value).toBe('-');
    expect(sheet?.getCell(9, 10).value).toBe('-');
    expect(sheet?.getCell(9, 11).value).toBe('-');
  });

  it('numbers rows in exported order and preserves document hyperlinks', async () => {
    const shipments = [
      mockShipment({ id: 's1', fileNumber: '' }),
      mockShipment({
        id: 's2',
        fileNumber: '5678',
        documents: [{
          id: 'doc1', type: 'COA', fileName: 'coa.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
          uploadedBy: 'Test', uploadedAt: '2026-10-10T00:00:00', version: 1, driveUrl: 'https://drive.example/coa',
        }],
      }),
    ];
    const { bytes } = await buildExcelFile(shipments, { includeDashboard: false }, {});
    const sheet = (await loadWorkbook(bytes)).getWorksheet('Master Tracking');
    expect(sheet?.getCell(8, 1).value).toBe(1);
    expect(sheet?.getCell(9, 1).value).toBe(2);
    expect(sheet?.getCell(8, 2).value).toBe('-');
    expect(sheet?.getCell(9, 12).value).toEqual(expect.objectContaining({ text: 'coa.pdf', hyperlink: 'https://drive.example/coa' }));
  });

  it('uses shared dashboard statistics, chronological monthly rows, and provided chart images', async () => {
    const shipments = [
      mockShipment({ id: 'jan', initialDraftStart: '2027-01-03T08:00:00', status: 'Complete' }),
      mockShipment({ id: 'nov', initialDraftStart: '2026-11-03T08:00:00', status: 'Sampling', origin: 'Kelanis', cargoVarianceNote: 'Periksa timbang' }),
    ];
    const { bytes } = await buildExcelFile(shipments, {}, { chartImages: images });
    const workbook = await loadWorkbook(bytes);
    const dashboard = workbook.getWorksheet('Dashboard');
    const stats = buildDashboardStats(shipments);
    expect(dashboard?.getCell(5, 2).value).toBe(stats.totalShipment);
    expect(dashboard?.getCell(6, 2).value).toBe(stats.totalCargoKg / 1000);
    expect(dashboard?.getCell(7, 2).value).toBe(stats.active);
    expect(dashboard?.getCell(8, 2).value).toBe(stats.complete);
    expect(dashboard?.getCell(6, 2).numFmt).toBe('#,##0.000');
    expect(dashboard?.getCell(2, 1).value).toContain('Dihitung dari 2 shipment yang diekspor');
    const monthlyTitleRow = dashboard && findRowByTitle(dashboard, 'Monthly Shipment Volume');
    expect(monthlyTitleRow).toBeDefined();
    expect(dashboard?.getCell(monthlyTitleRow! + 2, 1).value).toBe('November 2026');
    expect(dashboard?.getCell(monthlyTitleRow! + 3, 1).value).toBe('Desember 2026');
    expect(dashboard?.getCell(monthlyTitleRow! + 3, 2).value).toBe(0);
    expect(dashboard?.getCell(monthlyTitleRow! + 4, 1).value).toBe('Januari 2027');
    expect(dashboard?.getImages()).toHaveLength(3);
    const originTitleRow = findRowByTitle(dashboard!, 'Shipment by Origin')!;
    expect(dashboard?.getCell(originTitleRow + 2, 1).value).toBe(stats.byOrigin[0].name);
    expect(dashboard?.getCell(originTitleRow + 2, 2).value).toBe(stats.byOrigin[0].count);
    const statusTitleRow = findRowByTitle(dashboard!, 'Shipment by Status')!;
    expect(dashboard?.getCell(statusTitleRow + 2, 1).value).toBe(STATUSES[0]);
    expect(dashboard?.getCell(statusTitleRow + 2, 2).value).toBe(stats.byStatus[0].count);
  });

  it('keeps the Dashboard sheet valid with a warning and no images when rendering fails', async () => {
    const { bytes, chartImagesFailed } = await buildExcelFile([mockShipment()], {}, noImages);
    const dashboard = (await loadWorkbook(bytes)).getWorksheet('Dashboard');
    expect(chartImagesFailed).toBe(true);
    expect(dashboard?.getCell(3, 1).value).toBe(EMPTY_CHART_NOTE);
    expect(dashboard?.getImages()).toHaveLength(0);
  });

  it('produces a valid empty workbook with legend and header', async () => {
    const { bytes } = await buildExcelFile([], { includeDashboard: false }, {});
    const workbook = await loadWorkbook(bytes);
    const sheet = workbook.getWorksheet('Master Tracking');
    expect(sheet && rowValues(sheet.getRow(7))).toEqual([...EXPORT_COLUMNS]);
    expect(sheet?.rowCount).toBe(7);
    expect(Object.values(ORIGIN_COLORS).every(({ legendLabel }) => [4, 5].some((row) => sheet && rowValues(sheet.getRow(row)).includes(legendLabel)))).toBe(true);
  });
});

describe('CSV export', () => {
  it('uses the 18 columns, quoted Cargo text, date-sort text, and a UTF-8 BOM', () => {
    const shipment = mockShipment({
      initialDraftStart: '2026-06-01T23:00:00',
      commencedDischarge: '2026-06-01T00:00:00',
      completedDischarge: '2026-06-02T00:00:00',
      finalDraftStart: '2026-06-03T08:00:00',
      finalDraftEnd: '2026-06-03T14:15:00',
      documents: [
        {
          id: 'lp', type: 'LP_PROVISIONAL', fileName: 'lp.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
          uploadedBy: 'Test', uploadedAt: '2026-10-10T00:00:00', version: 1,
        },
        {
          id: 'dp', type: 'DP_PROVISIONAL', fileName: 'dp.pdf', extension: 'pdf', size: 1, mimeType: 'application/pdf',
          uploadedBy: 'Test', uploadedAt: '2026-10-10T00:00:00', version: 1,
        },
      ],
    });
    const csv = buildExportCsv([shipment]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.slice(1).split('\r\n')[0].split(',')).toEqual(EXPORT_COLUMNS.map((header) => `"${header}"`));
    expect(csv).toContain('"10,313.046"');
    expect(csv).toContain('"lp.pdf"');
    expect(csv).toContain('"dp.pdf"');
    expect(csv).toContain('"01 Juni 2026, 23:00 LT"');
    expect(csv).toContain('"01 Juni 2026, 00:00 LT"');
    expect(csv).toContain('"02 Juni 2026, 00:00 LT"');
    expect(csv).toContain('"03 Juni 2026, 08:00 LT"');
    expect(csv).toContain('"2026-06-01 23:00"');
    expect(csv).not.toContain('"Remarks"');
    expect(csv).not.toContain('"Tugboat"');
  });
});
