import type { ReactNode } from 'react';

export function PageIntro({ title, description, action }: { title: string; description: string; action?: ReactNode }) { return <div className="page-intro"><div><p className="eyebrow">OPERASIONAL</p><h1>{title}</h1><p className="muted">{description}</p></div>{action}</div>; }
