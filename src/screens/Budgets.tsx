import MonthSwitcher from './MonthSwitcher';
import Placeholder from './Placeholder';
import type { ScreenProps } from './types';

export default function Budgets(props: ScreenProps) {
  return (
    <Placeholder
      title="Budgets"
      items={['Progress bar per category', 'Spent, remaining, over-budget warning', 'Edit budget (applies from this month on)']}
    >
      <MonthSwitcher {...props} />
    </Placeholder>
  );
}
