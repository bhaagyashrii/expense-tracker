// All money is stored as whole paise (₹1 = 100). Integers avoid the rounding
// errors you get from decimal arithmetic (0.1 + 0.2 !== 0.3 in JavaScript).
export type Paise = number;

const grouping = new Intl.NumberFormat('en-IN');

/** "1234567" -> "12,34,567" (Indian digit grouping). */
export const groupDigits = (intPart: string) => grouping.format(Number(intPart || '0'));

/** 1234567 paise -> "₹12,345.67"; whole rupees drop the decimals: "₹540". */
export function formatINR(paise: Paise, opts: { sign?: boolean } = {}): string {
  const neg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  const body = '₹' + grouping.format(rupees) + (rem ? '.' + String(rem).padStart(2, '0') : '');
  if (neg) return '−' + body; // proper minus sign, as in the design
  return opts.sign ? '+' + body : body;
}

/** Plain number for an input field: 2800000 -> "28,000". */
export const formatPlain = (paise: Paise) => formatINR(paise).slice(1);

/** Parse what the user typed ("28,000.5") into paise. Returns null if invalid. */
export function parseRupees(text: string): Paise | null {
  const clean = text.replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  return Math.round(parseFloat(clean) * 100);
}

/** Live-format an amount while typing in a text field, keeping up to 2 decimals. */
export function formatTyping(text: string): string {
  let clean = text.replace(/[^\d.]/g, '');
  const dot = clean.indexOf('.');
  if (dot !== -1) clean = clean.slice(0, dot + 1) + clean.slice(dot + 1).replace(/\./g, '').slice(0, 2);
  const [int, dec] = clean.split('.');
  const intFmt = int ? groupDigits(int.slice(0, 9)) : dec !== undefined ? '0' : '';
  return dec !== undefined ? `${intFmt}.${dec}` : intFmt;
}
