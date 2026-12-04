import { Archive } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) { return <div className="empty-state"><Archive size={25} /><h3>{title}</h3><p>{text}</p>{action}</div>; }
