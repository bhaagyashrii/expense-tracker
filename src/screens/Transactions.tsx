import MonthSwitcher from './MonthSwitcher';
import Placeholder from './Placeholder';
import type { ScreenProps } from './types';

export default function Transactions(props: ScreenProps) {
  return (
    <Placeholder
      title="Activity"
      items={['Transactions grouped by day', 'Filter by category', 'Tap to edit, swipe to delete']}
    >
      <MonthSwitcher {...props} />
    </Placeholder>
  );
}
