import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db } from '../db';
import { runBackup } from '../data/autobackup';
import { parseBackup, restoreBackup } from '../data/backup';
import {
  LATEST, disconnect, download, finishSignIn, listDaily, saveConn, startSignIn,
  type CloudFile, type DropboxConn, type DropboxStatus,
} from '../data/dropbox';
import { WrongPassword, decryptWithPassword, deriveKey, randomBytes, readEnvelope, toB64 } from '../lib/crypto';
import { useApp } from '../ui/app-context';
import { Check, Warning } from '../ui/icons';
import { Sheet, SheetHead } from '../ui/Sheet';

const MIN_PASSWORD = 8;

/** Settings row summarising Dropbox auto-backup. */
export function DropboxRow({ onOpen }: { onOpen: () => void }) {
  const conn = useLiveQuery(() => db.meta.get('dropbox').then((m) => m?.value as DropboxConn | undefined), []);
  const status = useLiveQuery(() => db.meta.get('dropboxStatus').then((m) => (m?.value as DropboxStatus) ?? {}), []);
  let sub = 'Off — tap to set up';
  let color = 'var(--text3)';
  if (conn) {
    if (status?.needsReconnect) { sub = 'Disconnected — tap to reconnect'; color = 'var(--bad)'; }
    else if (status?.error) { sub = status.error; color = 'var(--warn)'; }
    else if (status?.lastSync) { sub = `On · last saved ${ago(status.lastSync)}`; color = 'var(--ok)'; }
    else { sub = 'On'; color = 'var(--ok)'; }
  }
  return (
    <button className="row" style={{ minHeight: 60 }} onClick={onOpen}>
      <span className="grow">
        Auto-backup to Dropbox
        <span className="sub" style={{ color }}>{sub}</span>
      </span>
      <span className="chev">›</span>
    </button>
  );
}

export function ago(t: number) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

export default function DropboxSheet({ onClose }: { onClose: () => void }) {
  const conn = useLiveQuery(() => db.meta.get('dropbox').then((m) => (m?.value as DropboxConn | undefined) ?? null), []);
  if (conn === undefined) return null;
  return conn ? <Connected conn={conn} onClose={onClose} /> : <Setup onClose={onClose} />;
}

/* ---------- Setup: open Dropbox → paste code → password → (restore?) ---------- */

type Tokens = Awaited<ReturnType<typeof finishSignIn>>;

function Setup({ onClose }: { onClose: () => void }) {
  const { toast, confirm } = useApp();
  const [step, setStep] = useState<'intro' | 'code' | 'password' | 'restore'>('intro');
  const [code, setCode] = useState('');
  const [tokens, setTokens] = useState<Tokens | null>(null);
  const [existing, setExisting] = useState<string | null>(null); // encrypted backup already in Dropbox
  const [fresh, setFresh] = useState(false); // user chose to start over with a new password
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [restorable, setRestorable] = useState<string | null>(null); // decrypted JSON from Dropbox
  const [pending, setPending] = useState<DropboxConn | null>(null); // connection saved after the restore choice

  // iOS only opens a new window if it happens immediately on a tap, so the
  // sign-in link is prepared in advance and the button is a plain link.
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  useEffect(() => { startSignIn().then(setAuthUrl).catch((e) => setError((e as Error).message)); }, []);
  const opened = () => { setError(''); setStep('code'); };
  const OpenLink = ({ again }: { again?: boolean }) => (
    <a className={again ? 'btn text' : 'btn'} href={authUrl ?? undefined} target="_blank" rel="noopener noreferrer"
      aria-disabled={!authUrl} onClick={(e) => { if (!authUrl) e.preventDefault(); else opened(); }}
      style={{ textDecoration: 'none', ...(again ? { color: 'var(--accent)' } : {}), ...(!authUrl ? { opacity: .45 } : {}) }}>
      {authUrl ? (again ? 'Open Dropbox again' : 'Open Dropbox') : 'Preparing…'}
    </a>
  );

  const submitCode = async () => {
    setBusy(true); setError('');
    try {
      const t = await finishSignIn(code);
      setTokens(t);
      setExisting(await download(LATEST, t.accessToken));
      setStep('password');
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  const needsNew = !existing || fresh;
  const pwValid = needsNew ? pw.length >= MIN_PASSWORD && pw === pw2 : pw.length > 0;

  const submitPassword = async () => {
    if (!tokens || !pwValid) return;
    setBusy(true); setError('');
    try {
      let decrypted: string | null = null;
      if (existing && !fresh) decrypted = await decryptWithPassword(existing, pw); // throws if wrong
      const salt = randomBytes(16);
      const key = await deriveKey(pw, salt);
      const c: DropboxConn = { ...tokens, key: toB64(key), salt: toB64(salt), connectedAt: Date.now() };
      if (decrypted) {
        // Don't save the connection yet: first ask whether to restore (saving it switches this screen).
        setPending(c); setRestorable(decrypted); setStep('restore');
      } else { await saveConn(c); await runBackup(); onClose(); toast('Auto-backup is on'); }
    } catch (e) {
      setError(e instanceof WrongPassword ? 'That password doesn’t open the backup already in your Dropbox.' : (e as Error).message);
    }
    setBusy(false);
  };

  const restore = async () => {
    if (!restorable) return;
    const { data } = parseBackup(restorable);
    const ok = await confirm({
      title: 'Replace this phone’s data?',
      message: `Your Dropbox backup (${data.transactions.length} transactions) replaces everything currently in Pocki on this phone.`,
      confirm: 'Restore backup', destructive: true, warningIcon: true,
    });
    if (!ok || !pending) return;
    await restoreBackup(data);
    await saveConn(pending);
    void runBackup();
    onClose();
    toast('Restored from Dropbox · auto-backup is on');
  };

  const keepThisPhone = async () => {
    const ok = await confirm({
      title: 'Use this phone’s data?',
      message: 'The backup in your Dropbox will be replaced with what’s on this phone. Older daily backups stay in Dropbox.',
      confirm: 'Use this phone’s data', destructive: true,
    });
    if (!ok || !pending) return;
    await saveConn(pending);
    await runBackup();
    onClose();
    toast('Auto-backup is on');
  };

  return (
    <Sheet onClose={onClose} label="Auto-backup to Dropbox">
      <SheetHead title="Auto-backup to Dropbox" sub={['Step 1 of 3', 'Step 2 of 3', 'Step 3 of 3', 'Almost done'][['intro', 'code', 'password', 'restore'].indexOf(step)]} onClose={onClose} />

      {step === 'intro' && (
        <>
          <div className="muted" style={{ fontSize: 15, lineHeight: 1.45 }}>
            Pocki will save an <b style={{ color: 'var(--text)' }}>encrypted</b> backup to your Dropbox a few seconds after every change — automatically.
            It can only see its own folder (<b style={{ color: 'var(--text)' }}>Apps › Pocki</b>), never your other files.
          </div>
          <Steps items={['Tap Open Dropbox and sign in', 'Tap Allow, then Copy the code it shows', 'Come back here, paste it, and choose a password']} />
          <OpenLink />
        </>
      )}

      {step === 'code' && (
        <>
          <div className="muted" style={{ fontSize: 15, lineHeight: 1.45 }}>In Dropbox, tap <b style={{ color: 'var(--text)' }}>Allow</b>, copy the code, then tap <b style={{ color: 'var(--text)' }}>Done</b> to come back and paste it here.</div>
          <label className="field">
            <span className="field-label">Code from Dropbox</span>
            <span className="input-box"><input type="text" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Paste code" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></span>
          </label>
          {error && <div className="bad" style={{ fontSize: 14 }}>{error}</div>}
          <button className="btn" disabled={code.trim().length < 10 || busy} onClick={submitCode}>{busy ? 'Connecting…' : 'Continue'}</button>
          <OpenLink again />
        </>
      )}

      {step === 'password' && (
        <>
          {needsNew ? (
            <>
              <div className="muted" style={{ fontSize: 15, lineHeight: 1.45 }}>Choose a password to lock your backups. You’ll need it to restore on a new phone.</div>
              <div style={{ display: 'flex', gap: 10, background: 'var(--warn-soft)', borderRadius: 14, padding: 12, fontSize: 14, lineHeight: 1.4 }}>
                <span className="warn" style={{ flex: 'none' }}><Warning size={18} /></span>
                <span><b>Write it down somewhere safe.</b> If you forget it, nobody — not even Dropbox — can open your backups.</span>
              </div>
              <PasswordField label="Backup password" value={pw} onChange={setPw} hint={`At least ${MIN_PASSWORD} characters`} />
              <PasswordField label="Type it again" value={pw2} onChange={setPw2} hint={pw2 && pw !== pw2 ? 'Passwords don’t match' : undefined} bad={!!pw2 && pw !== pw2} />
            </>
          ) : (
            <>
              <div className="muted" style={{ fontSize: 15, lineHeight: 1.45 }}>
                Your Dropbox already has a Pocki backup from <b style={{ color: 'var(--text)' }}>{savedAt(existing!)}</b>. Enter its password.
              </div>
              <PasswordField label="Backup password" value={pw} onChange={setPw} />
            </>
          )}
          {error && <div className="bad" style={{ fontSize: 14 }}>{error}</div>}
          <button className="btn" disabled={!pwValid || busy} onClick={submitPassword}>{busy ? 'Please wait…' : 'Turn on auto-backup'}</button>
          {existing && !fresh && (
            <button className="btn text" style={{ fontSize: 15 }} onClick={() => { setFresh(true); setPw(''); setError(''); }}>Forgot it? Start fresh with a new password</button>
          )}
        </>
      )}

      {step === 'restore' && (
        <>
          <div className="muted" style={{ fontSize: 15, lineHeight: 1.45 }}>
            Password correct. Do you want to bring your Dropbox backup from <b style={{ color: 'var(--text)' }}>{savedAt(existing!)}</b> onto this phone?
          </div>
          <button className="btn" onClick={restore}>Restore my backup</button>
          <button className="btn secondary" style={{ background: 'var(--surface2)' }} onClick={keepThisPhone}>Keep this phone’s data instead</button>
        </>
      )}
    </Sheet>
  );
}

/* ---------- Connected: status, back up now, restore, disconnect ---------- */

function Connected({ conn, onClose }: { conn: DropboxConn; onClose: () => void }) {
  const { toast, confirm } = useApp();
  const status = useLiveQuery(() => db.meta.get('dropboxStatus').then((m) => (m?.value as DropboxStatus) ?? {}), []);
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);

  if (status?.needsReconnect) return <ReconnectNotice onClose={onClose} />;

  const now = async () => {
    setBusy(true);
    const ok = await runBackup();
    setBusy(false);
    toast(ok ? 'Backed up to Dropbox' : 'Couldn’t back up right now');
  };

  const off = async () => {
    const ok = await confirm({
      title: 'Turn off auto-backup?',
      message: 'Pocki stops saving to Dropbox. Backups already in your Dropbox are kept.',
      confirm: 'Turn off', destructive: true,
    });
    if (!ok) return;
    await disconnect();
    onClose();
    toast('Auto-backup turned off');
  };

  if (restoring) return <RestoreFromDropbox onClose={onClose} onBack={() => setRestoring(false)} />;

  return (
    <Sheet onClose={onClose} label="Auto-backup to Dropbox">
      <SheetHead title="Auto-backup to Dropbox" sub={`Connected since ${new Date(conn.connectedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`} onClose={onClose} />
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', borderRadius: 16, padding: '14px 16px', background: status?.error ? 'var(--warn-soft)' : 'var(--ok-soft)' }}>
        {status?.error ? <Warning size={20} className="warn" /> : <Check size={20} stroke={2.4} className="ok" />}
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, color: status?.error ? 'var(--warn)' : 'var(--ok)' }}>
            {status?.error ?? (status?.lastSync ? `Last saved ${ago(status.lastSync)}` : 'Waiting for first backup')}
          </div>
          <div className="muted" style={{ fontSize: 14, marginTop: 2 }}>Saves automatically a few seconds after each change.</div>
        </div>
      </div>
      <button className="btn" disabled={busy} onClick={now}>{busy ? 'Backing up…' : 'Back up now'}</button>
      <div className="list" style={{ background: 'var(--surface2)', boxShadow: 'none', borderRadius: 16 }}>
        <button className="row" onClick={() => setRestoring(true)}><span className="grow">Restore from Dropbox</span><span className="chev">›</span></button>
        <button className="row danger" onClick={off}><span className="grow">Turn off auto-backup</span></button>
      </div>
      <div className="field-hint">Files are in Dropbox › Apps › Pocki. Each day keeps its own copy in the “daily” folder.</div>
    </Sheet>
  );
}

function ReconnectNotice({ onClose }: { onClose: () => void }) {
  const { toast } = useApp();
  const reset = async () => { await disconnect(); toast('Set up auto-backup again'); };
  return (
    <Sheet onClose={onClose} label="Reconnect Dropbox">
      <SheetHead title="Dropbox disconnected" onClose={onClose} />
      <div className="muted" style={{ fontSize: 15, lineHeight: 1.45 }}>Dropbox no longer accepts Pocki’s access (it may have been removed in your Dropbox settings). Set it up again — your data on this phone is safe.</div>
      <button className="btn" onClick={reset}>Set up again</button>
    </Sheet>
  );
}

function RestoreFromDropbox({ onClose, onBack }: { onClose: () => void; onBack: () => void }) {
  const { toast, confirm } = useApp();
  const files = useLiveQuery(async () => {
    try { return { list: await listDaily() }; } catch (e) { return { error: (e as Error).message }; }
  }, []);
  const [picked, setPicked] = useState<CloudFile | null>(null);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const restore = async () => {
    if (!picked) return;
    setBusy(true); setError('');
    try {
      const text = await download(picked.path);
      if (!text) throw new Error('That backup is no longer in Dropbox');
      const { data } = parseBackup(await decryptWithPassword(text, pw));
      setBusy(false);
      const ok = await confirm({
        title: 'Replace all your data?',
        message: `The backup from ${dateName(picked.name)} (${data.transactions.length} transactions) replaces everything currently on this phone.`,
        confirm: 'Replace my data', destructive: true, warningIcon: true,
      });
      if (!ok) return;
      await restoreBackup(data);
      onClose();
      toast('Data restored from Dropbox');
    } catch (e) {
      setBusy(false);
      setError(e instanceof WrongPassword ? 'Wrong password for this backup.' : (e as Error).message);
    }
  };

  return (
    <Sheet onClose={onClose} label="Restore from Dropbox">
      <SheetHead title="Restore from Dropbox" sub="Pick a day, then enter your backup password" onClose={onClose} />
      {!files ? <div className="muted">Loading…</div>
        : 'error' in files ? <div className="bad" style={{ fontSize: 14 }}>{files.error}</div>
        : files.list!.length === 0 ? <div className="muted">No backups in Dropbox yet.</div>
        : (
          <div className="list" style={{ background: 'var(--surface2)', boxShadow: 'none', borderRadius: 16, maxHeight: 260, overflowY: 'auto' }}>
            {files.list!.slice(0, 60).map((f) => (
              <button key={f.path} className="row" onClick={() => setPicked(f)} style={{ background: picked?.path === f.path ? 'var(--accent-soft)' : undefined }}>
                <span className="grow">{dateName(f.name)}<span className="sub">Saved {new Date(f.modified).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span></span>
                {picked?.path === f.path && <Check size={18} className="accent" />}
              </button>
            ))}
          </div>
        )}
      {picked && <PasswordField label="Backup password" value={pw} onChange={setPw} />}
      {error && <div className="bad" style={{ fontSize: 14 }}>{error}</div>}
      <button className="btn" disabled={!picked || !pw || busy} onClick={restore}>{busy ? 'Opening…' : 'Restore this backup'}</button>
      <button className="btn text" style={{ color: 'var(--accent)' }} onClick={onBack}>Back</button>
    </Sheet>
  );
}

/* ---------- helpers ---------- */

function PasswordField({ label, value, onChange, hint, bad }: { label: string; value: string; onChange: (v: string) => void; hint?: string; bad?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="input-box">
        <input type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} autoComplete="new-password" />
        <button type="button" onClick={(e) => { e.preventDefault(); setShow(!show); }} style={{ border: 0, background: 'none', color: 'var(--accent)', fontSize: 15, fontWeight: 500, padding: 0 }}>{show ? 'Hide' : 'Show'}</button>
      </span>
      {hint && <span className="field-hint" style={bad ? { color: 'var(--bad)' } : undefined}>{hint}</span>}
    </label>
  );
}

function Steps({ items }: { items: string[] }) {
  return (
    <ol style={{ margin: 0, padding: '12px 16px 12px 36px', background: 'var(--surface2)', borderRadius: 16, fontSize: 15, lineHeight: 1.7 }}>
      {items.map((i) => <li key={i}>{i}</li>)}
    </ol>
  );
}

function savedAt(envelopeText: string) {
  try {
    return new Date(readEnvelope(envelopeText).savedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  } catch { return 'earlier'; }
}

const dateName = (name: string) => {
  const m = name.match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : name;
};
