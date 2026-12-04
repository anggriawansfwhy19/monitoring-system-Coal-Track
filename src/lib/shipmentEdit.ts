import { parseMT } from '@/lib/mt';
import type { SubLot } from '@/types';

export interface ShipmentEditValidationInput {
  fileNumber: string;
  initialStart: string;
  finalStart: string;
  cargoLP: string;
  cargoDP: string;
  commenced: string;
  completed: string;
  lots: SubLot[];
  lotMTValues?: string[];
  allowIncompleteData?: boolean;
}

export interface ShipmentEditValidation {
  error: string | null;
}

export function validateShipmentEdit(input: ShipmentEditValidationInput): ShipmentEditValidation {
  if (!input.allowIncompleteData && (!input.fileNumber.trim() || !input.initialStart)) {
    return { error: 'File no dan waktu Initial Draft wajib diisi.' };
  }

  const cargoLP = input.cargoLP.trim() ? parseMT(input.cargoLP) : null;
  const cargoDP = input.cargoDP.trim() ? parseMT(input.cargoDP) : null;
  const lotMTResults = (input.lotMTValues ?? []).map((value) => value.trim() ? parseMT(value) : { kg: null, error: 'Cargo wajib diisi.' });
  if (cargoLP?.error || cargoDP?.error || lotMTResults.some((result) => result.error)) {
    return { error: cargoLP?.error ?? cargoDP?.error ?? lotMTResults.find((result) => result.error)?.error ?? null };
  }

  const finalFields = [input.finalStart, input.cargoLP, input.cargoDP];
  if (!input.allowIncompleteData && finalFields.some((value) => value.trim())) {
    if (finalFields.some((value) => !value.trim()) || !cargoLP?.kg || !cargoDP?.kg) {
      return { error: 'Final Draft serta Cargo LP dan DP wajib diisi.' };
    }
  }
  if (!input.allowIncompleteData && Boolean(input.commenced) !== Boolean(input.completed)) {
    return { error: 'Commenced Discharged dan Completed Discharged harus diisi bersama.' };
  }
  if (input.commenced && input.completed && Date.parse(input.completed) <= Date.parse(input.commenced)) {
    return { error: 'Completed Discharged harus setelah Commenced Discharged.' };
  }
  if (input.lots.some((lot) => !Number.isFinite(lot.incrementCount) || !Number.isFinite(lot.incrementTaken) || lot.incrementCount < 0 || lot.incrementTaken < 0 || lot.incrementTaken > lot.incrementCount)) {
    return { error: 'Increment diambil tidak boleh melebihi jumlah increment.' };
  }

  return { error: null };
}
