import { startTransition, useCallback, useEffect, useRef, useState } from 'react';

export interface BatchedTokenStreamState {
  text: string;
  rawTokenCount: number;
  batchFlushCount: number;
  streaming: boolean;
  pushToken: (token: string) => void;
  startStream: () => void;
  finishStream: () => void;
  reset: () => void;
}

/**
 * Bonus Homework 4 (Advanced A4 — Slide 39):
 * AI Token-Streaming INP Batching Hook.
 * Buffers high-frequency incoming LLM tokens in a mutable ref and flushes at most ONCE
 * per animation frame inside `requestAnimationFrame` + React 19 `startTransition`,
 * preventing main-thread Interaction to Next Paint (INP) degradation.
 */
export function useBatchedTokenStream(): BatchedTokenStreamState {
  const [text, setText] = useState('');
  const [rawTokenCount, setRawTokenCount] = useState(0);
  const [batchFlushCount, setBatchFlushCount] = useState(0);
  const [streaming, setStreaming] = useState(false);

  const pendingBufferRef = useRef<string[]>([]);
  const pendingCountRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);

  const flushNow = useCallback(() => {
    rafIdRef.current = null;
    if (pendingBufferRef.current.length === 0) return;

    const chunk = pendingBufferRef.current.join('');
    const count = pendingCountRef.current;
    pendingBufferRef.current = [];
    pendingCountRef.current = 0;

    startTransition(() => {
      setText((prev) => prev + chunk);
      setRawTokenCount((prev) => prev + count);
      setBatchFlushCount((prev) => prev + 1);
    });
  }, []);

  const pushToken = useCallback(
    (token: string) => {
      pendingBufferRef.current.push(token);
      pendingCountRef.current += 1;

      if (rafIdRef.current === null) {
        rafIdRef.current = window.requestAnimationFrame(flushNow);
      }
    },
    [flushNow],
  );

  const startStream = useCallback(() => {
    setStreaming(true);
  }, []);

  const finishStream = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      flushNow();
    }
    setStreaming(false);
  }, [flushNow]);

  const reset = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    pendingBufferRef.current = [];
    pendingCountRef.current = 0;
    setText('');
    setRawTokenCount(0);
    setBatchFlushCount(0);
    setStreaming(false);
  }, []);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  return {
    text,
    rawTokenCount,
    batchFlushCount,
    streaming,
    pushToken,
    startStream,
    finishStream,
    reset,
  };
}
