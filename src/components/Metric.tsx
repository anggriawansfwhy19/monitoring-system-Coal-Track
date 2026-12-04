import type { ReactNode } from 'react';

export function Metric({ label, value, helper, icon, accent = '' }: { label: string; value: string; helper: string; icon: ReactNode; accent?: string }) { return <div className={`metric-card ${accent}`}><div className="metric-icon">{icon}</div><p>{label}</p><strong>{value}</strong><span>{helper}</span></div>; }
