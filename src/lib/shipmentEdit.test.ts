import { describe, expect, it } from 'vitest';
import { validateShipmentEdit } from './shipmentEdit';

const validEdit = {
  fileNumber: '1234',
  initialStart: '2026-10-07T08:00',
  finalStart: '2026-10-09T08:00',
  cargoLP: '10,000.000',
  cargoDP: '9,004.440',
  commenced: '2026-10-08T06:00',
  completed: '2026-10-09T12:00',
  lots: [{ id: 'lot-1', tonnageKg: 1000, incrementCount: 10, incrementTaken: 10, actualSampleKg: 250 }],
};

describe('validateShipmentEdit', () => {
  it('rejects invalid MT formatting when editing cargo', () => {
    expect(validateShipmentEdit({ ...validEdit, cargoDP: '10.313,046' }).error).toContain('Format salah');
  });

  it('rejects Completed Discharge that is not after Commenced Discharge', () => {
    expect(validateShipmentEdit({ ...validEdit, completed: '2026-10-08T05:59' }).error).toContain('Completed Discharged');
  });

  it('rejects increment taken above the available increment count', () => {
    expect(validateShipmentEdit({
      ...validEdit,
      lots: [{ ...validEdit.lots[0], incrementTaken: 11 }],
    }).error).toContain('melebihi');
  });

  it('allows imported rows to retain source fields that are unavailable', () => {
    const result = validateShipmentEdit({
      ...validEdit,
      fileNumber: '',
      initialStart: '',
      finalStart: '',
      cargoLP: '',
      cargoDP: '',
      commenced: '',
      completed: '',
      allowIncompleteData: true,
    });
    expect(result.error).toBeNull();
  });
});
