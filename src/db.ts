import Dexie, { type EntityTable } from 'dexie';
import type { Paise } from './lib/money';
import type { ISODate, Month } from './lib/month';

/*
 * DATA MODEL
 *
 * One idea is reused everywhere: an amount that can change over time is stored
 * as a list of { from: month, amount }. The amount for any month is the latest
 * entry whose `from` is on or before that month. So when rent goes up from
 * January, past months keep the old figure automatically. Budgets carry forward
 * the same way, without creating a row for every month.
 */

export interface AmountChange {
  from: Month;
  amount: Paise;
}

export interface Category {
  id: string;
  name: string;
  color: string;
  order: number;
  archived: boolean; // archived = hidden from pickers, kept in history
}

export interface Transaction {
  id: string;
  amount: Paise;
  date: ISODate;
  categoryId: string;
  note: string;
  createdAt: number;
}

/** A recurring commitment (rent, EMI, subscription). A template, not a payment. */
export interface FixedExpense {
  id: string;
  name: string;
  amounts: AmountChange[];
  dueDay: number; // 1–31
  startMonth: Month;
  endMonth?: Month; // e.g. last EMI month; undefined = ongoing
  archived: boolean;
}

/** One record per fixed expense per month, existing only when it was paid. */
export interface FixedPayment {
  fixedId: string;
  month: Month;
  amount: Paise; // actual amount paid (may differ, e.g. electricity bill)
  paidOn: ISODate;
}

/** Recurring income such as salary. Same shape as a fixed expense. */
export interface IncomeSource {
  id: string;
  name: string;
  amounts: AmountChange[];
  startMonth: Month;
  endMonth?: Month;
  archived: boolean;
}

/** One-off income (bonus, refund) on a specific date. */
export interface ExtraIncome {
  id: string;
  amount: Paise;
  date: ISODate;
  note: string;
}

/** A budget for a category, applying from `from` until a later entry replaces it. */
export interface Budget {
  categoryId: string;
  from: Month;
  amount: Paise;
}

export interface Meta {
  key: string;
  value: unknown;
}

export const db = new Dexie('expense-tracker') as Dexie & {
  categories: EntityTable<Category, 'id'>;
  transactions: EntityTable<Transaction, 'id'>;
  fixedExpenses: EntityTable<FixedExpense, 'id'>;
  fixedPayments: Dexie.Table<FixedPayment, [string, Month]>;
  incomeSources: EntityTable<IncomeSource, 'id'>;
  extraIncome: EntityTable<ExtraIncome, 'id'>;
  budgets: Dexie.Table<Budget, [string, Month]>;
  meta: EntityTable<Meta, 'key'>;
};

// Only fields we search or sort by are listed here; all fields are still saved.
db.version(1).stores({
  categories: 'id, order',
  transactions: 'id, date, categoryId',
  fixedExpenses: 'id',
  fixedPayments: '[fixedId+month], month, fixedId',
  incomeSources: 'id',
  extraIncome: 'id, date',
  budgets: '[categoryId+from], categoryId',
  meta: 'key',
});

export const newId = () => crypto.randomUUID();

/** The amount in force for a given month, or undefined if none applies yet. */
export function amountForMonth(changes: AmountChange[], month: Month): Paise | undefined {
  let result: AmountChange | undefined;
  for (const c of changes) {
    if (c.from <= month && (!result || c.from > result.from)) result = c;
  }
  return result?.amount;
}

/** Whether a recurring item (fixed expense / income) is active in a month. */
export const isActiveIn = (item: { startMonth: Month; endMonth?: Month }, month: Month) =>
  item.startMonth <= month && (!item.endMonth || month <= item.endMonth);

const DEFAULT_CATEGORIES: [string, string][] = [
  ['Personal', '#6366f1'],
  ['Food & Eating Out', '#f59e0b'],
  ['Shopping', '#ec4899'],
  ['Travel', '#0ea5e9'],
  ['Health & Fitness', '#10b981'],
  ['Miscellaneous', '#64748b'],
];

/** First launch: create default categories. Runs once, then never again. */
export async function initDatabase() {
  await db.transaction('rw', db.categories, db.meta, async () => {
    if (await db.meta.get('seeded')) return;
    await db.categories.bulkAdd(
      DEFAULT_CATEGORIES.map(([name, color], i) => ({
        id: newId(), name, color, order: i, archived: false,
      })),
    );
    await db.meta.put({ key: 'seeded', value: true });
  });

  // Ask the browser to treat our storage as important and not evict it.
  if (navigator.storage?.persist) {
    try { await navigator.storage.persist(); } catch { /* not fatal */ }
  }
}
