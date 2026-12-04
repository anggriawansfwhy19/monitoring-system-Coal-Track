import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import seed from '@/data/seed-shipments.json';
import type { Shipment } from '@/types';
import { DocumentRow, ShipmentDetail } from './ShipmentDetail';

const shipments = seed as Shipment[];
const admin = { id: 'admin', name: 'Admin', role: 'admin' as const };

describe('imported shipment detail', () => {
  it('displays unavailable source values instead of invented details', () => {
    const markup = renderToStaticMarkup(
      <ShipmentDetail
        shipment={shipments[0]}
        user={admin}
        onBack={() => undefined}
        onContinue={() => undefined}
        onEdit={() => undefined}
        onChange={() => undefined}
        notify={() => undefined}
      />,
    );

    expect(markup).toContain('SHIPMENT DETAIL · File No belum ada');
    expect(markup).toContain('<span>File No</span><b>(belum ada)</b>');
    expect(markup).toContain('Status tidak tersedia');
    expect(markup).toContain('Data Sub Lot tidak tersedia.');
    expect(markup).toContain('Dokumen tercatat untuk shipment ini. Penyimpanan file belum terhubung; hanya informasi file yang dicatat dan isi file tidak tersimpan.');
    expect(markup).not.toContain('4000');
    expect(markup).not.toContain('cargo-variance-badge');
  });

  it('keeps the existing File No heading and summary value when one is present', () => {
    const sample = { ...shipments[0], fileNumber: 'FILE-123' };
    const markup = renderToStaticMarkup(
      <ShipmentDetail
        shipment={sample}
        user={admin}
        onBack={() => undefined}
        onContinue={() => undefined}
        onEdit={() => undefined}
        onChange={() => undefined}
        notify={() => undefined}
      />,
    );

    expect(markup).toContain('SHIPMENT DETAIL · #FILE-123');
    expect(markup).toContain('<span>File No</span><b>FILE-123</b>');
  });

  it('shows one canonical value per draft rather than the stored legacy range', () => {
    const sample = shipments.find((shipment) => shipment.finalDraftRangeStart);
    expect(sample).toBeDefined();
    const markup = renderToStaticMarkup(
      <ShipmentDetail
        shipment={sample!}
        user={admin}
        onBack={() => undefined}
        onContinue={() => undefined}
        onEdit={() => undefined}
        onChange={() => undefined}
        notify={() => undefined}
      />,
    );

    expect(markup).toContain('02 Februari 2026, 16:25 LT');
    expect(markup).not.toContain('15:55');
  });

  it('opens workbook document links and omits unavailable metadata', () => {
    const document = shipments.flatMap((shipment) => shipment.documents).find((item) => item.driveUrl);
    expect(document).toBeDefined();
    const markup = renderToStaticMarkup(<DocumentRow doc={document!} onDownload={() => undefined} />);

    expect(markup).toContain(`href="${document?.driveUrl}"`);
    expect(markup).toContain('class="file-icon" href=');
    expect(markup).toContain('target="_blank"');
    expect(markup).not.toContain('KB');
    expect(markup).not.toContain('vundefined');
  });

  it('shows the derived cargo difference, badge, and optional note for both roles', () => {
    const outside = {
      ...shipments[0],
      cargoLoadingPortKg: 10313500,
      cargoDischargePortKg: 10412700,
      cargoVarianceNote: 'Periksa timbang',
    };
    for (const user of [admin, { id: 'surveyor', name: 'Surveyor', role: 'surveyor' as const }]) {
      const markup = renderToStaticMarkup(
        <ShipmentDetail
          shipment={outside}
          user={user}
          onBack={() => undefined}
          onContinue={() => undefined}
          onEdit={() => undefined}
          onChange={() => undefined}
          notify={() => undefined}
        />,
      );

      expect(markup).toContain('+99.200 MT (0.96%)');
      expect(markup).toContain('class="cargo-variance-badge"');
      expect(markup).toContain('DP - LP = +99.200 MT (0.96%), batas 0.5%; Keterangan: Periksa timbang');
      expect(markup).toContain('Keterangan: Periksa timbang');
    }
  });

  it('keeps the informational Sub Lot sum separate from Cargo DP', () => {
    const sample = {
      ...shipments[0],
      status: 'Sampling' as const,
      cargoDischargePortKg: 7527474,
      subLots: [{ id: 'lot-1', tonnageKg: 5000000, incrementCount: 10, incrementTaken: 10, actualSampleKg: 250 }],
    };
    const markup = renderToStaticMarkup(
      <ShipmentDetail
        shipment={sample}
        user={admin}
        onBack={() => undefined}
        onContinue={() => undefined}
        onEdit={() => undefined}
        onChange={() => undefined}
        notify={() => undefined}
      />,
    );

    expect(markup).toContain('<th>Total</th><th>5,000.000</th>');
    expect(markup).not.toContain('Actual Sample');
    expect(markup).not.toContain('Selisih terhadap Cargo DP');
  });
});
