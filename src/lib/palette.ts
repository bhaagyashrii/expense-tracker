// Category colours are stored by name, not hex, so each one can have a
// light-mode and a dark-mode shade (defined as --c-<name> in styles.css).
export const PALETTE = [
  'lavender', 'sky', 'coral', 'rose', 'teal',
  'green', 'amber', 'plum', 'indigo', 'slate',
] as const;

export type ColorName = (typeof PALETTE)[number];

export const colorVar = (c: string) => `var(--c-${c})`;
