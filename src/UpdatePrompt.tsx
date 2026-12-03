import { useRegisterSW } from 'virtual:pwa-register/react';
import { Download } from './ui/icons';

/** Banner shown when a new version of the app has been downloaded in the background. */
export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // Check for a new version whenever the app is brought back to the foreground.
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => {});
      });
    },
  });

  if (!needRefresh) return null;
  return (
    <div className="banner" role="status">
      <span className="ico"><Download size={18} /></span>
      <div className="txt">A new version is available</div>
      <button className="link-btn" style={{ color: 'var(--text2)', fontWeight: 400, fontSize: 15, padding: '0 8px' }} onClick={() => setNeedRefresh(false)}>Later</button>
      <button style={{ height: 36, border: 0, borderRadius: 12, background: 'var(--accent)', color: 'var(--accent-ink)', fontSize: 15, fontWeight: 600, padding: '0 14px' }}
        onClick={() => updateServiceWorker(true)}>Update</button>
    </div>
  );
}
