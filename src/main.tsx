import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { consumeLoginHintFromLocation } from '@features/auth/lib/loginHint';
import { migrateKnownHostsFromSessions } from '@features/auth/lib/knownHosts';

consumeLoginHintFromLocation();
migrateKnownHostsFromSessions();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
