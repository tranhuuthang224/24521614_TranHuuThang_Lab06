import React, { useEffect, useRef } from 'react';
import { Lock, Play, RotateCcw, ShieldCheck, Zap } from 'lucide-react';
import { useBatchedTokenStream } from '../hooks/useBatchedTokenStream';
import styles from '../App.module.css';

const SAMPLE_AUDIT_TOKENS = [
  '[MCP-v2] ', 'Starting ', 'zero-trust ', 'enterprise ', 'hardening ', 'audit...\n',
  '[CHECK 1] ', 'Magic-Byte ', 'Sniffing: ', 'JPEG(FF D8 FF), ', 'PNG(89 50 4E 47), ', 'WebP(RIFF..WEBP) ', 'VERIFIED.\n',
  '[CHECK 2] ', 'HTTP ', 'Headers: ', 'CSP ', "object-src 'none', ", "frame-ancestors 'none', ", 'HSTS ', 'preload ', 'ACTIVE.\n',
  '[CHECK 3] ', 'Polyglot ', 'Governance: ', 'PostgreSQL ', 'RBAC + ', 'Immutable ', 'Audit ', 'Log + ', 'Redis ', 'INCR/EXPIRE ', 'READY.\n',
  '[CHECK 4] ', 'WCAG 2.2 AA ', '/ EAA: ', '44x44px ', 'targets, ', 'contrast ', '>= 4.5:1, ', 'zero ', 'keyboard ', 'traps ', 'PASSED.\n',
  '[CHECK 5] ', 'INP ', 'Batching: ', 'High-frequency ', 'AI ', 'tokens ', 'coalesced ', 'inside ', 'requestAnimationFrame ', '+ ', 'startTransition ', '— ', 'ZERO ', 'main-thread ', 'jank.\n',
];

/**
 * Bonus Homework 4 (Advanced A4 — Slide 39):
 * Interactive Enterprise Hardening & AI Token-Streaming INP Batching Panel.
 */
export const AiAuditStreamPanel: React.FC = () => {
  const {
    text,
    rawTokenCount,
    batchFlushCount,
    streaming,
    pushToken,
    startStream,
    finishStream,
    reset,
  } = useBatchedTokenStream();

  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      for (const id of activeTimers) {
        window.clearTimeout(id);
      }
    };
  }, []);

  const handleRunBatchedStream = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    reset();
    startStream();

    // Deliver bursts of 6 tokens rapidly per tick so rAF + startTransition coalesces them
    const chunkSize = 6;
    for (let offset = 0; offset < SAMPLE_AUDIT_TOKENS.length; offset += chunkSize) {
      const slice = SAMPLE_AUDIT_TOKENS.slice(offset, offset + chunkSize);
      const timerId = window.setTimeout(() => {
        for (const token of slice) {
          pushToken(token);
        }
        if (offset + chunkSize >= SAMPLE_AUDIT_TOKENS.length) {
          window.setTimeout(() => finishStream(), 40);
        }
      }, Math.floor(offset / chunkSize) * 35);
      timersRef.current.push(timerId);
    }
  };

  return (
    <div className={styles.trackerStack}>
      <section aria-labelledby="hardening-heading" className={styles.card}>
        <div className={styles.sectionHeader}>
          <h2 id="hardening-heading" className={styles.sectionTitle}>
            Enterprise Security &amp; INP Token-Streaming Hardening (Bonus A4)
          </h2>
          <span className={styles.safePill}>
            <Lock size={14} aria-hidden="true" /> CSP + HSTS Preload + WCAG 2.2 AA / EAA
          </span>
        </div>

        <div className={styles.kpiGrid}>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>
              <Zap size={16} aria-hidden="true" /> Raw AI Tokens Ingested
            </span>
            <strong className={styles.kpiValue} data-testid="raw-token-count">
              {rawTokenCount}
            </strong>
            <span className={styles.kpiSub}>Buffered in ref before frame paint</span>
          </div>

          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>
              <ShieldCheck size={16} aria-hidden="true" /> rAF + startTransition Flushes
            </span>
            <strong className={styles.kpiValue} data-testid="batch-flush-count">
              {batchFlushCount}
            </strong>
            <span className={styles.kpiSub}>
              {rawTokenCount > 0 && batchFlushCount > 0
                ? `${(rawTokenCount / batchFlushCount).toFixed(1)}x fewer React renders`
                : 'Prevents INP main-thread spikes'}
            </span>
          </div>
        </div>

        <div className={styles.formFooter}>
          <span className={styles.helperText}>
            Coalesces rapid AI token streams inside <code>requestAnimationFrame</code> + React 19{' '}
            <code>startTransition</code>.
          </span>
          <div className={styles.filterGroup}>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={streaming}
              onClick={handleRunBatchedStream}
            >
              <Play size={16} aria-hidden="true" />
              <span>{streaming ? 'Streaming...' : 'Run INP-Batched AI Audit Stream'}</span>
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={reset}
              aria-label="Reset AI audit stream output"
            >
              <RotateCcw size={16} aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <pre
          className={styles.streamTerminal}
          role="log"
          aria-live="polite"
          aria-label="Batched AI hardening stream output"
          data-testid="ai-stream-output"
        >
          {text || 'Click "Run INP-Batched AI Audit Stream" to inspect frame-batched token delivery.'}
        </pre>
      </section>
    </div>
  );
};
