// Data-safety notices shown at the top of Home:
//  1. Opened in Safari instead of the Home Screen app (separate data on iPhone)
//  2. Backup is overdue
//  3. iOS hasn't confirmed it will protect Pocki's storage
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState, type ReactNode } from 'react';
import { db } from '../db';
import { BACKUP_REMINDER_DAYS, isIOS, isStandalone, storageProtected } from '../lib/environment';
import { BackupSheet } from '../screens/BackupSheets';
import { Close, Warning } from './icons';

const DAY = 86_400_000;

export default function Notices({ hasData }: { hasData: boolean }) {
  const [standalone] = useState(isStandalone);
  const [protectedState, setProtected] = useState<boolean | null | undefined>(undefined);
  const [backingUp, setBackingUp] = useState(false);
  const meta = useLiveQuery(async () => {
    const [last, snooze, storageAck, dbx, dbxStatus] = await Promise.all([
      db.meta.get('lastBackup'), db.meta.get('backupSnoozeUntil'), db.meta.get('storageWarningSeen'),
      db.meta.get('dropbox'), db.meta.get('dropboxStatus'),
    ]);
    return {
      last: last?.value as number | undefined, snooze: (snooze?.value as number) ?? 0, storageAck: !!storageAck,
      dropboxOn: !!dbx, dropboxBroken: !!(dbxStatus?.value as { needsReconnect?: boolean } | undefined)?.needsReconnect,
    };
  }, []);

  useEffect(() => { storageProtected().then(setProtected); }, []);

  if (!meta) return null;
  const notices: ReactNode[] = [];

  // 1. Safari tab on iPhone: data here is separate from the Home Screen app.
  if (!standalone && isIOS()) {
    notices.push(
      <Notice key="safari" tone="bad" title="You’re using Pocki in Safari">
        On iPhone, Safari keeps <b>separate data</b> from the Pocki app on your Home Screen.
        Open Pocki from its Home Screen icon so your data stays in one place.
        Not installed yet? Tap <b>Share → Add to Home Screen</b>.
      </Notice>,
    );
  }

  // Dropbox auto-backup stopped working (access removed).
  if (meta.dropboxOn && meta.dropboxBroken) {
    notices.push(
      <Notice key="dropbox" tone="bad" title="Dropbox auto-backup stopped">
        Dropbox no longer accepts Pocki’s access. Go to <b>Settings → Auto-backup to Dropbox</b> to set it up again.
      </Notice>,
    );
  }

  // 2. Backup reminder (only once there's something worth backing up).
  const days = meta.last ? Math.floor((Date.now() - meta.last) / DAY) : null;
  if (hasData && (days === null || days >= BACKUP_REMINDER_DAYS) && Date.now() > meta.snooze) {
    notices.push(
      <Notice key="backup" tone="warn"
        title={days === null ? 'You haven’t backed up yet' : `Last backup was ${days} days ago`}
        onDismiss={() => db.meta.put({ key: 'backupSnoozeUntil', value: Date.now() + DAY })}
        action={{ label: 'Back up now', onClick: () => setBackingUp(true) }}>
        {meta.dropboxOn
          ? 'Dropbox auto-backup hasn’t managed to save recently. Open Pocki while online, or back up manually.'
          : <>Your data lives only on this phone. Back up now, or turn on <b>Auto-backup to Dropbox</b> in Settings so it happens by itself.</>}
      </Notice>,
    );
  }

  // 3. Storage not protected (shown once, in the installed app only).
  if (standalone && protectedState === false && !meta.storageAck) {
    notices.push(
      <Notice key="storage" tone="warn" title="iOS hasn’t promised to keep Pocki’s data"
        onDismiss={() => db.meta.put({ key: 'storageWarningSeen', value: true })}>
        If your iPhone runs very low on space, iOS may clear website data. Keep regular backups so nothing is lost.
      </Notice>,
    );
  }

  return (
    <>
      {notices}
      {backingUp && <BackupSheet onClose={() => setBackingUp(false)} />}
    </>
  );
}

function Notice({ tone, title, children, onDismiss, action }: {
  tone: 'warn' | 'bad'; title: string; children: ReactNode;
  onDismiss?: () => void; action?: { label: string; onClick: () => void };
}) {
  return (
    <section role="alert" style={{
      background: `var(--${tone}-soft)`, borderRadius: 20, padding: '14px 14px 14px 16px',
      display: 'flex', gap: 12, alignItems: 'flex-start',
    }}>
      <span style={{ color: `var(--${tone})`, marginTop: 1, flex: 'none' }}><Warning size={20} /></span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 16, fontWeight: 600, color: `var(--${tone})` }}>{title}</div>
        <div style={{ fontSize: 14, lineHeight: 1.4, color: 'var(--text2)', marginTop: 3 }}>{children}</div>
        {action && (
          <button onClick={action.onClick} style={{
            marginTop: 10, height: 36, border: 0, borderRadius: 12, padding: '0 14px',
            background: 'var(--surface)', color: 'var(--accent)', fontSize: 15, fontWeight: 600,
          }}>{action.label}</button>
        )}
      </div>
      {onDismiss && (
        <button aria-label="Remind me later" onClick={onDismiss} style={{
          width: 32, height: 32, margin: '-6px -6px 0 0', border: 0, background: 'transparent',
          color: 'var(--text3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none',
        }}><Close size={16} /></button>
      )}
    </section>
  );
}
