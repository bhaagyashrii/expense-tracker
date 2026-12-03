import { useState } from 'react';
import { markPaid, markUnpaid } from '../data/actions';
import { useMonthData, type FixedItem } from '../data/month';
import { formatINR } from '../lib/money';
import { dayMonth, monthName, ordinal } from '../lib/month';
import { useApp } from '../ui/app-context';
import { Bar, MonthSwitcher, SectionHead } from '../ui/common';
import { CalendarCheck, Check, Plus } from '../ui/icons';
import MarkPaidSheet from './MarkPaidSheet';

export const STATUS_LABEL = { paid: 'PAID', pending: 'PENDING', overdue: 'OVERDUE', upcoming: 'UPCOMING' } as const;
export const STATUS_COLOR = { paid: 'var(--ok)', pending: 'var(--warn)', overdue: 'var(--bad)', upcoming: 'var(--text3)' } as const;

export default function Fixed() {
  const { month, push, toast } = useApp();
  const d = useMonthData(month);
  const [paying, setPaying] = useState<FixedItem | null>(null);
  if (!d) return <div className="screen"><MonthSwitcher /></div>;

  const future = d.timing === 'future';
  const paidCount = d.fixed.filter((f) => f.payment).length;

  const toggle = async (item: FixedItem) => {
    if (item.status === 'upcoming') return toast(`You can mark this once ${monthName(month)} starts`);
    if (!item.payment) return setPaying(item);
    const old = await markUnpaid(item.fixed.id, month);
    toast(`${item.fixed.name} marked as pending`, old ? () => markPaid(old.fixedId, old.month, old.amount, old.paidOn) : undefined);
  };

  return (
    <div className="screen">
      <MonthSwitcher />

      {d.fixed.length > 0 && (
        <section className="card" style={{ borderRadius: 24, padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <div><div className="muted" style={{ fontSize: 15, fontWeight: 500 }}>Total fixed</div><div className="amount-m" style={{ marginTop: 2 }}>{formatINR(d.fixedTotal)}</div></div>
            <div className="muted" style={{ fontSize: 15, fontWeight: 600, paddingBottom: 6 }}>
              {future ? `Starts ${dayMonth(d.month + '-01')}` : `${paidCount} of ${d.fixed.length} paid`}
            </div>
          </div>
          <Bar value={d.fixedTotal ? d.fixedPaid / d.fixedTotal : 0} tone="ok" />
          <div className="grid2">
            <div className="stat ok"><div className="k">Paid</div><div className="v">{formatINR(d.fixedPaid)}</div></div>
            <div className="stat"><div className="k">{future ? 'Upcoming' : 'Pending'}</div><div className="v">{formatINR(d.fixedPending)}</div></div>
          </div>
        </section>
      )}

      <SectionHead title="This month">
        <button className="link-btn" onClick={() => push({ name: 'fixedEdit' })}><Plus size={18} />Add fixed expense</button>
      </SectionHead>

      {d.fixed.length === 0 ? (
        <div className="empty" style={{ paddingTop: 32 }}>
          <div className="ico sm"><CalendarCheck size={34} /></div>
          <div className="title">No fixed expenses</div>
          <div className="msg">Add rent, EMIs, subscriptions and bills once. They carry forward every month — you just tick them off.</div>
        </div>
      ) : (
        <div className="list" style={{ borderRadius: 22 }}>
          {d.fixed.map((item) => <FixedRow key={item.fixed.id} item={item} onToggle={() => toggle(item)} />)}
        </div>
      )}

      {paying && <MarkPaidSheet fixed={paying.fixed} month={month} scheduled={paying.scheduled} onClose={() => setPaying(null)} />}
    </div>
  );
}

function FixedRow({ item, onToggle }: { item: FixedItem; onToggle: () => void }) {
  const { push } = useApp();
  const { fixed, status, payment } = item;

  let meta = `Due ${ordinal(fixed.dueDay)}`;
  if (status === 'paid') meta += ` · Paid ${dayMonth(payment!.paidOn)}`;
  else if (status === 'overdue') meta += ` · Overdue by ${item.daysLate} day${item.daysLate === 1 ? '' : 's'}`;
  else if (status === 'upcoming') meta = `Due ${dayMonth(item.due)}`;
  else {
    const days = daysUntil(item.due);
    meta += days === 0 ? ' · Today' : days === 1 ? ' · Tomorrow' : ` · in ${days} days`;
  }

  return (
    <div className={'fixed-row' + (status === 'overdue' ? ' overdue' : '')}>
      <button className="check" onClick={onToggle} aria-label={payment ? `Mark ${fixed.name} as pending` : `Mark ${fixed.name} as paid`}>
        <span className={'c ' + status}>{payment && <Check size={16} />}</span>
      </button>
      <button className="body" onClick={() => push({ name: 'fixedDetail', id: fixed.id })}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="n">{fixed.name}</div>
          <div className="meta" style={status === 'overdue' ? { color: 'var(--bad)', fontWeight: 500 } : undefined}>{meta}</div>
        </div>
        <div className="amt">
          {formatINR(item.amount)}
          <div className="status" style={{ color: STATUS_COLOR[status] }}>{STATUS_LABEL[status]}</div>
        </div>
      </button>
    </div>
  );
}

function daysUntil(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d).getTime() - t.getTime()) / 86_400_000);
}
