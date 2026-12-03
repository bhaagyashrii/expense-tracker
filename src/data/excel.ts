// Monthly Excel report: Summary, Fixed expenses, Transactions, Budgets.
// The Excel library is large, so it is only loaded when a report is created
// (it is still stored on the phone, so this works offline).
import type { Worksheet } from 'exceljs';
import { loadMonthData, sum } from './month';
import { monthLabel, type Month } from '../lib/month';

const INR = '"₹"#,##0.00;[Red]-"₹"#,##0.00';
const ACCENT = 'FF6E4FD8';
const SOFT = 'FFECE6FD';
const rupees = (paise: number) => paise / 100;
const asDate = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const STATUS = { paid: 'Paid', pending: 'Pending', overdue: 'Overdue', upcoming: 'Upcoming' } as const;

export async function createMonthReport(month: Month): Promise<File> {
  const [{ default: ExcelJS }, d] = await Promise.all([import('exceljs'), loadMonthData(month)]);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Pocki';
  wb.created = new Date();
  const title = `Pocki — ${monthLabel(month)}`;

  /* ----- Summary ----- */
  const s = wb.addWorksheet('Summary', { views: [{ showGridLines: false }] });
  s.columns = [{ width: 34 }, { width: 18 }];
  s.addRow([title]).font = { bold: true, size: 16, color: { argb: ACCENT } };
  s.addRow([`Created ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}`]).font = { italic: true, color: { argb: 'FF6F6985' } };
  s.addRow([]);
  const line = (label: string, value: number, opts: { bold?: boolean; shade?: boolean } = {}) => {
    const r = s.addRow([label, rupees(value)]);
    r.getCell(2).numFmt = INR;
    if (opts.bold) r.font = { bold: true };
    if (opts.shade) r.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT } }; });
    return r;
  };
  const head = (t: string) => { const r = s.addRow([t]); r.font = { bold: true, color: { argb: ACCENT } }; };
  head('Income');
  line('Salary', d.salary);
  for (const e of d.extraIncome) line(`Extra — ${e.note || 'income'} (${e.date})`, e.amount);
  line('Total income', d.income, { bold: true });
  s.addRow([]);
  head('Spending');
  line('Fixed expenses — paid', d.fixedPaid);
  line('Daily spending', d.daily);
  line('Total spent', d.spent, { bold: true });
  line('Fixed expenses — still due', d.fixedPending);
  s.addRow([]);
  line(d.left < 0 ? 'Overspent' : 'Money left', d.left, { bold: true, shade: true });
  s.addRow([]);
  const note = s.addRow(['Money left = income − spent − fixed expenses still due.']);
  note.font = { italic: true, size: 10, color: { argb: 'FF6F6985' } };

  /* ----- Fixed expenses ----- */
  const f = wb.addWorksheet('Fixed expenses');
  table(f, ['Name', 'Due date', 'Status', 'Scheduled', 'Amount paid', 'Paid on'], [24, 13, 12, 14, 14, 13]);
  for (const item of d.fixed) {
    f.addRow([item.fixed.name, asDate(item.due), STATUS[item.status], rupees(item.scheduled),
      item.payment ? rupees(item.payment.amount) : null, item.payment ? asDate(item.payment.paidOn) : null]);
  }
  totalRow(f, d.fixed.length, ['Total', null, null, sum(d.fixed.map((i) => i.scheduled)), d.fixedPaid, null], [4, 5]);
  formatCols(f, { 2: 'date', 4: 'inr', 5: 'inr', 6: 'date' });

  /* ----- Transactions ----- */
  const t = wb.addWorksheet('Transactions');
  table(t, ['Date', 'Category', 'Note', 'Amount'], [13, 22, 36, 14]);
  for (const tx of [...d.transactions].reverse()) {
    t.addRow([asDate(tx.date), d.categoryById.get(tx.categoryId)?.name ?? '—', tx.note, rupees(tx.amount)]);
  }
  totalRow(t, d.transactions.length, ['Total', null, `${d.transactions.length} transactions`, d.daily], [4]);
  formatCols(t, { 1: 'date', 4: 'inr' });

  /* ----- Budgets ----- */
  const b = wb.addWorksheet('Budgets');
  table(b, ['Category', 'Budget', 'Spent', 'Remaining', '% used', 'Status'], [22, 14, 14, 14, 10, 16]);
  const used = new Set(d.transactions.map((x) => x.categoryId));
  const lines = [
    ...d.budgets,
    // archived categories that still had spending this month
    ...d.categories.filter((c) => c.archived && used.has(c.id)).map((c) => ({
      category: c, budget: null, spent: sum(d.transactions.filter((x) => x.categoryId === c.id).map((x) => x.amount)), ratio: 0,
    })),
  ];
  for (const l of lines) {
    const has = l.budget !== null;
    b.addRow([l.category.name, has ? rupees(l.budget!) : null, rupees(l.spent), has ? rupees(l.budget! - l.spent) : null,
      has ? l.ratio : null, !has ? 'No budget' : l.ratio > 1 ? 'Over budget' : l.ratio >= .8 ? 'Nearly used' : 'On track']);
  }
  const budgeted = lines.filter((l) => l.budget !== null);
  const bt = sum(budgeted.map((l) => l.budget!)), bs = sum(lines.map((l) => l.spent));
  totalRow(b, lines.length, ['Total', bt, bs, sum(budgeted.map((l) => l.budget! - l.spent)), null, null], [2, 3, 4]);
  formatCols(b, { 2: 'inr', 3: 'inr', 4: 'inr', 5: 'pct' });

  const buf = await wb.xlsx.writeBuffer();
  return new File([buf], `Pocki-${monthLabel(month).replace(' ', '-')}.xlsx`, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/** Header row with Pocki styling, frozen at the top. */
function table(ws: Worksheet, headers: string[], widths: number[]) {
  ws.columns = headers.map((h, i) => ({ header: h, width: widths[i] }));
  const h = ws.getRow(1);
  h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  h.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ACCENT } }; c.alignment = { vertical: 'middle' }; });
  h.height = 22;
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

/** Bold total row; money columns are given in paise and converted. */
function totalRow(ws: Worksheet, count: number, values: (string | number | null)[], moneyCols: number[]) {
  if (count === 0) { ws.addRow(['Nothing this month']).font = { italic: true, color: { argb: 'FF6F6985' } }; return; }
  const r = ws.addRow(values.map((v, i) => (moneyCols.includes(i + 1) && typeof v === 'number' ? rupees(v) : v)));
  r.font = { bold: true };
  r.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT } }; c.border = { top: { style: 'thin', color: { argb: ACCENT } } }; });
}

function formatCols(ws: Worksheet, cols: Record<number, 'inr' | 'date' | 'pct'>) {
  for (const [col, kind] of Object.entries(cols)) {
    ws.getColumn(Number(col)).numFmt = kind === 'inr' ? INR : kind === 'date' ? 'd mmm yyyy' : '0%';
  }
}
