import { AppProvider, useApp, type Tab } from './ui/app-context';
import { CalendarCheck, Home as HomeIcon, List, Pie, Plus, Sliders } from './ui/icons';
import Home from './screens/Home';
import Transactions from './screens/Transactions';
import Fixed from './screens/Fixed';
import FixedDetail from './screens/FixedDetail';
import FixedEdit from './screens/FixedEdit';
import Budgets from './screens/Budgets';
import Settings from './screens/Settings';
import Categories from './screens/Categories';
import TransactionSheet from './screens/TransactionSheet';
import UpdatePrompt from './UpdatePrompt';

const TABS: { key: Tab; label: string; Icon: typeof HomeIcon; Screen: () => React.JSX.Element }[] = [
  { key: 'home', label: 'Home', Icon: HomeIcon, Screen: Home },
  { key: 'activity', label: 'Activity', Icon: List, Screen: Transactions },
  { key: 'fixed', label: 'Fixed', Icon: CalendarCheck, Screen: Fixed },
  { key: 'budgets', label: 'Budgets', Icon: Pie, Screen: Budgets },
  { key: 'settings', label: 'Settings', Icon: Sliders, Screen: Settings },
];

export default function App() {
  return (
    <AppProvider>
      <Shell />
      <UpdatePrompt />
    </AppProvider>
  );
}

function Shell() {
  const { tab, setTab, page, txSheet, openTransaction } = useApp();

  let content: React.ReactNode;
  let showTabs = true;
  switch (page.name) {
    case 'fixedDetail': content = <FixedDetail id={page.id} />; break;
    case 'fixedEdit': content = <FixedEdit id={page.id} key={page.id ?? 'new'} />; showTabs = false; break;
    case 'categories': content = <Categories />; showTabs = false; break;
    default: {
      const { Screen } = TABS.find((t) => t.key === tab)!;
      content = <Screen />;
    }
  }

  return (
    <>
      <main>{content}</main>
      {showTabs && (
        <>
          <button className="fab" aria-label="Add transaction" onClick={() => openTransaction()}><Plus size={28} /></button>
          <nav className="tabbar" aria-label="Main">
            {TABS.map(({ key, label, Icon }) => (
              <button key={key} className={key === tab ? 'active' : ''} aria-current={key === tab ? 'page' : undefined}
                onClick={() => setTab(key)}>
                <Icon size={26} />{label}
              </button>
            ))}
          </nav>
        </>
      )}
      {txSheet.open && <TransactionSheet key={txSheet.tx?.id ?? 'new'} />}
    </>
  );
}
