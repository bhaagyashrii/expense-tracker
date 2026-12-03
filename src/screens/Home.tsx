import { useMonthData, type BudgetLine, type MonthData } from '../data/month';
import { formatINR } from '../lib/money';
import { dayLabel, dayMonth, monthName } from '../lib/month';
import { useApp } from '../ui/app-context';
import { Bar, CategoryTile, Dot, MonthSwitcher, SectionHead } from '../ui/common';
import { Check, ChevronRight, Wallet } from '../ui/icons';
import Notices from '../ui/Notices';

export default function Home() {
  const { month } = useApp();
  const d = useMonthData(month);
  if (!d) return <div className="screen"><MonthSwitcher /></div>;

  return (
    <div className="screen">
      <MonthSwitcher />
      <Notices hasData={!d.isBrandNew} />
      {d.isBrandNew ? <Welcome />
        : d.timing === 'future' && d.transactions.length === 0 ? <FutureEmpty d={d} />
        : <Dashboard d={d} />}
    </div>
  );
}

function Dashboard({ d }: { d: MonthData }) {
  const { setTab, openTransaction } = useApp();
  const name = monthName(d.month);
  const over = d.left < 0;
  const committed = d.spent + d.fixedPending;
  const freePct = d.income > 0 ? Math.round((d.left / d.income) * 100) : 0;

  return (
    <>
      <section className="hero">
        <div>
          <div className="muted" style={{ fontSize: 15, fontWeight: 500 }}>{over ? `Overspent in ${name}` : `Money left in ${name}`}</div>
          <div className="amount-xl" style={{ marginTop: 4, color: over ? 'var(--bad)' : undefined }}>{formatINR(d.left)}</div>
          <div style={{ fontSize: 14, marginTop: 4, color: over ? 'var(--bad)' : 'var(--text2)' }}>
            {over ? `Spending and bills are ${formatINR(-d.left)} more than your income`
              : d.income > 0 ? `${freePct}% of your income is still free`
              : 'Add your salary in Settings to see what’s left'}
          </div>
        </div>
        <Bar onSoft value={d.income > 0 ? committed / d.income : over ? 1 : 0} tone={over ? 'bad' : undefined} />
        <div className="grid2" style={{ gap: 12 }}>
          <div><div className="muted" style={{ fontSize: 13 }}>Income</div><div style={{ fontSize: 19, fontWeight: 600, marginTop: 2 }}>{formatINR(d.income)}</div></div>
          <div>
            <div className="muted" style={{ fontSize: 13 }}>Spent · fixed + daily</div>
            <div style={{ fontSize: 19, fontWeight: 600, marginTop: 2 }}>{formatINR(d.spent)}</div>
            {d.fixedPending > 0 && <div className="faint" style={{ fontSize: 13, marginTop: 1 }}>+ {formatINR(d.fixedPending)} still due</div>}
          </div>
        </div>
      </section>

      <FixedCard d={d} />

      <BudgetsCard lines={d.budgets.filter((b) => b.budget).sort((a, b) => b.ratio - a.ratio).slice(0, 3)} />

      {d.transactions.length > 0 && (
        <>
          <SectionHead title="Recent">
            <button className="link-btn" style={{ fontWeight: 500 }} onClick={() => setTab('activity')}>See all</button>
          </SectionHead>
          <div className="card" style={{ padding: '4px 0', overflow: 'hidden' }}>
            {d.transactions.slice(0, 5).map((t, i) => {
              const c = d.categoryById.get(t.categoryId);
              return (
                <button key={t.id} className="tx-row" style={{ minHeight: 60, padding: '0 16px', borderTop: i ? '1px solid var(--line)' : 0 }} onClick={() => openTransaction(t)}>
                  <CategoryTile color={c?.color ?? 'slate'} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="t">{t.note || c?.name}</div>
                    <div className="s">{c?.name} · {dayLabel(t.date)}</div>
                  </div>
                  <div className="a">{formatINR(t.amount)}</div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

function FixedCard({ d }: { d: MonthData }) {
  const { setTab, push } = useApp();
  if (d.fixed.length === 0) {
    return (
      <button className="card pad row" style={{ minHeight: 64 }} onClick={() => push({ name: 'fixedEdit' })}>
        <span className="grow"><span style={{ fontSize: 15, fontWeight: 600 }}>Fixed expenses</span><span className="sub">Add rent, EMIs and bills once — they repeat monthly</span></span>
        <ChevronRight size={18} className="chev" />
      </button>
    );
  }
  const paidCount = d.fixed.filter((f) => f.payment).length;
  const next = d.fixed.find((f) => !f.payment);
  return (
    <button className="card pad" style={{ border: 0, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }} onClick={() => setTab('fixed')}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Fixed expenses</div>
        <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 15 }}>
          {formatINR(d.fixedPaid)} of {formatINR(d.fixedTotal)}<ChevronRight size={18} />
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%' }}>
        <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -.4, whiteSpace: 'nowrap' }}>{paidCount} of {d.fixed.length} paid</div>
        <div style={{ flex: 1 }}><Bar value={d.fixedTotal ? d.fixedPaid / d.fixedTotal : 0} /></div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 10, borderTop: '1px solid var(--line)', width: '100%' }}>
        {next ? (
          <>
            <span className="dot" style={{ width: 8, height: 8, background: next.status === 'overdue' ? 'var(--bad)' : next.status === 'upcoming' ? 'var(--text3)' : 'var(--warn)' }} />
            <div style={{ flex: 1, fontSize: 16, minWidth: 0 }}>
              {next.fixed.name}{' '}
              <span style={{ fontSize: 14, fontWeight: 500, color: next.status === 'overdue' ? 'var(--bad)' : 'var(--text3)' }}>
                · {next.status === 'overdue' ? 'Overdue, due' : 'Due'} {dayMonth(next.due)}
              </span>
            </div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>{formatINR(next.amount)}</div>
          </>
        ) : (
          <><Check size={16} className="ok" /><div className="ok" style={{ fontSize: 15, fontWeight: 500 }}>All paid for {monthName(d.month)}</div></>
        )}
      </div>
    </button>
  );
}

export function budgetTone(b: BudgetLine): 'bad' | 'warn' | undefined {
  return b.ratio > 1 ? 'bad' : b.ratio >= .8 ? 'warn' : undefined;
}

function BudgetsCard({ lines }: { lines: BudgetLine[] }) {
  const { setTab } = useApp();
  if (lines.length === 0) return null;
  return (
    <button className="card pad" style={{ border: 0, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }} onClick={() => setTab('budgets')}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Budgets to watch</div>
        <ChevronRight size={18} className="muted" />
      </div>
      {lines.map((b) => {
        const tone = budgetTone(b);
        const left = b.budget! - b.spent;
        return (
          <div key={b.category.id} style={{ display: 'flex', flexDirection: 'column', gap: 6, width: '100%' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16 }}>
              <Dot color={b.category.color} />
              <span style={{ flex: 1, minWidth: 0 }}>{b.category.name}</span>
              <span style={{ fontSize: 14, fontWeight: tone ? 600 : 400, color: tone ? `var(--${tone})` : 'var(--text2)' }}>
                {tone === 'bad' ? `${formatINR(-left)} over` : tone === 'warn' ? `${formatINR(left)} left · ${Math.round(b.ratio * 100)}%` : `${formatINR(left)} left`}
              </span>
            </div>
            <Bar thin value={b.ratio} tone={tone} />
          </div>
        );
      })}
    </button>
  );
}

function Welcome() {
  const { push, setTab } = useApp();
  return (
    <div className="empty">
      <div className="ico"><Wallet size={40} /></div>
      <div className="title">Welcome to Pocki</div>
      <div className="msg">Add your salary and fixed expenses once. They carry forward every month, so you only log daily spends.</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%', marginTop: 14 }}>
        <button className="btn" style={{ height: 52, borderRadius: 16 }} onClick={() => setTab('settings')}>Add monthly salary</button>
        <button className="btn secondary" onClick={() => push({ name: 'fixedEdit' })}>Add a fixed expense</button>
      </div>
    </div>
  );
}

function FutureEmpty({ d }: { d: MonthData }) {
  const parts = [d.salary ? 'Your salary' : '', d.fixed.length ? `${d.fixed.length} fixed expense${d.fixed.length > 1 ? 's' : ''} (${formatINR(d.fixedTotal)})` : '']
    .filter(Boolean).join(' and ');
  return (
    <div className="empty">
      <div className="ico sm"><Wallet size={34} /></div>
      <div className="title">Nothing logged yet</div>
      <div className="msg">
        {monthName(d.month)} hasn’t started.{parts ? ` ${parts} ${parts.includes(' and ') ? 'are' : 'is'} already lined up.` : ''} Tap + to log a spend.
      </div>
    </div>
  );
}
