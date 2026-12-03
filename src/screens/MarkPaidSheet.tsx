import { useState } from 'react';
import type { FixedExpense } from '../db';
import { markPaid } from '../data/actions';
import { formatINR, type Paise } from '../lib/money';
import { currentMonth, dateFieldLabel, dayMonth, dueDate, monthName, monthOf, todayISO, type Month } from '../lib/month';
import { useApp } from '../ui/app-context';
import { MoneyInput, useMoneyField } from '../ui/common';
import { Sheet, SheetHead } from '../ui/Sheet';

/** "Mark Electricity as paid" — confirm or adjust this month's amount and date. */
export default function MarkPaidSheet({ fixed, month, scheduled, onClose }: {
  fixed: FixedExpense; month: Month; scheduled: Paise; onClose: () => void;
}) {
  const { toast } = useApp();
  const amount = useMoneyField(scheduled);
  const due = dueDate(month, fixed.dueDay);
  // Default date: today if it's this month, otherwise the due date of that month.
  const [paidOn, setPaidOn] = useState(monthOf(todayISO()) === month ? todayISO() : due);
  const overdue = month <= currentMonth() && due < todayISO();

  const save = async () => {
    if (!amount.valid) return;
    await markPaid(fixed.id, month, amount.paise!, paidOn);
    onClose();
    toast(`${fixed.name} marked as paid`);
  };

  return (
    <Sheet onClose={onClose} label={`Mark ${fixed.name} as paid`}>
      <SheetHead title={`Mark ${fixed.name} as paid`} onClose={onClose}
        sub={`${overdue ? 'Was due' : 'Due'} ${dayMonth(due)}`} subClass={overdue ? 'bad' : ''} />
      <label className="field">
        <span className="field-label">Amount for {monthName(month)}</span>
        <MoneyInput label="Amount" value={amount.text} onChange={amount.setText} />
        <span className="field-hint">
          {amount.paise !== null && amount.paise !== scheduled
            ? `Only this month changes. Default stays ${formatINR(scheduled)}.`
            : 'Change it if this month’s bill was different.'}
        </span>
      </label>
      <label className="row date-row" style={{ height: 52, borderRadius: 16, background: 'var(--surface2)', padding: '0 14px' }}>
        <span className="grow">Paid on</span>
        <span className="accent" style={{ fontWeight: 500 }}>{dateFieldLabel(paidOn)}</span>
        <input type="date" value={paidOn} aria-label="Paid on" onChange={(e) => e.target.value && setPaidOn(e.target.value)} />
      </label>
      <button className="btn ok" disabled={!amount.valid} onClick={save}>Mark as paid</button>
    </Sheet>
  );
}
