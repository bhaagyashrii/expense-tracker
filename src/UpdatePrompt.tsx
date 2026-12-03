import { useRegisterSW } from 'virtual:pwa-register/react';

/** Shows a small banner when a new version of the app has been downloaded. */
export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;
  return (
    <div className="update-banner">
      <span>A new version is available.</span>
      <button onClick={() => updateServiceWorker(true)}>Update</button>
      <button onClick={() => setNeedRefresh(false)}>Later</button>
    </div>
  );
}
