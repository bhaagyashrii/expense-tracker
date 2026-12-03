import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatTyping, formatPlain, parseRupees, type Paise } from '../lib/money';
import { addMonths, currentMonth, monthAbbr, monthLabel, monthShort, type Month } from '../lib/month';
import { colorVar } from '../lib/palette';
import { useApp } from './app-context';
import { ChevronLeft, ChevronRight } from './icons';
import { Sheet, SheetHead } from './Sheet';

export const Dot = ({ color, size }: { color: string; size?: number }) => (
  <span className="dot" style={{ background: colorVar(color), ...(size ? { width: size, height: size } : {}) }} />
);

export const CategoryTile = ({ color, small, faded }: { color: string; small?: boolean; faded?: boolean }) => (
  <span className={'icon-tile' + (small ? ' sm' : '')} style={faded ? { opacity: .6 } : undefined}><Dot color={color} /></span>
);

export function Bar({ value, tone, thin, onSoft }: { value: number; tone?: 'ok' | 'warn' | 'bad'; thin?: boolean; onSoft?: boolean }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className={'bar' + (thin ? ' thin' : '') + (onSoft ? ' on-soft' : '')}>
      <div className={tone} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** ‹ December 2026 › — shared by every tab. Tap the title to jump back to today. */
export function MonthSwitcher() {
  const { month, setMonth } = useApp();
  const isCurrent = month === currentMonth();
  return (
    <div className="month-switcher">
      <button className="round-btn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft /></button>
      <button className="title tappable" onClick={() => setMonth(currentMonth())} aria-label={isCurrent ? monthLabel(month) : `${monthLabel(month)}, go to this month`}>
        {monthLabel(month)}
      </button>
      <button className="round-btn" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight /></button>
    </div>
  );
}

export function SectionHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px', marginTop: 4 }}>
      <div className="headline">{title}</div>
      {children}
    </div>
  );
}

export function NavBar({ backLabel, onBack, right }: { backLabel: string; onBack: () => void; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 44 }}>
      <button className="link-btn" style={{ fontWeight: 400, fontSize: 17, gap: 2 }} onClick={onBack}>
        <ChevronLeft size={22} stroke={2.2} />{backLabel}
      </button>
      {right}
    </div>
  );
}

/** Text field for money: shows ₹, formats with Indian commas while typing. */
export function MoneyInput({ value, onChange, autoFocus, big = true, label }: {
  value: string; onChange: (v: string) => void; autoFocus?: boolean; big?: boolean; label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Focusing immediately can fail during the sheet animation on iOS.
    if (autoFocus) setTimeout(() => ref.current?.focus(), 50);
  }, [autoFocus]);
  return (
    <span className={'input-box' + (big ? ' money' : '')}>
      <span className="cur">₹</span>
      <input ref={ref} type="text" inputMode="decimal" aria-label={label} placeholder="0"
        value={value} onChange={(e) => onChange(formatTyping(e.target.value))} />
    </span>
  );
}

/** State helper for a money field: text + parsed paise. */
export function useMoneyField(initial?: Paise | null) {
  const [text, setText] = useState(initial ? formatPlain(initial) : '');
  const paise = parseRupees(text);
  return { text, setText, paise, valid: paise !== null && paise > 0 };
}

/** Grid of months, as in the "Apply new amount from which month?" design. */
export function MonthGrid({ months, value, onChange }: { months: Month[]; value: Month; onChange: (m: Month) => void }) {
  const cur = currentMonth();
  return (
    <div className="month-grid" role="radiogroup" aria-label="Month">
      {months.map((m) => (
        <button key={m} role="radio" aria-checked={m === value} onClick={() => onChange(m)} aria-label={monthLabel(m)}>
          <span className="m">{monthAbbr(m)}</span>
          <span className="y">{m === cur ? 'This month' : m.slice(0, 4)}</span>
        </button>
      ))}
    </div>
  );
}

/** Sheet to pick any month, paging a year at a time. */
export function MonthPickerSheet({ title, value, onPick, onClose, min }: {
  title: string; value: Month; onPick: (m: Month) => void; onClose: () => void; min?: Month;
}) {
  const [year, setYear] = useState(Number(value.slice(0, 4)));
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
  return (
    <Sheet onClose={onClose} label={title}>
      <SheetHead title={title} onClose={onClose} />
      <div className="month-switcher">
        <button className="round-btn soft" aria-label="Previous year" onClick={() => setYear(year - 1)}><ChevronLeft /></button>
        <span className="title">{year}</span>
        <button className="round-btn soft" aria-label="Next year" onClick={() => setYear(year + 1)}><ChevronRight /></button>
      </div>
      <div className="month-grid" role="radiogroup" aria-label="Month">
        {months.map((m) => (
          <button key={m} role="radio" aria-checked={m === value} disabled={!!min && m < min}
            style={min && m < min ? { opacity: .35 } : undefined}
            onClick={() => { onPick(m); onClose(); }} aria-label={monthLabel(m)}>
            <span className="m">{monthAbbr(m)}</span>
            <span className="y">{m === currentMonth() ? 'This month' : year}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export { monthShort };
