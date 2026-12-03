import type { Month } from '../lib/month';

export interface ScreenProps {
  month: Month;
  setMonth: (m: Month) => void;
}
