import { useEffect, useState } from 'react';
import Placeholder from './Placeholder';

export default function Settings() {
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(false));
  }, []);

  return (
    <Placeholder
      title="Settings"
      items={['Manage categories', 'Salary / income', 'Export monthly Excel report', 'Full backup & restore', 'Last backup reminder']}
    >
      <div className="card">
        <p className="muted">Storage</p>
        <p>
          Protected from automatic clearing:{' '}
          {persisted === null ? '…' : persisted ? 'Yes' : 'No (install to Home Screen)'}
        </p>
        <p className="muted">Version {__APP_VERSION__}</p>
      </div>
    </Placeholder>
  );
}
