import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import * as Sentry from '@sentry/react';
import App from './App';
import { initObservability, startWebVitalsCollection } from './lib/observability';
import './index.css';

// Homework 3: Instrument Sentry RUM & Core Web Vitals (LCP, INP, CLS)
initObservability();
startWebVitalsCollection();

// React 19 Modern Hydration Root (Exercise 0.1 & Slide 23 — zero ReactDOM.render)
const container = document.getElementById('root');
if (!container) throw new Error('Root container missing');

createRoot(container).render(
  <StrictMode>
    <Sentry.ErrorBoundary
      fallback={
        <main style={{ padding: '2rem', color: '#f8fafc' }}>
          <h1>Unexpected runtime error captured by Sentry</h1>
          <p>Please reload the page to resume the S3T Evidence &amp; Crisis Hub.</p>
        </main>
      }
    >
      <App />
    </Sentry.ErrorBoundary>
  </StrictMode>,
);
