import { AlertTriangle, ChevronRight, ClipboardCheck, FileCheck2, FileText } from 'lucide-react';
import { getCargoVariance } from '@/lib/cargoVariance';
import { formatDateTime } from '@/lib/date';
import type { Shipment } from '@/types';
import { PageIntro } from '@/components/PageIntro';
import { StatusBadge } from '@/components/StatusBadge';

export function AdminQueue({ shipments, onOpen }: { shipments: Shipment[]; onOpen: (id: string) => void }) {
  const groups: Array<{ title: string; icon: typeof FileText; countLabel: string; matches: (shipment: Shipment) => boolean }> = [
    { title: 'BAST Kosong menunggu tindakan', icon: FileText, countLabel: 'shipment menunggu', matches: (shipment) => ['Discharge Selesai', 'Menunggu BAST Kosong'].includes(shipment.status) },
    { title: 'Dokumen perlu diverifikasi', icon: FileCheck2, countLabel: 'shipment menunggu', matches: (shipment) => ['Verifikasi Admin', 'Perlu Revisi'].includes(shipment.status) },
    { title: 'COA perlu diunggah', icon: ClipboardCheck, countLabel: 'shipment menunggu', matches: (shipment) => shipment.status === 'Menunggu COA' },
    {
      title: 'Selisih Cargo di Luar Batas',
      icon: AlertTriangle,
      countLabel: 'shipment di luar batas',
      matches: (shipment) => !shipment.archivedAt && shipment.status !== 'Complete' &&
        getCargoVariance(shipment.cargoLoadingPortKg, shipment.cargoDischargePortKg).state === 'outside',
    },
  ];
  return <><PageIntro title="Perlu Tindakan" description="Daftar pekerjaan yang menunggu tindakan Admin Operasional." /><div className="queue-grid">{groups.map((group) => { const Icon = group.icon; const items = shipments.filter(group.matches); return <section className="panel queue-panel" key={group.title}><div className="queue-heading"><div className="metric-icon"><Icon size={18} /></div><div><h2>{group.title}</h2><p>{items.length} {group.countLabel}</p></div><strong>{items.length}</strong></div>{items.map((shipment) => <button className="queue-item" key={shipment.id} onClick={() => onOpen(shipment.id)}><span><b>#{shipment.fileNumber}</b><small>{shipment.barge} · {shipment.origin}</small></span><StatusBadge status={shipment.status} /><ChevronRight size={16} /></button>)}{items.length === 0 && <p className="queue-empty">Tidak ada pekerjaan saat ini.</p>}</section>; })}</div><section className="panel queue-summary"><h2>Aktivitas terbaru</h2>{shipments.flatMap((s) => s.timeline.slice(-1).map((activity) => ({ ...activity, file: s.fileNumber }))).slice(-8).reverse().map((activity) => <div className="activity-row" key={`${activity.file}-${activity.id}`}><div className="activity-dot" /><div><b>#{activity.file} · {activity.action}</b><p>{activity.actor} · {formatDateTime(activity.at)}</p></div></div>)}</section></>;
}
