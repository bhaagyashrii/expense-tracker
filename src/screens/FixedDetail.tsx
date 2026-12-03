import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db, amountForMonth } from '../db';
import { formatINR } from '../lib/money';
import { addMonths, currentMonth, dayMonth, monthLabel, monthShort, ordinal, type Month } from '../lib/month';
import { useApp } from '../ui/app-context';
import { NavBar } from '../ui/common';
import { Check, Cross } from '../ui/icons';
import MarkPaidSheet from './MarkPaidSheet';

/** One fixed expense: current amount, amount changes, month-by-month history. */
export default function FixedDetail({ id }: { id: string }) {
  const { back, push } = useApp();
  const data = useLiveQuery(async () => {
    const fixed = await db.fixedExpenses.get(id);
    const payments = await db.fixedPayments.where('fixedId').equals(id).toArray();
    return { fixed, payments };
  }, [id]);
  const [paying, setPaying] = useState<Month | null>(null);

  if (!data) return <div className="screen" />;
  const { fixed, payments } = data;
  if (!fixed) return <div className="screen"><NavBar backLabel="Fixed" onBack={back} /></div>;

  const cur = currentMonth();
  const paidBy = new Map(payments.map((p) => [p.month, p]));
  const last = fixed.endMonth && fixed.endMonth < cur ? fixed.endMonth : cur;

  // History: every month it was active, newest first.
  const history: Month[] = [];
  for (let m = last; m >= fixed.startMonth; m = addMonths(m, -1)) history.push(m);
  const paidCount = history.filter((m) => paidBy.has(m)).length;

  const changes = [...fixed.amounts].sort((a, b) => (a.from < b.from ? 1 : -1));

  return (
    <div className="screen">
      <NavBar backLabel="Fixed" onBack={back}
        right={<button className="link-btn" style={{ fontSize: 17 }} onClick={() => push({ name: 'fixedEdit', id })}>Edit</button>} />

      <section style={{ padding: '0 4px' }}>
        <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: -.6 }}>{fixed.name}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
          <span className="amount-l">{formatINR(amountForMonth(fixed.amounts, cur))}</span>
          <span className="muted" style={{ fontSize: 16 }}>/ month</span>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <span className="tag">Due {ordinal(fixed.dueDay)}</span>
          <span className="tag">{monthShort(fixed.startMonth)} – {fixed.endMonth ? monthShort(fixed.endMonth) : 'Ongoing'}</span>
          {history.length > 0 && <span className="tag ok">{paidCount} of {history.length} paid</span>}
        </div>
      </section>

      {changes.length > 1 && (
        <div className="group">
          <div className="section-label">Amount changes</div>
          <div className="list">
            {changes.slice(0, -1).map((c, i) => {
              const prev = changes[i + 1];
              const upcoming = c.from > cur;
              return (
                <div key={c.from} className="row" style={{ minHeight: 56 }}>
                  <span className="dot" style={{ width: 8, height: 8, background: upcoming ? 'var(--accent)' : 'var(--text3)' }} />
                  <div className="grow">
                    <b>{formatINR(prev.amount)} → {formatINR(c.amount)}</b>
                    <div style={{ fontSize: 13, marginTop: 1, color: upcoming ? 'var(--accent)' : 'var(--text3)', fontWeight: upcoming ? 500 : 400 }}>
                      From {monthShort(c.from)}{upcoming ? ' · upcoming' : ''}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="group">
        <div className="section-label">Payment history</div>
        {history.length === 0 ? (
          <div className="card pad muted" style={{ fontSize: 15 }}>Starts in {monthLabel(fixed.startMonth)}.</div>
        ) : (
          <div className="list">
            {history.map((m) => {
              const p = paidBy.get(m);
              const pending = !p && m === cur;
              return (
                <button key={m} className="row" onClick={() => !p && setPaying(m)} style={{ minHeight: 56, cursor: p ? 'default' : undefined }}>
                  <span style={{
                    width: 26, height: 26, borderRadius: 13, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: p ? 'var(--ok-soft)' : pending ? 'var(--surface2)' : 'var(--bad-soft)', color: p ? 'var(--ok)' : 'var(--bad)',
                  }}>
                    {p ? <Check size={14} /> : pending ? null : <Cross size={14} />}
                  </span>
                  <div className="grow">
                    <div style={{ fontWeight: 500 }}>{monthLabel(m)}</div>
                    <div style={{ fontSize: 13, marginTop: 1, color: p || pending ? 'var(--text3)' : 'var(--bad)' }}>
                      {p ? `Paid on ${dayMonth(p.paidOn)}` : pending ? 'Pending — tap to mark paid' : 'Missed — not marked paid'}
                    </div>
                  </div>
                  <div style={{ fontWeight: 600, color: p ? 'var(--text)' : 'var(--text3)' }}>
                    {formatINR(p?.amount ?? amountForMonth(fixed.amounts, m))}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {paying && <MarkPaidSheet fixed={fixed} month={paying} scheduled={amountForMonth(fixed.amounts, paying)} onClose={() => setPaying(null)} />}
    </div>
  );
}
