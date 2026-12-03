// A month is always a "YYYY-MM" string, e.g. "2026-12".
// Strings in this format sort correctly, which keeps comparisons simple.
export type Month = string;
// A date is always a "YYYY-MM-DD" string in local time.
export type ISODate = string;

const pad = (n: number) => String(n).padStart(2, '0');

export const todayISO = (): ISODate => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const currentMonth = (): Month => todayISO().slice(0, 7);

export const monthOf = (date: ISODate): Month => date.slice(0, 7);

export const addMonths = (month: Month, delta: number): Month => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

/** "2026-12" -> "December 2026" */
export const monthLabel = (month: Month): string => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};

/** First and last date of a month, for range queries on transactions. */
export const monthRange = (month: Month): [ISODate, ISODate] => [`${month}-01`, `${month}-31`];
