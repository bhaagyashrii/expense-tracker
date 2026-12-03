import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, amountForMonth, type FixedExpense } from '../db';
import { addFixed, stopFixed, updateFixed } from '../data/actions';
import { formatINR, formatPlain, formatTyping, parseRupees } from '../lib/money';
import { addMonths, currentMonth, monthLabel, monthShort, ordinal, type Month } from '../lib/month';
import { useApp } from '../ui/app-context';
import { MonthGrid, MonthPickerSheet } from '../ui/common';
import { ChevronRight } from '../ui/icons';
import { Sheet, SheetHead } from '../ui/Sheet';

/** Add a new fixed expense, or edit an existing one (id given). */
export default function FixedEdit({ id }: { id?: string }) {
  // undefined = still loading, null = new expense or not found
  const existing = useLiveQuery(async () => (id ? (await db.fixedExpenses.get(id)) ?? null : null), [id]);
  if (id && existing === undefined) return <div className="screen no-tabs" />;
  return <Form existing={existing ?? undefined} />;
}

function Form({ existing }: { existing?: FixedExpense }) {
  const { back, toast, confirm, setTab, month: viewedMonth } = useApp();
  const cur = currentMonth();
  const currentAmount = existing ? amountForMonth(existing.amounts, cur) : 0;

  const [name, setName] = useState(existing?.name ?? '');
  const [amountText, setAmountText] = useState(existing ? formatPlain(currentAmount) : '');
  const [dueDay, setDueDay] = useState(existing?.dueDay ?? 1);
  const [startMonth, setStartMonth] = useState<Month>(existing?.startMonth ?? (viewedMonth < cur ? viewedMonth : cur));
  const [endMonth, setEndMonth] = useState<Month | undefined>(existing?.endMonth);
  const [picker, setPicker] = useState<'day' | 'start' | 'end' | 'apply' | null>(null);

  const amount = parseRupees(amountText);
  const valid = name.trim().length > 0 && amount !== null && amount > 0 && (!endMonth || endMonth >= startMonth);

  useEffect(() => { if (endMonth && endMonth < startMonth) setEndMonth(startMonth); }, [startMonth, endMonth]);

  const input = () => ({ name: name.trim(), amount: amount!, dueDay, startMonth, endMonth });

  const save = async (applyFrom?: Month) => {
    if (!valid) return;
    if (!existing) {
      await addFixed(input());
      toast(`${name.trim()} added`);
      return back();
    }
    if (amount !== currentAmount && !applyFrom) return setPicker('apply');
    await updateFixed(existing.id, input(), applyFrom ?? cur);
    toast('Changes saved');
    back();
  };

  const stop = async () => {
    if (!existing) return;
    const ok = await confirm({
      title: `Stop ${existing.name}?`,
      message: 'It won’t appear from next month. Past payments stay in your history.',
      confirm: 'Stop expense', destructive: true,
    });
    if (!ok) return;
    await stopFixed(existing.id);
    toast(`${existing.name} stopped`);
    setTab('fixed');
  };

  return (
    <div className="screen no-tabs" style={{ gap: 18, minHeight: '100dvh' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 44 }}>
        <button className="link-btn" style={{ fontWeight: 400, fontSize: 17, width: 64 }} onClick={back}>Cancel</button>
        <div style={{ fontSize: 17, fontWeight: 600 }}>{existing ? 'Edit fixed expense' : 'New fixed expense'}</div>
        <span style={{ width: 64 }} />
      </div>

      <div className="group">
        <div className="section-label">Details</div>
        <div className="list">
          <label className="form-row">
            <span className="label">Name</span>
            <input className="inline-input" type="text" value={name} placeholder="e.g. Rent" maxLength={40} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="form-row">
            <span className="label">Amount</span>
            <span style={{ flex: 1, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 4 }}>
              <span className="faint" style={{ fontSize: 17 }}>₹</span>
              <input className="inline-input" style={{ fontWeight: 600, maxWidth: 140 }} type="text" inputMode="decimal" placeholder="0"
                value={amountText} onChange={(e) => setAmountText(formatTyping(e.target.value))} />
            </span>
          </label>
          <button className="row" onClick={() => setPicker('day')}>
            <span className="label muted" style={{ width: 96 }}>Due day</span>
            <span className="grow value" style={{ textAlign: 'right' }}>{ordinal(dueDay)} of every month</span>
            <ChevronRight size={16} className="chev" />
          </button>
        </div>
      </div>

      <div className="group">
        <div className="section-label">Active period</div>
        <div className="list">
          <button className="row" onClick={() => setPicker('start')}>
            <span className="grow muted">Start month</span>
            <span className="value">{monthLabel(startMonth)}</span>
            <ChevronRight size={16} className="chev" />
          </button>
          <div style={{ padding: '12px 16px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span className="muted" style={{ fontSize: 16 }}>End month</span>
            <div className="segmented" role="radiogroup" aria-label="End month">
              <button role="radio" aria-checked={!endMonth} onClick={() => setEndMonth(undefined)}>Ongoing</button>
              <button role="radio" aria-checked={!!endMonth} onClick={() => { if (!endMonth) setEndMonth(addMonths(startMonth < cur ? cur : startMonth, 11)); setPicker('end'); }}>
                {endMonth ? `Ends ${monthShort(endMonth)}` : 'Ends on…'}
              </button>
            </div>
            <span className="faint" style={{ fontSize: 14 }}>Use “Ends on” for EMIs — pick the last instalment month.</span>
          </div>
        </div>
      </div>

      {existing && (
        <>
          <div className="list"><button className="row danger" style={{ justifyContent: 'center', fontSize: 17, fontWeight: 500 }} onClick={stop}>Stop this expense</button></div>
          <div className="faint" style={{ fontSize: 14, textAlign: 'center', marginTop: -10, padding: '0 20px' }}>It won’t appear from next month. Past payments stay in your history.</div>
        </>
      )}

      <div style={{ flex: 1 }} />
      <button className="btn" disabled={!valid} onClick={() => save()}>Save</button>

      {picker === 'day' && <DayPickerSheet value={dueDay} onPick={setDueDay} onClose={() => setPicker(null)} />}
      {picker === 'start' && <MonthPickerSheet title="Start month" value={startMonth} onPick={setStartMonth} onClose={() => setPicker(null)} />}
      {picker === 'end' && <MonthPickerSheet title="Last month" value={endMonth ?? startMonth} min={startMonth} onPick={setEndMonth} onClose={() => setPicker(null)} />}
      {picker === 'apply' && existing && (
        <ApplyFromSheet name={existing.name} from={currentAmount} to={amount!} onClose={() => setPicker(null)} onApply={(m) => { setPicker(null); save(m); }} />
      )}
    </div>
  );
}

/** "Apply new amount from which month?" — this month or one of the next five. */
export function ApplyFromSheet({ name, from, to, onApply, onClose }: {
  name: string; from: number; to: number; onApply: (m: Month) => void; onClose: () => void;
}) {
  const cur = currentMonth();
  const [m, setM] = useState(cur);
  return (
    <Sheet onClose={onClose} label="Apply new amount from">
      <div>
        <div className="sheet-title">Apply new amount from which month?</div>
        <div className="muted" style={{ fontSize: 15, marginTop: 6, lineHeight: 1.4 }}>
          {name} changes from {formatINR(from)} to <b style={{ color: 'var(--text)' }}>{formatINR(to)}</b>. Earlier months keep {formatINR(from)}.
        </div>
      </div>
      <MonthGrid months={Array.from({ length: 6 }, (_, i) => addMonths(cur, i))} value={m} onChange={setM} />
      <button className="btn" onClick={() => onApply(m)}>Apply from {monthShort(m)}</button>
    </Sheet>
  );
}

function DayPickerSheet({ value, onPick, onClose }: { value: number; onPick: (d: number) => void; onClose: () => void }) {
  return (
    <Sheet onClose={onClose} label="Due day">
      <SheetHead title="Due day" sub="Day of the month it’s due" onClose={onClose} />
      <div className="day-grid" role="radiogroup" aria-label="Day">
        {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
          <button key={d} role="radio" aria-checked={d === value} onClick={() => { onPick(d); onClose(); }}>{d}</button>
        ))}
      </div>
      <div className="field-hint">For 29–31, shorter months use their last day.</div>
    </Sheet>
  );
}
