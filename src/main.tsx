import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const isNativeCapacitor = Boolean(
  (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
    .Capacitor?.isNativePlatform?.()
);

if (isNativeCapacitor && typeof document !== 'undefined') {
  document.documentElement.dataset.native = 'true';
}

if ('serviceWorker' in navigator && import.meta.env.PROD && !isNativeCapacitor) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(<App />);
