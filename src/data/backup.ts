// Full backup and restore.
//
// A backup is one JSON file containing every record. Restoring checks the whole
// file first; only if everything is valid does it replace the data, inside a
// single database transaction — so a bad or half-read file can never leave you
// with partial or broken data.
import { db, type Budget, type Category, type ExtraIncome, type FixedExpense, type FixedPayment, type IncomeSource, type Transaction } from '../db';
import { todayISO } from '../lib/month';
import { PALETTE } from '../lib/palette';

const APP = 'pocki';
const FORMAT = 1;

export interface BackupData {
  categories: Category[];
  transactions: Transaction[];
  fixedExpenses: FixedExpense[];
  fixedPayments: FixedPayment[];
  incomeSources: IncomeSource[];
  extraIncome: ExtraIncome[];
  budgets: Budget[];
}

interface BackupFile {
  app: typeof APP;
  format: number;
  exportedAt: string;
  note: string;
  data: BackupData;
}

export async function createBackup(): Promise<{ file: File; counts: BackupData }> {
  const { json, data } = await backupJSON();
  const [y, m, d] = todayISO().split('-');
  const name = `pocki-backup-${Number(d)}-${new Date(+y, +m - 1, 1).toLocaleString('en-IN', { month: 'short' })}-${y}.json`;
  return { file: new File([json], name, { type: 'application/json' }), counts: data };
}

/** The full backup as JSON text (also used, encrypted, for Dropbox). */
export async function backupJSON(): Promise<{ json: string; data: BackupData }> {
  const data: BackupData = await db.transaction('r', [db.categories, db.transactions, db.fixedExpenses, db.fixedPayments, db.incomeSources, db.extraIncome, db.budgets], async () => ({
    categories: await db.categories.toArray(),
    transactions: await db.transactions.toArray(),
    fixedExpenses: await db.fixedExpenses.toArray(),
    fixedPayments: await db.fixedPayments.toArray(),
    incomeSources: await db.incomeSources.toArray(),
    extraIncome: await db.extraIncome.toArray(),
    budgets: await db.budgets.toArray(),
  }));
  const body: BackupFile = {
    app: APP, format: FORMAT, exportedAt: new Date().toISOString(),
    note: 'Pocki backup. Amounts are in paise (₹1 = 100). Restore it from Settings → Restore from backup.',
    data,
  };
  return { json: JSON.stringify(body), data };
}

export const markBackedUp = () => db.meta.put({ key: 'lastBackup', value: Date.now() });

/* ---------- Validation ---------- */

class Invalid extends Error {}
const fail = (what: string): never => { throw new Invalid(what); };

const isStr = (v: unknown) => typeof v === 'string';
const isInt = (v: unknown) => Number.isInteger(v);
const isMonth = (v: unknown) => isStr(v) && /^\d{4}-(0[1-9]|1[0-2])$/.test(v as string);
const isDate = (v: unknown) => isStr(v) && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v as string);
const isAmounts = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((a) => a && isMonth(a.from) && isInt(a.amount));

function check<T>(list: unknown, name: string, ok: (r: any) => boolean): T[] {
  if (!Array.isArray(list)) fail(`${name} is missing`);
  (list as unknown[]).forEach((r, i) => { if (!r || typeof r !== 'object' || !ok(r)) fail(`${name} #${i + 1} is damaged`); });
  return list as T[];
}

/** Parses and checks a backup file. Throws a readable message if anything is wrong. */
export function parseBackup(text: string): { data: BackupData; exportedAt: string } {
  let json: any;
  try { json = JSON.parse(text); } catch { fail('This isn’t a Pocki backup file'); }
  if (json?.app !== APP || !json.data) fail('This isn’t a Pocki backup file');
  if (json.format > FORMAT) fail('This backup was made by a newer version of Pocki. Update the app first.');
  const d = json.data;
  const data: BackupData = {
    categories: check(d.categories, 'Category', (r) => isStr(r.id) && isStr(r.name) && (PALETTE as readonly string[]).includes(r.color) && typeof r.order === 'number' && typeof r.archived === 'boolean'),
    transactions: check(d.transactions, 'Transaction', (r) => isStr(r.id) && isInt(r.amount) && isDate(r.date) && isStr(r.categoryId) && isStr(r.note) && typeof r.createdAt === 'number'),
    fixedExpenses: check(d.fixedExpenses, 'Fixed expense', (r) => isStr(r.id) && isStr(r.name) && isAmounts(r.amounts) && isInt(r.dueDay) && r.dueDay >= 1 && r.dueDay <= 31 && isMonth(r.startMonth) && (r.endMonth === undefined || isMonth(r.endMonth))),
    fixedPayments: check(d.fixedPayments, 'Payment', (r) => isStr(r.fixedId) && isMonth(r.month) && isInt(r.amount) && isDate(r.paidOn)),
    incomeSources: check(d.incomeSources, 'Salary', (r) => isStr(r.id) && isStr(r.name) && isAmounts(r.amounts) && isMonth(r.startMonth)),
    extraIncome: check(d.extraIncome, 'Extra income', (r) => isStr(r.id) && isInt(r.amount) && isDate(r.date) && isStr(r.note)),
    budgets: check(d.budgets, 'Budget', (r) => isStr(r.categoryId) && isMonth(r.from) && (r.amount === null || isInt(r.amount))),
  };
  // Every transaction must point to a category that exists in the file.
  const catIds = new Set(data.categories.map((c) => c.id));
  if (data.transactions.some((t) => !catIds.has(t.categoryId))) fail('Some transactions refer to a missing category');
  return { data, exportedAt: String(json.exportedAt ?? '') };
}

/** Replaces everything on this device with the backup's contents (all or nothing). */
export async function restoreBackup(data: BackupData) {
  await db.transaction('rw', [db.categories, db.transactions, db.fixedExpenses, db.fixedPayments, db.incomeSources, db.extraIncome, db.budgets, db.meta], async () => {
    await Promise.all([db.categories.clear(), db.transactions.clear(), db.fixedExpenses.clear(), db.fixedPayments.clear(),
      db.incomeSources.clear(), db.extraIncome.clear(), db.budgets.clear()]);
    await db.categories.bulkAdd(data.categories);
    await db.transactions.bulkAdd(data.transactions);
    await db.fixedExpenses.bulkAdd(data.fixedExpenses);
    await db.fixedPayments.bulkAdd(data.fixedPayments);
    await db.incomeSources.bulkAdd(data.incomeSources);
    await db.extraIncome.bulkAdd(data.extraIncome);
    await db.budgets.bulkAdd(data.budgets);
    await db.meta.put({ key: 'seeded', value: true });
    await db.meta.delete('lastCategory');
  });
}

export { Invalid as BackupError };
