import { STATUS_COLORS } from '@/config/status';
import type { Status } from '@/types';

const titleStatus = (status: Status): string => status;
const statusTone = (status: Status): string => STATUS_COLORS[status];

export function StatusBadge({ status }: { status: Status }) { return <span className={`status-badge ${statusTone(status)}`}>{titleStatus(status)}</span>; }
