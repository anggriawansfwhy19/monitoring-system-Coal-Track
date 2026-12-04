import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { renderChartToPngBytes } from '@/lib/chartImage';
import type { DashboardStats } from '@/lib/dashboardStats';
import { MonthlyShipmentChart, ShipmentByOriginChart, ShipmentByStatusChart } from '@/components/DashboardCharts';

export type DashboardChartName = 'monthly' | 'origin' | 'status';
export type DashboardChartImages = Partial<Record<DashboardChartName, Uint8Array>>;

export async function renderDashboardChartImages(stats: DashboardStats, filtersText: string, footerNote: string): Promise<DashboardChartImages> {
  const stage = document.createElement('div');
  stage.style.position = 'fixed';
  stage.style.left = '-10000px';
  stage.style.top = '0';
  stage.style.width = '640px';
  stage.style.height = '980px';
  stage.style.background = '#fff';
  document.body.appendChild(stage);

  const root = createRoot(stage);
  try {
    flushSync(() => {
      root.render(createElement('div', { style: { width: 640, background: '#fff' } },
        createElement(MonthlyShipmentChart, { data: stats.monthly, width: 640, height: 320 }),
        createElement(ShipmentByOriginChart, { data: stats.byOrigin, width: 640, height: 320 }),
        createElement(ShipmentByStatusChart, { data: stats.byStatus.filter((item) => item.count > 0), width: 640, height: 320 }),
      ));
    });

    await document.fonts.ready;
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const svgs = Array.from(stage.querySelectorAll<SVGSVGElement>('svg.recharts-surface'));
    if (svgs.length !== 3) throw new Error('Dashboard charts are not ready for export.');
    const keys: DashboardChartName[] = ['monthly', 'origin', 'status'];
    const images: DashboardChartImages = {};
    for (let index = 0; index < keys.length; index += 1) {
      images[keys[index]] = await renderChartToPngBytes({
        svg: svgs[index],
        title: ['Monthly Shipment Volume', 'Shipment by Origin', 'Shipment by Status'][index],
        subtitle: 'Dashboard',
        filtersText,
        footerNote,
        filename: `${keys[index]}.png`,
        scale: 2,
      });
    }
    return images;
  } finally {
    root.unmount();
    stage.remove();
  }
}
