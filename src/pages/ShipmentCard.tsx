import { ChevronRight } from 'lucide-react';
import { RESUME_STEP_BY_STATUS } from '@/config/status';
import { SHOW_TIME_IN_TABLES } from '@/config/app';
import { formatMT } from '@/lib/mt';
import type { Shipment } from '@/types';
import { StatusBadge } from '@/components/StatusBadge';
import { DateValue } from '@/components/DateValue';

export function ShipmentCard({ shipment, onClick, onContinue }: { shipment: Shipment; onClick: () => void; onContinue: () => void }) {
  const resumeStep = RESUME_STEP_BY_STATUS[shipment.status];
  return <article className="shipment-card"><button type="button" className="shipment-card-open" onClick={onClick}><div className="card-top"><span className="file-no">#{shipment.fileNumber || '-'}</span><StatusBadge status={shipment.status} /></div><h3>{shipment.barge}</h3><p>{shipment.origin}</p><div className="card-meta"><span>Initial <DateValue value={shipment.initialDraftStart} showTime={SHOW_TIME_IN_TABLES} /></span><span>{shipment.cargoDischargePortKg ? `${formatMT(shipment.cargoDischargePortKg)} MT` : 'Cargo belum diisi'}</span></div><div className="card-bottom"><span>{shipment.tugboat || '-'}</span><ChevronRight size={16} /></div></button>{resumeStep !== undefined && <div className="shipment-resume"><p>Belum selesai · Langkah {resumeStep} dari 5</p><button type="button" className="button secondary small" onClick={onContinue}>Lanjutkan pengisian</button></div>}</article>;
}
