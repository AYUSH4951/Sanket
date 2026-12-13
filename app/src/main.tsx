import { Capacitor } from '@capacitor/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './engine/register.ts';
import { registerServiceWorker } from './services/offline/offlineService.ts';
import './styles/global.css';
import './styles/components.css';

if (import.meta.env.PROD && !Capacitor.isNativePlatform()) {
  void registerServiceWorker();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
