// Facts about where Pocki is running, used for data-safety warnings.

/** True when opened from the Home Screen icon (not inside a Safari tab). */
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPhone / iPad (iPadOS reports itself as a Mac with touch). */
export const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

/** Whether the browser has promised not to clear Pocki's storage automatically. */
export async function storageProtected(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persisted) return null; // can't tell
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

/** Remind to back up when the last backup is older than this. */
export const BACKUP_REMINDER_DAYS = 7;
