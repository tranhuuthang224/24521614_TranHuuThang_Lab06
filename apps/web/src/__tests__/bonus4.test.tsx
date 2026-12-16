import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useBatchedTokenStream } from '../hooks/useBatchedTokenStream';

describe('Bonus Homework 4 (Advanced A4) — AI Token-Streaming INP Batching', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('coalesces 60 rapid incoming tokens into a single requestAnimationFrame + startTransition flush', () => {
    let scheduledRaf: FrameRequestCallback | null = null;
    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback) => {
        scheduledRaf = cb;
        return 1;
      });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    const { result } = renderHook(() => useBatchedTokenStream());

    act(() => {
      for (let i = 0; i < 60; i += 1) {
        result.current.pushToken(`tok${i} `);
      }
    });

    // Only 1 rAF callback must have been scheduled for all 60 rapid tokens
    expect(rafSpy).toHaveBeenCalledTimes(1);
    expect(result.current.batchFlushCount).toBe(0);

    act(() => {
      scheduledRaf?.(16.6);
    });

    expect(result.current.rawTokenCount).toBe(60);
    expect(result.current.batchFlushCount).toBe(1);
    expect(result.current.text).toContain('tok0 ');
    expect(result.current.text).toContain('tok59 ');
  });
});
