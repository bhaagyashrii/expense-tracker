import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { BACKUP_REMINDER_DAYS, isStandalone, storageProtected } from '../lib/environment';
import { db, amountForMonth, type ExtraIncome, type IncomeSource } from '../db';
import { addExtraIncome, deleteExtraIncome, saveSalary } from '../data/actions';
import { formatINR } from '../lib/money';
import { addMonths, currentMonth, dateFieldLabel, dayMonth, monthShort, todayISO } from '../lib/month';
import { colorVar } from '../lib/palette';
import { useApp } from '../ui/app-context';
import { MoneyInput, MonthGrid, useMoneyField } from '../ui/common';
import { Check, ChevronRight, Lock, Plus, Warning } from '../ui/icons';
import { Sheet, SheetHead } from '../ui/Sheet';
import { BackupSheet, ExportSheet, useRestore } from './BackupSheets';
import DropboxSheet, { DropboxRow } from './DropboxSheet';

export default function Settings() {
  const { push, confirm, toast } = useApp();
  const salary = useLiveQuery(() => db.incomeSources.toArray().then((a) => a[0] ?? null), []);
  const extras = useLiveQuery(() => db.extraIncome.orderBy('date').reverse().limit(5).toArray(), []);
  const categories = useLiveQuery(() => db.categories.orderBy('order').toArray(), []);
  const lastBackup = useLiveQuery(() => db.meta.get('lastBackup').then((m) => (m?.value as number) ?? null), []);
  const [sheet, setSheet] = useState<'salary' | 'extra' | 'backup' | 'export' | 'dropbox' | null>(null);
  const restore = useRestore();

  const active = (categories ?? []).filter((c) => !c.archived);
  const cur = currentMonth();

  const removeExtra = async (e: ExtraIncome) => {
    const ok = await confirm({ title: 'Remove this income?', message: `${e.note || 'Extra income'} · ${formatINR(e.amount)} on ${dayMonth(e.date)}.`, confirm: 'Remove', destructive: true });
    if (!ok) return;
    await deleteExtraIncome(e.id);
    toast('Income removed', () => db.extraIncome.put(e));
  };

  return (
    <div className="screen" style={{ gap: 16 }}>
      <h1 className="large-title">Settings</h1>

      <div className="group">
        <div className="section-label">Income</div>
        <div className="list">
          <button className="row" style={{ minHeight: 60 }} onClick={() => setSheet('salary')}>
            <span className="grow">
              Monthly salary
              <span className="sub">{salary ? `Every month since ${monthShort(salary.startMonth)}` : 'Not set yet'}</span>
            </span>
            <span className="value" style={{ fontWeight: 600, color: salary ? undefined : 'var(--accent)' }}>
              {salary ? formatINR(amountForMonth(salary.amounts, cur)) : 'Add'}
            </span>
            <ChevronRight size={16} className="chev" />
          </button>
          {(extras ?? []).map((e) => (
            <button key={e.id} className="row" style={{ minHeight: 56 }} onClick={() => removeExtra(e)}>
              <span className="grow">{e.note || 'Extra income'}<span className="sub">Extra income · {dayMonth(e.date)}</span></span>
              <span className="ok" style={{ fontWeight: 600 }}>{formatINR(e.amount, { sign: true })}</span>
            </button>
          ))}
          <button className="row action" style={{ minHeight: 52, gap: 10 }} onClick={() => setSheet('extra')}><Plus size={18} />Add extra income</button>
        </div>
      </div>

      <div className="list">
        <button className="row" onClick={() => push({ name: 'categories' })}>
          <span style={{ display: 'flex', gap: 3 }}>
            {active.slice(0, 3).map((c) => <span key={c.id} className="dot" style={{ width: 8, height: 8, background: colorVar(c.color) }} />)}
          </span>
          <span className="grow">Categories</span>
          <span className="faint" style={{ fontSize: 15 }}>{active.length} active</span>
          <ChevronRight size={16} className="chev" />
        </button>
      </div>

      <div className="group">
        <div className="section-label">Backup &amp; export</div>
        <div className="list">
          <BackupStatus last={lastBackup} />
          <DropboxRow onOpen={() => setSheet('dropbox')} />
          <button className="row" onClick={() => setSheet('backup')}><span className="grow">Back up all data</span><ChevronRight size={16} className="chev" /></button>
          <button className="row" onClick={() => setSheet('export')}><span className="grow">Export monthly report (Excel)</span><ChevronRight size={16} className="chev" /></button>
          <button className="row danger" onClick={restore}><span className="grow">Restore from backup</span></button>
        </div>
      </div>

      <div className="group">
        <div className="section-label">About</div>
        <div className="list">
          <div className="row" style={{ minHeight: 50 }}><span className="grow">Version</span><span className="faint">{__APP_VERSION__}</span></div>
          <StorageRow />
          <div className="row muted" style={{ minHeight: 50, gap: 10, fontSize: 15 }}><Lock size={18} className="accent" />Your data is stored only on this iPhone.</div>
        </div>
      </div>

      {sheet === 'salary' && <SalarySheet salary={salary ?? undefined} onClose={() => setSheet(null)} />}
      {sheet === 'extra' && <ExtraIncomeSheet onClose={() => setSheet(null)} />}
      {sheet === 'backup' && <BackupSheet onClose={() => setSheet(null)} />}
      {sheet === 'export' && <ExportSheet onClose={() => setSheet(null)} />}
      {sheet === 'dropbox' && <DropboxSheet onClose={() => setSheet(null)} />}
    </div>
  );
}

/** Where Pocki is running and whether iOS protects its storage. */
function StorageRow() {
  const [prot, setProt] = useState<boolean | null | undefined>(undefined);
  useEffect(() => { storageProtected().then(setProt); }, []);
  const standalone = isStandalone();
  return (
    <div className="row" style={{ minHeight: 56 }}>
      <span className="grow">
        Storage
        <span className="sub">{standalone ? 'Home Screen app' : 'Browser tab — data is separate from the Home Screen app'}</span>
      </span>
      <span style={{ fontSize: 15, fontWeight: 500, color: prot ? 'var(--ok)' : prot === false ? 'var(--warn)' : 'var(--text3)' }}>
        {prot === undefined ? '…' : prot ? 'Protected' : prot === false ? 'Not protected' : 'Unknown'}
      </span>
    </div>
  );
}

/** "Last backup: 12 days ago" — turns into a warning after 7 days. */
function BackupStatus({ last }: { last?: number | null }) {
  if (last === undefined) return <div className="row" style={{ minHeight: 48 }} />;
  const days = last ? Math.floor((Date.now() - last) / 86_400_000) : null;
  const stale = days === null || days >= BACKUP_REMINDER_DAYS;
  const when = days === null ? '' : days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  return (
    <div className="row" style={{ minHeight: 48, gap: 10, background: stale ? 'var(--warn-soft)' : undefined }}>
      {stale ? <Warning size={18} className="warn" /> : <Check size={18} stroke={2} className="ok" />}
      <span className={stale ? 'warn' : 'ok'} style={{ flex: 1, fontSize: 15, fontWeight: 500 }}>
        {days === null ? 'No backup yet — back up now' : `Last backup: ${when}${stale ? ' — back up now' : ''}`}
      </span>
    </div>
  );
}

function SalarySheet({ salary, onClose }: { salary?: IncomeSource; onClose: () => void }) {
  const { toast } = useApp();
  const cur = currentMonth();
  const currentAmount = salary ? amountForMonth(salary.amounts, cur) : null;
  const field = useMoneyField(currentAmount);
  const [from, setFrom] = useState(cur);
  const changed = field.valid && field.paise !== currentAmount;
  // New salary: allow starting a couple of months back. Change: this month onward.
  const months = Array.from({ length: 6 }, (_, i) => addMonths(cur, salary ? i : i - 2));

  const save = async () => {
    if (!field.valid) return;
    await saveSalary(field.paise!, from);
    onClose();
    toast('Salary saved');
  };

  return (
    <Sheet onClose={onClose} label="Monthly salary">
      <SheetHead title="Monthly salary" sub="Counted as income every month" onClose={onClose} />
      <label className="field">
        <span className="field-label">Amount</span>
        <MoneyInput label="Monthly salary" value={field.text} onChange={field.setText} autoFocus={!salary} />
      </label>
      {(changed || !salary) && (
        <div className="field">
          <span className="field-label">{salary ? 'Apply new amount from' : 'Starting from'}</span>
          <MonthGrid months={months} value={from} onChange={setFrom} />
          {salary && <span className="field-hint">Earlier months keep {formatINR(currentAmount!)}.</span>}
        </div>
      )}
      <button className="btn" disabled={!field.valid || (!!salary && !changed)} onClick={save}>
        {salary && changed ? `Apply from ${monthShort(from)}` : 'Save'}
      </button>
    </Sheet>
  );
}

function ExtraIncomeSheet({ onClose }: { onClose: () => void }) {
  const { toast } = useApp();
  const field = useMoneyField();
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayISO());

  const save = async () => {
    if (!field.valid) return;
    await addExtraIncome({ amount: field.paise!, note: note.trim(), date });
    onClose();
    toast('Income added');
  };

  return (
    <Sheet onClose={onClose} label="Add extra income">
      <SheetHead title="Extra income" sub="A one-off, like a bonus or refund" onClose={onClose} />
      <label className="field">
        <span className="field-label">Amount</span>
        <MoneyInput label="Amount" value={field.text} onChange={field.setText} autoFocus />
      </label>
      <label className="field">
        <span className="field-label">Note</span>
        <span className="input-box"><input type="text" value={note} placeholder="e.g. Diwali bonus" maxLength={60} onChange={(e) => setNote(e.target.value)} /></span>
      </label>
      <label className="row date-row" style={{ height: 52, borderRadius: 16, background: 'var(--surface2)', padding: '0 14px' }}>
        <span className="grow">Received on</span>
        <span className="accent" style={{ fontWeight: 500 }}>{dateFieldLabel(date)}</span>
        <input type="date" value={date} aria-label="Received on" onChange={(e) => e.target.value && setDate(e.target.value)} />
      </label>
      <button className="btn" disabled={!field.valid} onClick={save}>Add income</button>
    </Sheet>
  );
}
