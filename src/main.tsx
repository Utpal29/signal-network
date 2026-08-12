import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/styles.css';

// Boots into the level-select menu (store default screen: 'menu').
createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// Register the service worker for offline / add-to-home-screen (prod only, so
// the dev server's HMR isn't shadowed by a cache).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // installability is a progressive enhancement — ignore failures
    });
  });
}
