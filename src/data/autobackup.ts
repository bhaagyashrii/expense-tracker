// Automatic Dropbox backup.
//
// Whenever data changes, a backup is scheduled a few seconds later (so several
// quick edits become one upload). It is encrypted on the phone, then saved as
// Dropbox/Apps/…/pocki-latest.json plus one file per day in /daily for history.
// If the phone is offline, it waits and tries again when it's back online or
// next time Pocki is opened.
import Dexie from 'dexie';
import { db } from '../db';
import { encrypt, fromB64 } from '../lib/crypto';
import { todayISO } from '../lib/month';
import { backupJSON, markBackedUp } from './backup';
import { DAILY_DIR, DropboxAuthError, LATEST, getConn, keyBytes, setStatus, upload } from './dropbox';

const DELAY = 4000;
let timer: number | undefined;
let running = false;
let again = false;
let changeCount = 0;
let started = false;

/** Called once at startup. */
export function startAutoBackup() {
  if (started) return;
  started = true;

  // Every database write fires this. Ignore writes to "meta" (our own bookkeeping).
  Dexie.on('storagemutated', (parts: Record<string, unknown>) => {
    const dataChanged = Object.keys(parts).some((k) => k.startsWith('idb://expense-tracker/') && !k.includes('/meta/') && !k.endsWith('/meta'));
    if (!dataChanged) return;
    changeCount++;
    db.meta.put({ key: 'dropboxDirty', value: true });
    schedule();
  });

  window.addEventListener('online', () => schedule(500));
  // Try to finish a pending backup before the app goes to the background.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) schedule(0); });

  // On launch: upload if something changed last time but wasn't backed up yet.
  db.meta.get('dropboxDirty').then((d) => { if (d?.value) schedule(1500); });
}

export function schedule(delay = DELAY) {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => { timer = undefined; void runBackup(); }, delay);
}

/** Back up now. Returns true on success. Safe to call any time. */
export async function runBackup(): Promise<boolean> {
  const conn = await getConn();
  if (!conn) return false;
  if (running) { again = true; return false; }
  if (!navigator.onLine) { await setStatus({ ...(await currentStatus()), error: 'Waiting for internet' }); return false; }

  running = true;
  const seenChanges = changeCount;
  try {
    const { json } = await backupJSON();
    const sealed = await encrypt(keyBytes(conn), fromB64(conn.salt), json);
    await upload(LATEST, sealed);
    await upload(`${DAILY_DIR}/${todayISO()}.json`, sealed);
    if (changeCount === seenChanges) await db.meta.put({ key: 'dropboxDirty', value: false });
    await setStatus({ lastSync: Date.now() });
    await markBackedUp();
    return true;
  } catch (e) {
    const auth = e instanceof DropboxAuthError;
    await setStatus({
      ...(await currentStatus()),
      error: auth ? 'Dropbox disconnected — reconnect to keep backing up' : navigator.onLine ? 'Last backup attempt failed — will retry' : 'Waiting for internet',
      needsReconnect: auth,
    });
    return false;
  } finally {
    running = false;
    if (again) { again = false; schedule(1000); }
  }
}

async function currentStatus() {
  const s = await db.meta.get('dropboxStatus');
  return (s?.value as { lastSync?: number }) ?? {};
}
