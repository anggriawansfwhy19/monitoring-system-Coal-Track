import { formatDate, formatDateTime } from '@/lib/date';

export function DateValue({ value, showTime }: { value: string | null; showTime: boolean }) {
  return <span className="date-value">{showTime ? formatDateTime(value) : formatDate(value)}</span>;
}
