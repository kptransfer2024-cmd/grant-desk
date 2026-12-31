import '@fontsource-variable/public-sans/index.css';
import '@fontsource-variable/newsreader/index.css';
import './styles/app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { ErrorBoundary } from './app/ErrorBoundary';
import { StoreProvider } from './app/store';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <StoreProvider><App /></StoreProvider>
    </ErrorBoundary>
  </StrictMode>,
);
