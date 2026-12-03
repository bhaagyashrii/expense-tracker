import MonthSwitcher from './MonthSwitcher';
import Placeholder from './Placeholder';
import type { ScreenProps } from './types';

export default function Fixed(props: ScreenProps) {
  return (
    <Placeholder
      title="Fixed expenses"
      items={[
        "This month's checklist — tap to mark paid",
        'Add / edit fixed expenses (change amount from a given month)',
        'Payment history per item',
      ]}
    >
      <MonthSwitcher {...props} />
    </Placeholder>
  );
}
