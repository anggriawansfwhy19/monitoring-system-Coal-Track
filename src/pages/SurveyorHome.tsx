import { useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { Shipment } from '@/types';
import { EmptyState } from '@/components/EmptyState';
import { PageIntro } from '@/components/PageIntro';
import { ShipmentCard } from '@/pages/ShipmentCard';

export function SurveyorHome({ shipments, onOpen, onNew, onContinue }: { shipments: Shipment[]; onOpen: (id: string) => void; onNew: () => void; onContinue: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const filtered = shipments.filter((shipment) => `${shipment.fileNumber} ${shipment.barge} ${shipment.origin}`.toLowerCase().includes(query.toLowerCase()));
  return <><PageIntro title="Shipment Saya" description="Pantau dan lengkapi laporan shipment Anda." action={<button className="button primary" onClick={onNew}><Plus size={17} /> Shipment Baru</button>} /><section className="toolbar"><div className="search-box"><Search size={17} /><input placeholder="Cari file no, barge, atau origin" value={query} onChange={(event) => setQuery(event.target.value)} /></div><div className="result-label">{filtered.length} shipment</div></section><div className="shipment-grid">{filtered.slice(0, 20).map((shipment) => <ShipmentCard key={shipment.id} shipment={shipment} onClick={() => onOpen(shipment.id)} onContinue={() => onContinue(shipment.id)} />)}</div>{filtered.length === 0 && <EmptyState title="Belum ada shipment" text="Shipment yang Anda daftarkan akan tampil di sini." action={<button className="button primary" onClick={onNew}>Buat shipment pertama</button>} />}{filtered.length > 20 && <p className="list-note">Menampilkan 20 shipment terbaru dari {filtered.length} shipment.</p>}</>;
}
