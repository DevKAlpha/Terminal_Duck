import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { diagReady } from './ipc';
import { watchErrors } from './watchErrors';
import './index.css';

watchErrors();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);

// Once the first frame is on screen, the start is measured on the Rust side.
requestAnimationFrame(() => requestAnimationFrame(() => void diagReady().catch(() => {})));
