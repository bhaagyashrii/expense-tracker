import { useEffect, useRef, useState } from 'react';
import { createBackup, markBackedUp, parseBackup, restoreBackup, BackupError } from '../data/backup';
import { createMonthReport } from '../data/excel';
import { fileSize, saveFile } from '../lib/share';
import { addMonths, monthLabel, type Month } from '../lib/month';
import { useApp } from '../ui/app-context';
import { ChevronLeft, ChevronRight } from '../ui/icons';
import { Sheet, SheetHead } from '../ui/Sheet';

/*
 * Files are prepared as soon as a sheet opens, and the "Save" button then hands
 * the ready file to the iOS share sheet straight away. iOS only allows sharing
 * immediately after a tap, so preparing first makes saving reliable.
 */

export function BackupSheet({ onClose }: { onClose: () => void }) {
  const { toast } = useApp();
  const [ready, setReady] = useState<Awaited<ReturnType<typeof createBackup>> | null>(null);
  const [error, setError] = useState('');

  useEffect(() => { createBackup().then(setReady).catch((e) => setError(String(e))); }, []);

  const save = async () => {
    if (!ready) return;
    try {
      if ((await saveFile(ready.file)) === 'cancelled') return;
      await markBackedUp();
      onClose();
      toast('Backup saved');
    } catch (e) { setError((e as Error).message); }
  };

  const c = ready?.counts;
  return (
    <Sheet onClose={onClose} label="Back up all data">
      <SheetHead title="Back up all data" sub="One file with everything in Pocki" onClose={onClose} />
      <div className="list" style={{ background: 'var(--surface2)', boxShadow: 'none', borderRadius: 16 }}>
        <div className="row" style={{ minHeight: 52 }}>
          <span className="grow" style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ready ? ready.file.name : 'Preparing…'}</span>
          {ready && <span className="faint" style={{ fontSize: 14 }}>{fileSize(ready.file.size)}</span>}
        </div>
        {c && (
          <div className="row muted" style={{ minHeight: 48, fontSize: 14 }}>
            {c.transactions.length} transactions · {c.fixedExpenses.length} fixed expenses · {c.fixedPayments.length} payments · {c.categories.length} categories · {c.budgets.length} budget settings
          </div>
        )}
      </div>
      <div className="field-hint">Choose <b>Save to Files</b> and pick iCloud Drive or On My iPhone. Each backup is a complete copy — keep the latest few.</div>
      {error && <div className="bad" style={{ fontSize: 14 }}>{error}</div>}
      <button className="btn" disabled={!ready} onClick={save}>Save backup file</button>
    </Sheet>
  );
}

export function ExportSheet({ onClose }: { onClose: () => void }) {
  const { month: viewed, toast } = useApp();
  const [month, setMonth] = useState<Month>(viewed);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const latest = useRef(month);

  useEffect(() => {
    latest.current = month;
    setFile(null);
    setError('');
    createMonthReport(month)
      .then((f) => { if (latest.current === month) setFile(f); })
      .catch((e) => setError('Couldn’t create the report: ' + (e as Error).message));
  }, [month]);

  const save = async () => {
    if (!file) return;
    try {
      if ((await saveFile(file)) === 'saved') { onClose(); toast('Report saved'); }
    } catch (e) { setError((e as Error).message); }
  };

  return (
    <Sheet onClose={onClose} label="Export monthly report">
      <SheetHead title="Monthly report" sub="Excel workbook for one month" onClose={onClose} />
      <div className="month-switcher" style={{ background: 'var(--surface2)', borderRadius: 16, height: 56, padding: '0 6px' }}>
        <button className="round-btn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft /></button>
        <span className="title">{monthLabel(month)}</span>
        <button className="round-btn" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight /></button>
      </div>
      <div className="field-hint">
        Sheets: <b>Summary</b>, <b>Fixed expenses</b>, <b>Transactions</b> and <b>Budgets</b>.
        This is a report for reading — to be able to restore your data, use <b>Back up all data</b>.
      </div>
      {error && <div className="bad" style={{ fontSize: 14 }}>{error}</div>}
      <button className="btn" disabled={!file} onClick={save}>
        {file ? `Save ${file.name.replace('.xlsx', '')} (${fileSize(file.size)})` : 'Preparing…'}
      </button>
    </Sheet>
  );
}

/** Returns a function that opens the file picker and restores a backup after confirmation. */
export function useRestore() {
  const { confirm, toast } = useApp();
  return () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      let parsed: ReturnType<typeof parseBackup>;
      try {
        parsed = parseBackup(await f.text());
      } catch (e) {
        const msg = e instanceof BackupError ? e.message : 'The file couldn’t be read.';
        await confirm({ title: 'Couldn’t restore', message: `${msg} Nothing was changed.`, confirm: 'OK', noCancel: true });
        return;
      }
      const n = parsed.data.transactions.length;
      const ok = await confirm({
        title: 'Replace all your data?',
        message: <>Restoring <b style={{ color: 'var(--text)' }}>{f.name.replace(/\.json$/, '')}</b> ({n} transaction{n === 1 ? '' : 's'}) erases everything currently on this iPhone. This can’t be undone.</>,
        confirm: 'Replace my data', destructive: true, warningIcon: true,
      });
      if (!ok) return;
      try {
        await restoreBackup(parsed.data);
        toast('Data restored');
      } catch (e) {
        await confirm({ title: 'Couldn’t restore', message: `${(e as Error).message}. Your existing data was kept.`, confirm: 'OK', noCancel: true });
      }
    };
    input.click();
  };
}
