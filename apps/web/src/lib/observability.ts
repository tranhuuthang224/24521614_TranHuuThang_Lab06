import * as Sentry from '@sentry/react';
import { onCLS, onINP, onLCP } from 'web-vitals';

export interface WebVitalMetricInput {
  name: string;
  value: number;
}

export interface WebVitalReading {
  name: string;
  value: number;
  unit: 'millisecond' | '';
  rating: 'good' | 'needs-improvement' | 'poor';
}

export const CWV_THRESHOLDS = {
  LCP_GOOD_MS: 2500,
  INP_GOOD_MS: 200,
  CLS_GOOD: 0.1,
} as const;

const recordedVitals = new Map<string, WebVitalReading>();
const vitalListeners = new Set<(readings: WebVitalReading[]) => void>();
let sentryInitialized = false;

export function rateWebVital(name: string, value: number): WebVitalReading['rating'] {
  switch (name.toUpperCase()) {
    case 'LCP':
      if (value <= CWV_THRESHOLDS.LCP_GOOD_MS) return 'good';
      return value <= 4000 ? 'needs-improvement' : 'poor';
    case 'INP':
      if (value <= CWV_THRESHOLDS.INP_GOOD_MS) return 'good';
      return value <= 500 ? 'needs-improvement' : 'poor';
    case 'CLS':
      if (value <= CWV_THRESHOLDS.CLS_GOOD) return 'good';
      return value <= 0.25 ? 'needs-improvement' : 'poor';
    default:
      return 'good';
  }
}

/**
 * Homework 3 Code Contract (Slides 21 & 32 — `src/lib/observability.ts`):
 * Instruments `@sentry/react` with `browserTracingIntegration()` and Core Web Vitals tracking.
 */
export function initObservability(): boolean {
  if (sentryInitialized) return true;
  const dsn = import.meta.env.VITE_SENTRY_DSN;

  if (!dsn) {
    return false;
  }

  Sentry.init({
    dsn,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: 1.0,
    tracePropagationTargets: [
      'localhost',
      '127.0.0.1',
      /^https:\/\/api\.s3t-lab6\.uit\.edu\.vn/,
    ],
  });

  sentryInitialized = true;
  return true;
}

export function trackCoreWebVitals(metric: WebVitalMetricInput): WebVitalReading {
  const unit: WebVitalReading['unit'] =
    metric.name.toUpperCase() === 'CLS' ? '' : 'millisecond';

  // Forward measurement to Sentry RUM (LCP < 2.5s, INP < 200ms, CLS < 0.1)
  Sentry.setMeasurement(metric.name, metric.value, unit);

  const reading: WebVitalReading = {
    name: metric.name.toUpperCase(),
    value: Number(metric.value.toFixed(metric.name.toUpperCase() === 'CLS' ? 3 : 0)),
    unit,
    rating: rateWebVital(metric.name, metric.value),
  };

  recordedVitals.set(reading.name, reading);
  const snapshot = Array.from(recordedVitals.values());
  for (const listener of vitalListeners) {
    listener(snapshot);
  }
  return reading;
}

export function startWebVitalsCollection(): void {
  if (typeof window === 'undefined') return;
  onLCP((metric) => {
    trackCoreWebVitals({ name: 'LCP', value: metric.value });
  });
  onINP((metric) => {
    trackCoreWebVitals({ name: 'INP', value: metric.value });
  });
  onCLS((metric) => {
    trackCoreWebVitals({ name: 'CLS', value: metric.value });
  });
}

export function subscribeWebVitals(
  listener: (readings: WebVitalReading[]) => void,
): () => void {
  vitalListeners.add(listener);
  listener(Array.from(recordedVitals.values()));
  return () => {
    vitalListeners.delete(listener);
  };
}

export function isSentryConfigured(): boolean {
  return Boolean(import.meta.env.VITE_SENTRY_DSN);
}
