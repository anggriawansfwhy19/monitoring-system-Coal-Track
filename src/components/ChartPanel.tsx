import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';

export function ChartPanel({ title, subtitle, children, onDownloadPng }: { title: string; subtitle: string; children: ReactNode; onDownloadPng: (svg: SVGSVGElement) => Promise<void> }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<HTMLElement | null>(null);

  const downloadPng = async (): Promise<void> => {
    const svg = panel?.querySelector<SVGSVGElement>('svg.recharts-surface');
    if (!svg) {
      setError('Grafik belum siap untuk diunduh.');
      return;
    }

    try {
      await onDownloadPng(svg);
      setError('');
      setMenuOpen(false);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'Unduhan PNG gagal.');
    }
  };

  return <section className="panel chart-panel" ref={setPanel}>
    <div className="panel-heading">
      <div><h2>{title}</h2><p>{subtitle}</p></div>
      <div className="chart-menu-wrap">
        <button className="chart-menu-button" type="button" aria-label={`Menu ${title}`} aria-expanded={menuOpen} onClick={() => { setMenuOpen((open) => !open); setError(''); }}>
          <MoreHorizontal size={18} />
        </button>
        {menuOpen && <div className="chart-menu">
          <button type="button" onClick={() => { void downloadPng(); }}>Unduh PNG</button>
          {error && <p role="alert">{error}</p>}
        </div>}
      </div>
    </div>
    {children}
  </section>;
}
