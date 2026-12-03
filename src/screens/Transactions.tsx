import { useRef, useState } from 'react';
import type { Category, Transaction } from '../db';
import { deleteTransaction, restoreTransaction } from '../data/actions';
import { sum, useMonthData } from '../data/month';
import { formatINR } from '../lib/money';
import { dayLabel, monthLabel, monthName } from '../lib/month';
import { useApp } from '../ui/app-context';
import { CategoryTile, Dot, MonthSwitcher } from '../ui/common';
import { List, Trash } from '../ui/icons';

export default function Transactions() {
  const { month } = useApp();
  const d = useMonthData(month);
  const [filter, setFilter] = useState<string | null>(null);
  if (!d) return <div className="screen"><MonthSwitcher /></div>;

  const txs = filter ? d.transactions.filter((t) => t.categoryId === filter) : d.transactions;
  const total = sum(txs.map((t) => t.amount));

  // Filter chips: active categories, plus archived ones used this month.
  const used = new Set(d.transactions.map((t) => t.categoryId));
  const chips = d.categories.filter((c) => !c.archived || used.has(c.id));

  const groups: { date: string; items: Transaction[] }[] = [];
  for (const t of txs) {
    const g = groups[groups.length - 1];
    if (g?.date === t.date) g.items.push(t); else groups.push({ date: t.date, items: [t] });
  }

  return (
    <div className="screen" style={{ gap: 0 }}>
      <MonthSwitcher />
      <div style={{ padding: '18px 4px 4px' }}>
        <div className="muted" style={{ fontSize: 15, fontWeight: 500 }}>Spent this month</div>
        <div className="amount-l" style={{ marginTop: 2 }}>{formatINR(total)}</div>
        <div className="faint" style={{ fontSize: 14, marginTop: 2 }}>
          {d.transactions.length === 0 ? monthLabel(month) : `${txs.length} transaction${txs.length === 1 ? '' : 's'} · daily spends only`}
        </div>
      </div>

      <div className="chips" role="tablist" aria-label="Filter by category" style={{ padding: '12px 16px' }}>
        <button className="filter-chip" role="tab" aria-selected={!filter} onClick={() => setFilter(null)}>All</button>
        {chips.map((c) => (
          <button key={c.id} className="filter-chip" role="tab" aria-selected={filter === c.id} onClick={() => setFilter(filter === c.id ? null : c.id)}>
            <Dot color={c.color} />{shortName(c.name)}
          </button>
        ))}
      </div>

      {groups.length === 0 ? (
        <div className="empty" style={{ paddingTop: 48 }}>
          <div className="ico sm"><List size={34} /></div>
          <div className="title">{filter ? 'Nothing here yet' : `No spends in ${monthName(month)} yet`}</div>
          <div className="msg">Everything you log with the + button shows up here, grouped by day.</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {groups.map((g) => (
            <div key={g.date}>
              <div className="day-head">
                <span className="d">{dayLabel(g.date)}</span>
                <span style={{ fontWeight: 500 }}>{formatINR(sum(g.items.map((t) => t.amount)))}</span>
              </div>
              <div className="card" style={{ borderRadius: 20, overflow: 'hidden' }}>
                {g.items.map((t, i) => (
                  <SwipeRow key={t.id} t={t} category={d.categoryById.get(t.categoryId)} first={i === 0} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** "Food & Eating Out" -> "Food", as on the design's filter chips. */
const shortName = (n: string) => n.split(/\s+[&–-]\s+|\s+/)[0];

const OPEN = 88;

/** A transaction row: tap to edit, swipe left to reveal Delete. */
function SwipeRow({ t, category, first }: { t: Transaction; category?: Category; first: boolean }) {
  const { openTransaction, toast } = useApp();
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; locked?: 'h' | 'v' } | null>(null);
  const moved = useRef(false);

  const onTouchStart = (e: React.TouchEvent) => {
    const p = e.touches[0];
    start.current = { x: p.clientX, y: p.clientY, base: x };
    moved.current = false;
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const s = start.current;
    if (!s) return;
    const p = e.touches[0];
    const dx = p.clientX - s.x, dy = p.clientY - s.y;
    if (!s.locked && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) s.locked = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    if (s.locked !== 'h') return;
    moved.current = true;
    setDragging(true);
    setX(Math.max(-OPEN - 24, Math.min(0, s.base + dx)));
  };
  const onTouchEnd = () => {
    if (start.current?.locked === 'h') setX((cur) => (cur < -OPEN / 2 ? -OPEN : 0));
    start.current = null;
    setDragging(false);
  };

  const remove = async () => {
    const deleted = await deleteTransaction(t.id);
    toast('Transaction deleted', deleted ? () => restoreTransaction(deleted) : undefined);
  };

  return (
    <div className={'swipe' + (dragging ? ' dragging' : '')} style={{ borderTop: first ? 0 : '1px solid var(--line)' }}>
      <button className="del" onClick={remove} tabIndex={x ? 0 : -1} aria-label={`Delete ${t.note || category?.name}`}>
        <Trash size={20} />Delete
      </button>
      <button className="tx-row" style={{ transform: `translateX(${x}px)` }}
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
        onClick={() => { if (moved.current) return; if (x) setX(0); else openTransaction(t); }}>
        <CategoryTile color={category?.color ?? 'slate'} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="t">{t.note || category?.name}</div>
          <div className="s">{category?.name}</div>
        </div>
        <div className="a">{formatINR(t.amount)}</div>
      </button>
    </div>
  );
}
