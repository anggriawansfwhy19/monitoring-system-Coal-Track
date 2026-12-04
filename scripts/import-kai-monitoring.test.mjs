import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { convertWorkbook, parseSourceDateTime } from './import-kai-monitoring.mjs';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');

describe('KAI workbook date parsing', () => {
  it('parses month names and same-day time ranges as local ISO values', () => {
    expect(parseSourceDateTime('01 April 2026, 00:05 - 00:30 LT')).toEqual({
      start: '2026-04-01T00:05',
      end: '2026-04-01T00:30',
      invalid: false,
    });
    expect(parseSourceDateTime('05 Juli 2026, 12.20 LT')).toEqual({
      start: '2026-07-05T12:20',
      end: null,
      invalid: false,
    });
  });

  it('leaves malformed source times unavailable instead of guessing', () => {
    expect(parseSourceDateTime('20 Mar 2026, 4505:30 LT')).toEqual({
      start: null,
      end: null,
      invalid: true,
    });
    expect(parseSourceDateTime('')).toEqual({ start: null, end: null, invalid: false });
  });

  it('imports only numbered rows and maps source links without fabricated metadata', () => {
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['KAI DISCHARGE PORT'],
      [],
      ['No.', 'File no', 'Nama Barge', 'Origin/Asal', 'Initial', 'Commenced Discharge', 'Completed Discharge', 'Final', 'Cargo (MT)', 'Remarks', 'COA DP'],
      ['1', '123', 'BG. TEST / TB. TEST 01', 'BSS', '01 April 2026, 00:05 - 00:30 LT', '', '', '01 April 2026, 00:05 - 00:30 LT', '7,527.474', 'SCI', 'COA_123.pdf'],
      ['Legend', '', '', '', '', '', '', '', '', '', ''],
    ]);
    worksheet.K4.l = { Target: 'https://files.example/COA_123.pdf' };
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Discharge Port KAI');

    const { shipments, warnings } = convertWorkbook(workbook);

    expect(shipments).toHaveLength(1);
    expect(shipments[0]).toMatchObject({
      id: 'kai-row-4',
      fileNumber: '123',
      barge: 'BG. TEST',
      tugboat: 'TB. TEST 01',
      origin: 'BSS (Benamakmur)',
      initialDraftStart: '2026-04-01T00:05',
      initialDraftEnd: '2026-04-01T00:30',
      finalDraftStart: '2026-04-01T00:05',
      finalDraftEnd: '2026-04-01T00:30',
      cargoDischargePortKg: 7527474,
      status: 'Status tidak tersedia',
      createdBy: 'Imported from Monitoring DP KAI 2026',
    });
    expect(shipments[0].documents).toEqual([{
      id: 'kai-row-4-COA',
      type: 'COA',
      fileName: 'COA_123.pdf',
      extension: 'pdf',
      driveUrl: 'https://files.example/COA_123.pdf',
    }]);
    expect(warnings).toEqual([]);
  });
});
