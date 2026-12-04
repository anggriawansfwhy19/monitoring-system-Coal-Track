import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DateValue } from './DateValue';

describe('DateValue', () => {
  it('renders the date and time together on one line', () => {
    expect(renderToStaticMarkup(<DateValue value="2026-06-01T23:00:00" showTime />))
      .toBe('<span class="date-value">01 Juni 2026, 23:00 LT</span>');
  });

  it('renders midnight as 00:00 and null as a dash', () => {
    expect(renderToStaticMarkup(<DateValue value="2026-06-01T00:00:00" showTime />))
      .toBe('<span class="date-value">01 Juni 2026, 00:00 LT</span>');
    expect(renderToStaticMarkup(<DateValue value={null} showTime />))
      .toBe('<span class="date-value">-</span>');
  });

  it('renders date-only text when time display is disabled', () => {
    expect(renderToStaticMarkup(<DateValue value="2026-06-01T23:00:00" showTime={false} />))
      .toBe('<span class="date-value">01 Juni 2026</span>');
  });
});
