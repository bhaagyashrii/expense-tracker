// Every change to the data goes through a function in this file.
// Multi-step changes run inside a database transaction, so they either fully
// happen or don't happen at all — data can't be left half-updated.
import {
  db, newId, amountForMonth,
  type AmountChange, type Category, type ExtraIncome, type FixedExpense, type Transaction,
} from '../db';
import type { Paise } from '../lib/money';
import type { ISODate, Month } from '../lib/month';
import { currentMonth } from '../lib/month';
import type { ColorName } from '../lib/palette';

/* ---------- Transactions ---------- */

export async function saveTransaction(t: Omit<Transaction, 'id' | 'createdAt'> & { id?: string }) {
  if (t.id) {
    await db.transactions.update(t.id, { amount: t.amount, date: t.date, categoryId: t.categoryId, note: t.note });
  } else {
    await db.transactions.add({ ...t, id: newId(), createdAt: Date.now() });
  }
  await db.meta.put({ key: 'lastCategory', value: t.categoryId });
}

/** Deletes and returns the transaction so it can be restored by "Undo". */
export async function deleteTransaction(id: string) {
  const t = await db.transactions.get(id);
  await db.transactions.delete(id);
  return t;
}

export const restoreTransaction = (t: Transaction) => db.transactions.put(t);

/* ---------- Categories ---------- */

export async function saveCategory(c: { id?: string; name: string; color: ColorName }) {
  if (c.id) return db.categories.update(c.id, { name: c.name, color: c.color });
  const last = await db.categories.orderBy('order').last();
  await db.categories.add({ id: newId(), name: c.name, color: c.color, order: (last?.order ?? -1) + 1, archived: false });
}

/** Deletes a category, or archives it if it has transactions. Returns which happened. */
export async function deleteCategory(id: string): Promise<'deleted' | 'archived'> {
  return db.transaction('rw', db.categories, db.transactions, db.budgets, async () => {
    const used = await db.transactions.where('categoryId').equals(id).count();
    if (used > 0) {
      await db.categories.update(id, { archived: true });
      return 'archived';
    }
    await db.budgets.where('categoryId').equals(id).delete();
    await db.categories.delete(id);
    return 'deleted';
  });
}

export const restoreCategory = (id: string) => db.categories.update(id, { archived: false });

/* ---------- Amount history helper ---------- */

/** Sets a new amount from a month onward; later scheduled changes are replaced. */
function withAmountFrom(changes: AmountChange[], from: Month, amount: Paise): AmountChange[] {
  const kept = changes.filter((c) => c.from < from);
  // Skip if it wouldn't actually change anything.
  if (kept.length && amountForMonth(kept, from) === amount) return kept;
  return [...kept, { from, amount }];
}

/* ---------- Fixed expenses ---------- */

export interface FixedInput {
  name: string;
  amount: Paise;
  dueDay: number;
  startMonth: Month;
  endMonth?: Month;
}

export async function addFixed(f: FixedInput) {
  await db.fixedExpenses.add({
    id: newId(), name: f.name, dueDay: f.dueDay, startMonth: f.startMonth, endMonth: f.endMonth,
    amounts: [{ from: f.startMonth, amount: f.amount }], archived: false,
  });
}

/** Edit a fixed expense. `applyFrom` is the month a changed amount takes effect. */
export async function updateFixed(id: string, f: FixedInput, applyFrom: Month) {
  await db.transaction('rw', db.fixedExpenses, async () => {
    const cur = await db.fixedExpenses.get(id);
    if (!cur) return;
    await db.fixedExpenses.put({
      ...cur, name: f.name, dueDay: f.dueDay, startMonth: f.startMonth, endMonth: f.endMonth,
      amounts: withAmountFrom(cur.amounts, applyFrom, f.amount),
    });
  });
}

/**
 * "Stop this expense": it stays this month but won't appear from next month.
 * If it was never paid, it is removed entirely (it was probably a mistake).
 */
export async function stopFixed(id: string) {
  await db.transaction('rw', db.fixedExpenses, db.fixedPayments, async () => {
    const paid = await db.fixedPayments.where('fixedId').equals(id).count();
    if (paid === 0) return db.fixedExpenses.delete(id);
    const f = (await db.fixedExpenses.get(id)) as FixedExpense;
    const month = currentMonth() < f.startMonth ? f.startMonth : currentMonth();
    await db.fixedExpenses.update(id, { endMonth: month });
  });
}

export const markPaid = (fixedId: string, month: Month, amount: Paise, paidOn: ISODate) =>
  db.fixedPayments.put({ fixedId, month, amount, paidOn });

/** Marks as pending again and returns the old payment for "Undo". */
export async function markUnpaid(fixedId: string, month: Month) {
  const p = await db.fixedPayments.get([fixedId, month]);
  await db.fixedPayments.delete([fixedId, month]);
  return p;
}

/* ---------- Income ---------- */

/** There is one salary. Creates it the first time, otherwise changes the amount from a month. */
export async function saveSalary(amount: Paise, from: Month) {
  await db.transaction('rw', db.incomeSources, async () => {
    const cur = (await db.incomeSources.toArray())[0];
    if (!cur) {
      await db.incomeSources.add({
        id: newId(), name: 'Monthly salary', amounts: [{ from, amount }], startMonth: from, archived: false,
      });
    } else {
      const startMonth = from < cur.startMonth ? from : cur.startMonth;
      await db.incomeSources.put({ ...cur, startMonth, amounts: withAmountFrom(cur.amounts, from, amount) });
    }
  });
}

export const addExtraIncome = (e: Omit<ExtraIncome, 'id'>) => db.extraIncome.add({ ...e, id: newId() });
export const deleteExtraIncome = (id: string) => db.extraIncome.delete(id);

/* ---------- Budgets ---------- */

/** Sets (or with null, removes) a category budget from a month onward. */
export async function setBudget(categoryId: string, from: Month, amount: Paise | null) {
  await db.transaction('rw', db.budgets, async () => {
    // Later entries would override this one, so clear them: "from this month onward".
    await db.budgets.where('categoryId').equals(categoryId).and((b) => b.from > from).delete();
    await db.budgets.put({ categoryId, from, amount });
  });
}

export type { Category };
