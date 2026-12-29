import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { consumeLoginHintFromLocation } from '@features/auth/lib/loginHint';
import { migrateKnownHostsFromSessions } from '@features/auth/lib/knownHosts';
import { refreshBranding } from '@shared/hooks/useBranding';

consumeLoginHintFromLocation();
migrateKnownHostsFromSessions();
if (!document.querySelector('meta[name="app-accent"]')) {
  void refreshBranding();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
