import { useState } from 'react';
import { setBudget } from '../data/actions';
import { sum, useMonthData, type BudgetLine } from '../data/month';
import { formatINR } from '../lib/money';
import { currentMonth, daysInMonth, monthLabel, todayISO } from '../lib/month';
import { colorVar } from '../lib/palette';
import { useApp } from '../ui/app-context';
import { Bar, Dot, MoneyInput, MonthSwitcher, useMoneyField } from '../ui/common';
import { Pie } from '../ui/icons';
import { Sheet, SheetHead } from '../ui/Sheet';
import { budgetTone } from './Home';

export default function Budgets() {
  const { month } = useApp();
  const d = useMonthData(month);
  const [editing, setEditing] = useState<BudgetLine | null>(null);
  if (!d) return <div className="screen"><MonthSwitcher /></div>;

  const withBudget = d.budgets.filter((b) => b.budget !== null).sort((a, b) => b.ratio - a.ratio);
  const without = d.budgets.filter((b) => b.budget === null);
  const total = sum(withBudget.map((b) => b.budget!));
  const spent = sum(withBudget.map((b) => b.spent));
  const overCount = withBudget.filter((b) => b.ratio > 1).length;
  const daysLeft = month === currentMonth() ? daysInMonth(month) - Number(todayISO().slice(8)) : null;

  return (
    <div className="screen">
      <MonthSwitcher />

      {withBudget.length === 0 ? (
        <section className="hero" style={{ flexDirection: 'row', alignItems: 'flex-start', borderRadius: 24 }}>
          <span style={{ width: 44, height: 44, borderRadius: 14, background: 'var(--surface)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}><Pie size={22} /></span>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>No budgets yet</div>
            <div className="muted" style={{ fontSize: 15, lineHeight: 1.4, marginTop: 4 }}>Set a monthly limit for any category. It carries forward every month until you change it.</div>
          </div>
        </section>
      ) : (
        <section className="hero" style={{ borderRadius: 24, padding: 18, gap: 12 }}>
          <div className="muted" style={{ fontSize: 15, fontWeight: 500 }}>Spent of total budget</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span className="amount-m">{formatINR(spent)}</span>
            <span className="muted" style={{ fontSize: 17 }}>of {formatINR(total)}</span>
          </div>
          <Bar onSoft value={total ? spent / total : 0} tone={spent > total ? 'bad' : undefined} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
            <span className="muted">
              {spent > total ? `${formatINR(spent - total)} over` : `${formatINR(total - spent)} left`}
              {daysLeft !== null && ` · ${daysLeft} day${daysLeft === 1 ? '' : 's'} to go`}
            </span>
            {overCount > 0 && <span className="bad" style={{ fontWeight: 600 }}>{overCount} over</span>}
          </div>
        </section>
      )}

      <div className="list" style={{ borderRadius: 22 }}>
        {withBudget.map((b) => {
          const tone = budgetTone(b);
          const left = b.budget! - b.spent;
          return (
            <button key={b.category.id} className="row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8, padding: '14px 16px' }} onClick={() => setEditing(b)}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Dot color={b.category.color} />
                <span style={{ flex: 1, fontWeight: 500, minWidth: 0 }}>{b.category.name}</span>
                <span className="muted" style={{ fontSize: 15 }}><b style={{ color: 'var(--text)' }}>{formatINR(b.spent)}</b> of {formatINR(b.budget!)}</span>
              </span>
              <Bar value={b.ratio} tone={tone} />
              <span style={{ fontSize: 14, fontWeight: tone ? 600 : 400, color: tone ? `var(--${tone})` : 'var(--text2)' }}>
                {tone === 'bad' ? `${formatINR(-left)} over budget` : tone === 'warn' ? `${formatINR(left)} left · ${Math.round(b.ratio * 100)}% used` : `${formatINR(left)} left`}
              </span>
            </button>
          );
        })}
        {without.map((b) => (
          <div key={b.category.id} className="row" style={{ minHeight: 60, paddingRight: 10 }}>
            <span className="dot" style={{ background: colorVar(b.category.color), opacity: .6 }} />
            <div className="grow">
              <div className="muted">{b.category.name}</div>
              <div className="faint" style={{ fontSize: 13, marginTop: 1 }}>{formatINR(b.spent)} spent · no limit</div>
            </div>
            <button className="pill-btn" onClick={() => setEditing(b)}>Set budget</button>
          </div>
        ))}
      </div>

      {editing && <BudgetSheet line={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function BudgetSheet({ line, onClose }: { line: BudgetLine; onClose: () => void }) {
  const { month, toast } = useApp();
  const field = useMoneyField(line.budget);

  const save = async () => {
    if (!field.valid) return;
    await setBudget(line.category.id, month, field.paise!);
    onClose();
    toast('Budget saved');
  };
  const remove = async () => {
    await setBudget(line.category.id, month, null);
    onClose();
    toast('Budget removed');
  };

  return (
    <Sheet onClose={onClose} label={`${line.category.name} budget`}>
      <SheetHead title={line.category.name} onClose={onClose} lead={<Dot color={line.category.color} />} />
      <label className="field">
        <span className="field-label">Monthly budget</span>
        <MoneyInput label="Monthly budget" value={field.text} onChange={field.setText} autoFocus={!line.budget} />
        <span className="field-hint">
          Applies from {monthLabel(month)} onward.
          {line.budget ? ` Earlier months keep ${formatINR(line.budget)}.` : ' Earlier months stay without a limit.'}
        </span>
      </label>
      <button className="btn" disabled={!field.valid} onClick={save}>Save budget</button>
      {line.budget !== null && <button className="btn text" onClick={remove}>Remove budget</button>}
    </Sheet>
  );
}
