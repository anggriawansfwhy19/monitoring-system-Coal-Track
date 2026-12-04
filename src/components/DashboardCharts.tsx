import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PieLabelRenderProps } from 'recharts';
import { NAVY, ORANGE, PRIMARY } from '@/config/app';
import { formatCount } from '@/lib/mt';
import { formatMonthYear } from '@/lib/date';
import type { MonthlySeriesItem } from '@/lib/monthly';
import type { DashboardCount } from '@/lib/dashboardStats';
import type { Status } from '@/types';

type ChartDimensions = { width?: number; height?: number };

type MonthlyTickProps = {
  x?: number;
  y?: number;
  payload?: { value?: string };
};

type OriginTickProps = {
  x?: number;
  y?: number;
  payload?: { value?: string };
};

type PieLabelSlot = {
  side: 'left' | 'right';
  row: number;
  rowCount: number;
};

function MonthlyTick({ x = 0, y = 0, payload }: MonthlyTickProps) {
  const [month, year] = String(payload?.value ?? '').split(' ');
  return <g transform={`translate(${x},${y})`}>
    <text textAnchor="middle" fill="#506273" fontSize={12}>
      <tspan x={0}>{month}</tspan>
      <tspan x={0} dy={14}>{year}</tspan>
    </text>
  </g>;
}

function OriginTick({ x = 0, y = 0, payload }: OriginTickProps) {
  const lines = wrapPieLabel(String(payload?.value ?? ''), 200);
  const firstLineY = -((lines.length - 1) * 11) / 2;
  return <g transform={`translate(${x},${y})`}>
    <text textAnchor="end" fill="#506273" fontSize={10}>
      {lines.map((line, index) => <tspan key={index} x={-8} dy={index === 0 ? firstLineY : 11}>{line}</tspan>)}
    </text>
  </g>;
}

function wrapPieLabel(text: string, maxWidth: number): string[] {
  const maxCharacters = Math.max(8, Math.floor(maxWidth / 5.8));
  const lines: string[] = [];
  let line = '';
  text.split(' ').forEach((word) => {
    const candidate = line ? `${line} ${word}` : word;
    if (line && candidate.length > maxCharacters) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  });
  if (line) lines.push(line);
  return lines;
}

export function MonthlyShipmentChart({ data, width, height = 280 }: ChartDimensions & { data: MonthlySeriesItem[] }) {
  const chart = <BarChart width={width} height={height} data={data} margin={{ top: 20, right: 12, bottom: 4, left: 0 }}>
    <CartesianGrid vertical={false} stroke="#E5EAF0" />
    <XAxis dataKey="label" axisLine={false} tickLine={false} interval={0} tick={<MonthlyTick />} tickMargin={8} height={44} />
    <YAxis axisLine={false} tickLine={false} allowDecimals={false} domain={[0, 'dataMax + 2']} tick={{ fill: '#506273', fontSize: 12 }} />
    <Tooltip
      labelFormatter={(_label, payload) => {
        const key = payload[0]?.payload?.key;
        return typeof key === 'string' ? formatMonthYear(`${key}-01T12:00:00`) : '';
      }}
      formatter={(value) => [formatCount(Number(value)), 'Shipment']}
    />
    <Bar dataKey="count" fill={PRIMARY} radius={[3, 3, 0, 0]} isAnimationActive={false}>
      <LabelList dataKey="count" position="top" formatter={(value) => formatCount(Number(value))} />
    </Bar>
  </BarChart>;
  return width === undefined ? <ResponsiveContainer width="100%" height={height}>{chart}</ResponsiveContainer> : chart;
}

export function ShipmentByOriginChart({ data, width, height }: ChartDimensions & { data: DashboardCount[] }) {
  const chartHeight = Math.max(height ?? 320, data.length * 60);
  const chart = <BarChart width={width} height={chartHeight} data={data} layout="vertical" margin={{ top: 10, right: 34, bottom: 4, left: 0 }}>
    <CartesianGrid horizontal={false} stroke="#E5EAF0" />
    <XAxis type="number" axisLine={false} tickLine={false} allowDecimals={false} tick={{ fill: '#506273', fontSize: 12 }} />
    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} width={220} tick={<OriginTick />} />
    <Tooltip formatter={(value) => [formatCount(Number(value)), 'Shipment']} />
    <Bar dataKey="count" fill={NAVY} radius={[0, 3, 3, 0]} isAnimationActive={false}>
      <LabelList dataKey="count" position="right" formatter={(value) => formatCount(Number(value))} />
    </Bar>
  </BarChart>;
  return width === undefined ? <ResponsiveContainer width="100%" height={chartHeight}>{chart}</ResponsiveContainer> : chart;
}

export function ShipmentByStatusChart({ data, width, height = 360 }: ChartDimensions & { data: Array<DashboardCount & { name: Status }> }) {
  const statusLabelSlots = useMemo(() => {
    const total = data.reduce((sum, item) => sum + item.count, 0);
    let angle = 90;
    const sides = data.map((item) => {
      const sliceAngle = total ? (item.count / total) * (360 - data.length * 2) : 0;
      const middleAngle = angle - sliceAngle / 2;
      angle -= sliceAngle + 2;
      return Math.cos((middleAngle * Math.PI) / 180) >= 0 ? 'right' as const : 'left' as const;
    });
    const rowCounts = {
      left: sides.filter((side) => side === 'left').length,
      right: sides.filter((side) => side === 'right').length,
    };
    const nextRows = { left: 0, right: 0 };
    return sides.map((side): PieLabelSlot => ({ side, row: nextRows[side]++, rowCount: rowCounts[side] }));
  }, [data]);

  const renderStatusLabel = (props: PieLabelRenderProps) => {
    const slot = statusLabelSlots[props.index];
    if (!slot) return null;
    const chartWidth = props.cx * 2;
    const chartHeight = props.cy * 2;
    const outerRadius = Number(props.outerRadius);
    const labelX = slot.side === 'right' ? props.cx + outerRadius + 8 : props.cx - outerRadius - 8;
    const labelY = slot.rowCount === 1 ? props.cy : 18 + (chartHeight - 36) * (slot.row / (slot.rowCount - 1));
    const text = `${props.name}: ${formatCount(Number(props.value))}`;
    const lines = wrapPieLabel(text, Math.max(42, chartWidth / 2 - outerRadius - 12));
    const firstLineY = labelY - ((lines.length - 1) * 11) / 2;
    const radians = (Number(props.midAngle) * Math.PI) / 180;
    const startX = props.cx + Math.cos(radians) * (outerRadius + 1);
    const startY = props.cy - Math.sin(radians) * (outerRadius + 1);
    const lineX = labelX + (slot.side === 'right' ? -4 : 4);
    return <g key={`status-label-${props.index}`}>
      <polyline points={`${startX},${startY} ${lineX},${labelY}`} fill="none" stroke="#687785" strokeWidth={1} />
      <text x={labelX} y={firstLineY} textAnchor={slot.side === 'right' ? 'start' : 'end'} fill="#506273" fontSize={10} aria-label={text}>
        {lines.map((line, index) => <tspan key={index} x={labelX} dy={index === 0 ? 0 : 11}>{line}</tspan>)}
      </text>
    </g>;
  };

  const chart = <PieChart width={width} height={height}>
    <Pie
      data={data}
      dataKey="count"
      nameKey="name"
      innerRadius="22%"
      outerRadius="32%"
      paddingAngle={2}
      startAngle={90}
      endAngle={-270}
      label={renderStatusLabel}
      labelLine={false}
      isAnimationActive={false}
    >
      {data.map((item, index) => <Cell key={item.name} fill={[PRIMARY, NAVY, ORANGE, '#2A9D8F', '#7B8794'][index % 5]} />)}
    </Pie>
    <Tooltip formatter={(value) => [formatCount(Number(value)), 'Shipment']} />
  </PieChart>;
  return width === undefined ? <ResponsiveContainer width="100%" height={height}>{chart}</ResponsiveContainer> : chart;
}
