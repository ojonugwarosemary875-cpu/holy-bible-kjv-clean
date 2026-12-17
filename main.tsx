import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initializeFirebaseServices } from './firebaseServices';
import './index.css';

// Register the service worker only on supported web origins. The installed
// Android app uses its bundled KJV resource and does not depend on this step.
if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      console.warn('Service worker registration failed; the app remains usable.');
    });
  });
}

const root = createRoot(document.getElementById('root')!);
void initializeFirebaseServices()
  .catch(error => console.error('Firebase initialisation failed:', error))
  .finally(() => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>
    );
  });
