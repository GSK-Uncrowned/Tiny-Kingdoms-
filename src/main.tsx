import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Register lightweight offline service worker when supported (ignore errors in sandboxed iframes)
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(<App />);
