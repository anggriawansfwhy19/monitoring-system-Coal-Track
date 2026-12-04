import { useEffect, useRef, useState } from 'react';
import { formatDateTime } from '@/lib/date';

type DateTimeFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  withTime?: boolean;
  previewFormat?: (iso: string) => string;
};

function splitValue(value: string): { date: string; time: string } {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/.exec(value);
  return match ? { date: match[1], time: match[2] ?? '' } : { date: '', time: '' };
}

export function DateTimeField({ label, value, onChange, withTime = true }: DateTimeFieldProps) {
  const initial = splitValue(value);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(withTime ? initial.time : '');
  const lastEmittedValue = useRef(value);
  const required = label.trim().endsWith('*');
  const dateError = withTime && required && !date && Boolean(time);
  const timeError = withTime && required && Boolean(date) && !time;
  const combinedValue = date && (!withTime || time)
    ? `${date}T${withTime ? time : '00:00'}`
    : '';

  useEffect(() => {
    if (value === lastEmittedValue.current) return;
    const next = splitValue(value);
    setDate(next.date);
    setTime(withTime ? next.time : '');
    lastEmittedValue.current = value;
  }, [value, withTime]);

  const emit = (nextDate: string, nextTime: string): void => {
    const nextValue = nextDate && (!withTime || nextTime)
      ? `${nextDate}T${withTime ? nextTime : '00:00'}`
      : '';
    lastEmittedValue.current = nextValue;
    onChange(nextValue);
  };

  const preview = combinedValue ? formatDateTime(combinedValue) : '';

  return <div className="input-label">
    <span>{label}</span>
    <div className={`dt-row${withTime ? '' : ' date-only'}`}>
      <input
        type="date"
        value={date}
        min="2020-01-01"
        max="2099-12-31"
        aria-label="Tanggal"
        aria-invalid={dateError || undefined}
        onChange={(event) => {
          setDate(event.target.value);
          emit(event.target.value, time);
        }}
      />
      {withTime && <input
        type="time"
        step="60"
        value={time}
        aria-label="Jam"
        aria-invalid={timeError || undefined}
        onChange={(event) => {
          setTime(event.target.value);
          emit(date, event.target.value);
        }}
      />}
    </div>
    {preview && <small className="input-preview">= {preview}</small>}
    {dateError && <small className="input-error">Tanggal wajib diisi</small>}
    {timeError && <small className="input-error">Jam wajib diisi</small>}
  </div>;
}
