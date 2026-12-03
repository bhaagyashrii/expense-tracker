import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import MonthSwitcher from './MonthSwitcher';
import Placeholder from './Placeholder';
import type { ScreenProps } from './types';

export default function Home(props: ScreenProps) {
  const categoryCount = useLiveQuery(() => db.categories.count(), []);

  return (
    <Placeholder
      title="Dashboard"
      items={[
        'Income, total spent, money left',
        'Fixed expenses: paid vs pending',
        'Budgets close to or over limit',
        'Recent transactions',
      ]}
    >
      <MonthSwitcher {...props} />
      <div className="card">
        <p className="muted">Local storage check</p>
        <p>{categoryCount ?? '…'} categories saved on this device</p>
      </div>
    </Placeholder>
  );
}
