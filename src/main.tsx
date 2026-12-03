import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initDatabase } from './db';
import { startAutoBackup } from './data/autobackup';
import './styles.css';

initDatabase().finally(() => {
  startAutoBackup();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
