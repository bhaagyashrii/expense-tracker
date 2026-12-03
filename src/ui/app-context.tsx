// App-wide services any screen can use: navigation, the selected month,
// toasts (with Undo), confirmation dialogs and the "add transaction" sheet.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Transaction } from '../db';
import { currentMonth, type Month } from '../lib/month';
import { Check, Warning } from './icons';

export type Tab = 'home' | 'activity' | 'fixed' | 'budgets' | 'settings';
export type Page =
  | { name: 'tab' }
  | { name: 'fixedDetail'; id: string }
  | { name: 'fixedEdit'; id?: string }
  | { name: 'categories' };

interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirm: string;
  destructive?: boolean;
  warningIcon?: boolean;
  noCancel?: boolean; // a simple message with only an OK button
}

interface AppApi {
  tab: Tab;
  setTab: (t: Tab) => void;
  page: Page;
  push: (p: Page) => void;
  back: () => void;
  month: Month;
  setMonth: (m: Month) => void;
  toast: (message: string, undo?: () => void) => void;
  confirm: (o: ConfirmOptions) => Promise<boolean>;
  openTransaction: (t?: Transaction) => void;
  txSheet: { open: boolean; tx?: Transaction };
  closeTransaction: () => void;
}

const Ctx = createContext<AppApi>(null!);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }: { children: ReactNode }) {
  const [tab, setTabState] = useState<Tab>('home');
  const [stack, setStack] = useState<Page[]>([{ name: 'tab' }]);
  const [month, setMonth] = useState(currentMonth());
  const [toastState, setToastState] = useState<{ id: number; message: string; undo?: () => void } | null>(null);
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [txSheet, setTxSheet] = useState<{ open: boolean; tx?: Transaction }>({ open: false });
  const timer = useRef<number>(undefined);

  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    setStack([{ name: 'tab' }]);
    window.scrollTo(0, 0);
  }, []);
  const push = useCallback((p: Page) => { setStack((s) => [...s, p]); window.scrollTo(0, 0); }, []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);

  const toast = useCallback((message: string, undo?: () => void) => {
    window.clearTimeout(timer.current);
    setToastState({ id: Date.now(), message, undo });
    timer.current = window.setTimeout(() => setToastState(null), undo ? 5000 : 2500);
  }, []);

  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setDialog({ ...o, resolve })), []);
  const answer = (v: boolean) => { dialog?.resolve(v); setDialog(null); };

  // Keep track of the on-screen keyboard so bottom sheets can sit above it.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty('--kb', `${kb}px`);
    };
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); };
  }, []);

  const page = stack[stack.length - 1];
  const hasTabs = page.name === 'tab' || page.name === 'fixedDetail';

  const api: AppApi = {
    tab, setTab, page, push, back, month, setMonth, toast, confirm, txSheet,
    openTransaction: (tx) => setTxSheet({ open: true, tx }),
    closeTransaction: () => setTxSheet({ open: false }),
  };

  return (
    <Ctx.Provider value={api}>
      {children}
      {toastState && createPortal(
        <div key={toastState.id} className={'toast' + (hasTabs ? '' : ' no-tabs')} role="status">
          {!toastState.undo && <Check size={20} stroke={2.2} />}
          <span>{toastState.message}</span>
          {toastState.undo && (
            <button onClick={() => { toastState.undo!(); setToastState(null); }}>Undo</button>
          )}
        </div>,
        document.body,
      )}
      {dialog && createPortal(
        <div className="dialog-wrap" onClick={(e) => e.target === e.currentTarget && answer(false)}>
          <div className="dialog" role="alertdialog" aria-label={dialog.title}>
            <div className="body">
              {dialog.warningIcon && <div className="warn-icon"><Warning size={22} /></div>}
              <div className="title">{dialog.title}</div>
              {dialog.message && <div className="msg">{dialog.message}</div>}
            </div>
            <button className={dialog.destructive ? 'destructive' : 'primary'} onClick={() => answer(true)}>{dialog.confirm}</button>
            {!dialog.noCancel && <button onClick={() => answer(false)}>Cancel</button>}
          </div>
        </div>,
        document.body,
      )}
    </Ctx.Provider>
  );
}
