import { useMemo, useState } from 'react';
import { Activity, BarChart3, Check, Ship } from 'lucide-react';
import { PNG_FOOTER_NOTE } from '@/config/app';
import { STATUSES } from '@/config/status';
import { formatCount, formatMT } from '@/lib/mt';
import { formatMonthYear } from '@/lib/date';
import { buildChartFilename, buildChartFiltersText, downloadChartPng } from '@/lib/chartImage';
import { buildDashboardStats } from '@/lib/dashboardStats';
import type { Shipment } from '@/types';
import { ChartPanel } from '@/components/ChartPanel';
import { Metric } from '@/components/Metric';
import { PageIntro } from '@/components/PageIntro';
import { ShipmentByOriginChart, ShipmentByStatusChart, MonthlyShipmentChart } from '@/components/DashboardCharts';

export function Dashboard({ shipments }: { shipments: Shipment[] }) {
  const [month, setMonth] = useState('Semua bulan');
  const [status, setStatus] = useState('Semua status');
  const monthOptions = useMemo(() => {
    const values = new Set(shipments.map((shipment) => formatMonthYear(shipment.initialDraftStart)).filter((value) => value !== '-'));
    return Array.from(values).sort();
  }, [shipments]);
  const stats = useMemo(() => buildDashboardStats(shipments, { month, status }), [shipments, month, status]);
  const visibleStatuses = stats.byStatus.filter((item) => item.count > 0);
  const filtersText = buildChartFiltersText({ month, status, origin: 'Semua' });

  const downloadChart = (title: string, subtitle: string, slug: string) => (svg: SVGSVGElement): Promise<void> =>
    downloadChartPng({
      svg,
      title,
      subtitle,
      filtersText,
      footerNote: PNG_FOOTER_NOTE,
      filename: buildChartFilename(slug),
    });

  return <>
    <PageIntro title="Dashboard Monitoring" description="Ringkasan performa shipment coal secara real-time." action={<div className="filter-row">
      <select value={month} onChange={(event) => setMonth(event.target.value)}><option>Semua bulan</option>{monthOptions.map((item) => <option key={item}>{item}</option>)}</select>
      <select value={status} onChange={(event) => setStatus(event.target.value)}><option>Semua status</option>{STATUSES.map((item) => <option key={item}>{item}</option>)}</select>
    </div>} />
    <div className="metric-grid">
      <Metric label="Total Shipment" value={formatCount(stats.totalShipment)} helper="seluruh periode aktif" icon={<Ship size={19} />} />
      <Metric label="Total Cargo (MT)" value={formatMT(stats.totalCargoKg)} helper="Cargo Discharge Port" icon={<BarChart3 size={19} />} />
      <Metric label="In Progress / Active" value={formatCount(stats.active)} helper="perlu tindak lanjut" icon={<Activity size={19} />} accent="amber" />
      <Metric label="Complete" value={formatCount(stats.complete)} helper="sudah terverifikasi" icon={<Check size={19} />} accent="green" />
    </div>
    <div className="dashboard-grid">
      <ChartPanel title="Monthly Shipment Volume" subtitle="Berdasarkan tanggal Initial" onDownloadPng={downloadChart('Monthly Shipment Volume', 'Berdasarkan tanggal Initial', 'monthly-shipment-volume')}>
        <MonthlyShipmentChart data={stats.monthly} />
      </ChartPanel>
      <ChartPanel title="Shipment by Origin" subtitle="Distribusi origin" onDownloadPng={downloadChart('Shipment by Origin', 'Distribusi origin', 'shipment-by-origin')}>
        <ShipmentByOriginChart data={stats.byOrigin} />
      </ChartPanel>
      <ChartPanel title="Shipment by Status" subtitle="Status seluruh shipment" onDownloadPng={downloadChart('Shipment by Status', 'Status seluruh shipment', 'shipment-by-status')}>
        <ShipmentByStatusChart data={visibleStatuses} />
      </ChartPanel>
    </div>
  </>;
}
