// All money is stored as whole paise (₹1 = 100). Integers avoid the rounding
// errors you get from decimal arithmetic (0.1 + 0.2 !== 0.3 in JavaScript).
export type Paise = number;

export const toPaise = (rupees: number): Paise => Math.round(rupees * 100);
export const toRupees = (paise: Paise): number => paise / 100;

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

/** 1234567 paise -> "₹12,345.67" (Indian digit grouping) */
export const formatINR = (paise: Paise): string => inr.format(toRupees(paise));
