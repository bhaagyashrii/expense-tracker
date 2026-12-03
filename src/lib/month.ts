// A month is always a "YYYY-MM" string, e.g. "2026-12".
// Strings in this format sort correctly, which keeps comparisons simple.
export type Month = string;
// A date is always a "YYYY-MM-DD" string in local time.
export type ISODate = string;

const pad = (n: number) => String(n).padStart(2, '0');

export const toISO = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = (): ISODate => toISO(new Date());
export const currentMonth = (): Month => todayISO().slice(0, 7);
export const monthOf = (date: ISODate): Month => date.slice(0, 7);

const parseMonth = (m: Month) => m.split('-').map(Number) as [number, number];
const parseDate = (d: ISODate) => {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(y, m - 1, day);
};

export const addMonths = (month: Month, delta: number): Month => {
  const [y, m] = parseMonth(month);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

export const monthsBetween = (from: Month, to: Month) => {
  const [y1, m1] = parseMonth(from);
  const [y2, m2] = parseMonth(to);
  return (y2 - y1) * 12 + (m2 - m1);
};

export const daysInMonth = (month: Month) => {
  const [y, m] = parseMonth(month);
  return new Date(y, m, 0).getDate();
};

/** "2026-12" -> "December 2026" */
export const monthLabel = (month: Month) => {
  const [y, m] = parseMonth(month);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};
/** "2026-12" -> "Dec 2026" */
export const monthShort = (month: Month) => {
  const [y, m] = parseMonth(month);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
};
/** "2026-12" -> "December" */
export const monthName = (month: Month) => {
  const [y, m] = parseMonth(month);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long' });
};
/** "2026-12" -> "Dec" */
export const monthAbbr = (month: Month) => {
  const [y, m] = parseMonth(month);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short' });
};

/** First and last date of a month, for range queries on transactions. */
export const monthRange = (month: Month): [ISODate, ISODate] => [`${month}-01`, `${month}-31`];

/** The date a fixed expense falls due in a month (day 31 -> 30 Nov, 28/29 Feb). */
export const dueDate = (month: Month, dueDay: number): ISODate =>
  `${month}-${pad(Math.min(dueDay, daysInMonth(month)))}`;

export const daysFrom = (a: ISODate, b: ISODate) =>
  Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86_400_000);

/** "2026-12-19" -> "19 Dec" */
export const dayMonth = (d: ISODate) =>
  parseDate(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** Relative label used in lists: "Today", "Yesterday", "Sat, 19 Dec". */
export function dayLabel(d: ISODate): string {
  const diff = daysFrom(d, todayISO());
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  const date = parseDate(d);
  const opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };
  if (date.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return date.toLocaleDateString('en-IN', opts);
}

/** "Today", "Yesterday" or "19 Dec 2026" — used for the date row in forms. */
export function dateFieldLabel(d: ISODate): string {
  const diff = daysFrom(d, todayISO());
  if (diff === 0) return `Today, ${dayMonth(d)}`;
  if (diff === 1) return `Yesterday, ${dayMonth(d)}`;
  return parseDate(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** 1 -> "1st", 22 -> "22nd" */
export function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return n + s;
}
