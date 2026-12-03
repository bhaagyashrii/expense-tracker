import { addMonths, monthLabel } from '../lib/month';
import type { ScreenProps } from './types';

export default function MonthSwitcher({ month, setMonth }: ScreenProps) {
  return (
    <div className="month-switcher">
      <button aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>‹</button>
      <span>{monthLabel(month)}</span>
      <button aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}>›</button>
    </div>
  );
}
