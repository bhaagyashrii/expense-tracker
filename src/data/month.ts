// Builds everything a screen needs to show for one month, from the raw data.
// Nothing here is stored: totals, statuses and budgets are always calculated
// fresh, so they can never get out of sync with the underlying records.
import { useLiveQuery } from 'dexie-react-hooks';
import {
  db, amountForMonth, budgetForMonth, isActiveIn,
  type Category, type ExtraIncome, type FixedExpense, type FixedPayment, type Transaction,
} from '../db';
import type { Paise } from '../lib/money';
import { currentMonth, daysFrom, dueDate, monthRange, todayISO, type ISODate, type Month } from '../lib/month';

export type FixedStatus = 'paid' | 'pending' | 'overdue' | 'upcoming';

export interface FixedItem {
  fixed: FixedExpense;
  amount: Paise; // paid amount if paid, otherwise the scheduled amount
  scheduled: Paise;
  payment?: FixedPayment;
  status: FixedStatus;
  due: ISODate;
  daysLate: number; // > 0 when overdue
}

export interface BudgetLine {
  category: Category;
  budget: Paise | null;
  spent: Paise;
  ratio: number; // spent / budget (0 when no budget)
}

export interface MonthData {
  month: Month;
  timing: 'past' | 'current' | 'future';
  categories: Category[];
  categoryById: Map<string, Category>;
  transactions: Transaction[];
  daily: Paise;
  fixed: FixedItem[];
  fixedTotal: Paise;
  fixedPaid: Paise;
  fixedPending: Paise;
  salary: Paise;
  extraIncome: ExtraIncome[];
  income: Paise;
  spent: Paise; // paid fixed + daily
  left: Paise; // income − spent − pending fixed  (pending bills are already committed)
  budgets: BudgetLine[];
  hasSalary: boolean;
  isBrandNew: boolean; // nothing set up at all yet
}

export function fixedStatus(f: FixedExpense, month: Month, payment?: FixedPayment) {
  const due = dueDate(month, f.dueDay);
  const today = todayISO();
  const cur = currentMonth();
  let status: FixedStatus;
  let daysLate = 0;
  if (payment) status = 'paid';
  else if (month > cur) status = 'upcoming';
  else {
    daysLate = daysFrom(due, today);
    status = daysLate > 0 ? 'overdue' : 'pending';
  }
  return { status, due, daysLate: Math.max(0, daysLate) };
}

export function useMonthData(month: Month): MonthData | undefined {
  return useLiveQuery(() => loadMonthData(month), [month]);
}

/** Reads and calculates everything for one month (used by screens and the Excel export). */
export async function loadMonthData(month: Month): Promise<MonthData> {
  {
    const [from, to] = monthRange(month);
    const [categories, transactions, fixedAll, payments, incomes, extraIncome, budgetRows, anyTx] = await Promise.all([
      db.categories.orderBy('order').toArray(),
      db.transactions.where('date').between(from, to, true, true).toArray(),
      db.fixedExpenses.toArray(),
      db.fixedPayments.where('month').equals(month).toArray(),
      db.incomeSources.toArray(),
      db.extraIncome.where('date').between(from, to, true, true).toArray(),
      db.budgets.toArray(),
      db.transactions.limit(1).count(),
    ]);

    transactions.sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
    const categoryById = new Map(categories.map((c) => [c.id, c]));
    const paymentById = new Map(payments.map((p) => [p.fixedId, p]));

    const fixed: FixedItem[] = fixedAll
      .filter((f) => isActiveIn(f, month))
      .map((f) => {
        const payment = paymentById.get(f.id);
        const scheduled = amountForMonth(f.amounts, month);
        return { fixed: f, scheduled, amount: payment?.amount ?? scheduled, payment, ...fixedStatus(f, month, payment) };
      })
      .sort((a, b) => a.fixed.dueDay - b.fixed.dueDay || a.fixed.name.localeCompare(b.fixed.name));

    const fixedTotal = sum(fixed.map((f) => f.amount));
    const fixedPaid = sum(fixed.filter((f) => f.payment).map((f) => f.amount));
    const daily = sum(transactions.map((t) => t.amount));
    const salary = sum(incomes.filter((i) => isActiveIn(i, month)).map((i) => amountForMonth(i.amounts, month)));
    const income = salary + sum(extraIncome.map((e) => e.amount));
    const spent = fixedPaid + daily;

    const spentByCat = new Map<string, Paise>();
    for (const t of transactions) spentByCat.set(t.categoryId, (spentByCat.get(t.categoryId) ?? 0) + t.amount);

    const budgets: BudgetLine[] = categories
      .filter((c) => !c.archived)
      .map((category) => {
        const budget = budgetForMonth(budgetRows.filter((b) => b.categoryId === category.id), month);
        const spent = spentByCat.get(category.id) ?? 0;
        return { category, budget, spent, ratio: budget ? spent / budget : 0 };
      });

    const cur = currentMonth();
    return {
      month,
      timing: month < cur ? 'past' : month > cur ? 'future' : 'current',
      categories, categoryById, transactions, daily,
      fixed, fixedTotal, fixedPaid, fixedPending: fixedTotal - fixedPaid,
      salary, extraIncome, income, spent,
      left: income - spent - (fixedTotal - fixedPaid),
      budgets,
      hasSalary: incomes.length > 0,
      isBrandNew: incomes.length === 0 && fixedAll.length === 0 && anyTx === 0,
    } satisfies MonthData;
  }
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
