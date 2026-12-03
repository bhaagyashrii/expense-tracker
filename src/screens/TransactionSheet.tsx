import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../db';
import { deleteTransaction, restoreTransaction, saveTransaction } from '../data/actions';
import { formatINR, groupDigits } from '../lib/money';
import { dateFieldLabel, monthName, monthOf, todayISO } from '../lib/month';
import { useApp } from '../ui/app-context';
import { Dot } from '../ui/common';
import { Backspace, Calendar, Close, Pencil } from '../ui/icons';
import { Sheet } from '../ui/Sheet';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const;

/** Add / edit an expense. Amount first, then category; date and note optional. */
export default function TransactionSheet() {
  const { txSheet, closeTransaction, toast, confirm } = useApp();
  const editing = txSheet.tx;

  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []);
  const lastCategory = useLiveQuery(() => db.meta.get('lastCategory'), []);

  const [amount, setAmount] = useState(editing ? centsToString(editing.amount) : '');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? '');
  const [date, setDate] = useState(editing?.date ?? todayISO());
  const [note, setNote] = useState(editing?.note ?? '');

  // Choose a default category: the last one used, else the first.
  const active = (categories ?? []).filter((c) => !c.archived || c.id === editing?.categoryId);
  useEffect(() => {
    if (categoryId || !categories) return;
    const last = lastCategory?.value as string | undefined;
    const pick = active.find((c) => c.id === last) ?? active[0];
    if (pick) setCategoryId(pick.id);
  }, [categories, lastCategory]); // eslint-disable-line react-hooks/exhaustive-deps

  const press = (k: (typeof KEYS)[number]) => {
    navigator.vibrate?.(5);
    setAmount((a) => {
      if (k === 'back') return a.slice(0, -1);
      if (k === '.') return a.includes('.') ? a : (a || '0') + '.';
      const [int, dec] = a.split('.');
      if (dec !== undefined && dec.length >= 2) return a;
      if (dec === undefined && int.length >= 8) return a;
      if (a === '0') return k;
      return a + k;
    });
  };

  const paise = Math.round(parseFloat(amount || '0') * 100);
  const canSave = paise > 0 && !!categoryId;

  const save = async () => {
    if (!canSave) return;
    await saveTransaction({ id: editing?.id, amount: paise, categoryId, date, note: note.trim() });
    closeTransaction();
    toast(editing ? 'Changes saved' : 'Transaction saved');
  };

  const remove = async () => {
    if (!editing) return;
    const label = editing.note || active.find((c) => c.id === editing.categoryId)?.name || 'This transaction';
    const ok = await confirm({
      title: 'Delete this transaction?',
      message: `${label} · ${formatINR(editing.amount)} will be removed from ${monthName(monthOf(editing.date))}.`,
      confirm: 'Delete', destructive: true,
    });
    if (!ok) return;
    const t = await deleteTransaction(editing.id);
    closeTransaction();
    toast('Transaction deleted', t ? () => restoreTransaction(t) : undefined);
  };

  const [int, dec] = amount.split('.');
  const display = groupDigits(int || '0') + (dec !== undefined ? '.' + dec : '');

  return (
    <Sheet tall onClose={closeTransaction} label={editing ? 'Edit expense' : 'Add expense'}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 44, marginTop: 4 }}>
        <button className="round-btn soft" aria-label="Close" onClick={closeTransaction}><Close size={18} /></button>
        <div style={{ fontSize: 17, fontWeight: 600 }}>{editing ? 'Edit expense' : 'Add expense'}</div>
        {editing
          ? <button className="link-btn" style={{ color: 'var(--bad)', fontWeight: 500, fontSize: 16, width: 58, justifyContent: 'flex-end' }} onClick={remove}>Delete</button>
          : <span style={{ width: 44 }} />}
      </div>

      <div style={{ textAlign: 'center', padding: '14px 0 10px' }} aria-live="polite">
        <div style={{ fontSize: amount.length > 9 ? 46 : 58, fontWeight: 700, letterSpacing: -1.6, lineHeight: 1.05, color: amount ? 'var(--text)' : 'var(--text3)' }}>
          <span style={{ fontSize: 36, fontWeight: 600, color: 'var(--text3)', marginRight: 6, verticalAlign: 8 }}>₹</span>{display}
        </div>
      </div>

      <div className="chips" role="radiogroup" aria-label="Category" style={{ paddingBottom: 14 }}>
        {active.map((c) => (
          <button key={c.id} className="chip" role="radio" aria-checked={c.id === categoryId} onClick={() => setCategoryId(c.id)}>
            <Dot color={c.color} />{c.name}
          </button>
        ))}
      </div>

      <div style={{ background: 'var(--surface2)', borderRadius: 16 }}>
        <label className="row date-row" style={{ height: 52, padding: '0 14px' }}>
          <Calendar size={20} style={{ color: 'var(--text2)' }} />
          <span className="grow">Date</span>
          <span style={{ color: 'var(--accent)', fontWeight: 500 }}>{dateFieldLabel(date)}</span>
          <input type="date" value={date} max="2099-12-31" aria-label="Date" onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
        <div style={{ height: 1, background: 'var(--line)', marginLeft: 46 }} />
        <label className="row" style={{ height: 52, padding: '0 14px' }}>
          <Pencil size={20} style={{ color: 'var(--text2)' }} />
          <input type="text" placeholder="Add a note (optional)" value={note} maxLength={80} aria-label="Note"
            onChange={(e) => setNote(e.target.value)} enterKeyHint="done"
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            style={{ flex: 1, border: 0, background: 'transparent', fontSize: 16, outline: 'none', minWidth: 0 }} />
        </label>
      </div>

      <div style={{ flex: 1, minHeight: 8 }} />
      <div className="keypad">
        {KEYS.map((k) => (
          <button key={k} aria-label={k === 'back' ? 'Backspace' : k === '.' ? 'Decimal point' : k} onClick={() => press(k)}>
            {k === 'back' ? <Backspace size={26} /> : k}
          </button>
        ))}
      </div>
      <button className="btn" style={{ marginTop: 12 }} disabled={!canSave} onClick={save}>
        {editing ? 'Save changes' : 'Save'}
      </button>
    </Sheet>
  );
}

/** 54050 -> "540.5" (for editing an existing amount on the keypad) */
function centsToString(p: number) {
  const r = Math.floor(p / 100), c = p % 100;
  return c ? `${r}.${String(c).padStart(2, '0').replace(/0$/, '')}` : String(r);
}
