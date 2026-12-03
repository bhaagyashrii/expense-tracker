import { useState } from 'react';
import { currentMonth } from './lib/month';
import Home from './screens/Home';
import Transactions from './screens/Transactions';
import Fixed from './screens/Fixed';
import Budgets from './screens/Budgets';
import Settings from './screens/Settings';
import UpdatePrompt from './UpdatePrompt';

const TABS = [
  { key: 'home', label: 'Home', Screen: Home },
  { key: 'transactions', label: 'Activity', Screen: Transactions },
  { key: 'fixed', label: 'Fixed', Screen: Fixed },
  { key: 'budgets', label: 'Budgets', Screen: Budgets },
  { key: 'settings', label: 'Settings', Screen: Settings },
] as const;

type TabKey = (typeof TABS)[number]['key'];

export default function App() {
  const [tab, setTab] = useState<TabKey>('home');
  // The selected month is shared by every screen, so switching tabs keeps context.
  const [month, setMonth] = useState(currentMonth());
  const { Screen } = TABS.find((t) => t.key === tab)!;

  return (
    <div className="app">
      <main className="content">
        <Screen month={month} setMonth={setMonth} />
      </main>

      <button className="fab" aria-label="Add transaction" onClick={() => alert('Add transaction — coming with the designs')}>
        +
      </button>

      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.key} className={t.key === tab ? 'active' : ''} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </nav>

      <UpdatePrompt />
    </div>
  );
}
