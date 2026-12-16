import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as Sentry from '@sentry/react';
import {
  buildManDanSnapshot,
  computeConsecutiveLosingStreak,
  INITIAL_FAN_STORIES,
  INITIAL_MANDAN_MATCHES,
} from '../data/seedManDan';
import { rateWebVital, trackCoreWebVitals } from '../lib/observability';
import { ManDanTracker } from '../components/ManDanTracker';

vi.mock('@sentry/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sentry/react')>();
  return {
    ...actual,
    setMeasurement: vi.fn(),
  };
});

describe('Homework 3 — Man Dan FC Streak-Edge Regressions & Sentry Core Web Vitals', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('calculates streak edge cases accurately without off-by-one or stale loss counts', () => {
    expect(computeConsecutiveLosingStreak([])).toEqual({ current: 0, longest: 0 });
    expect(computeConsecutiveLosingStreak(INITIAL_MANDAN_MATCHES)).toEqual({
      current: 5,
      longest: 5,
    });

    const afterDraw = [
      ...INITIAL_MANDAN_MATCHES,
      { matchday: 20, result: 'D' as const },
    ];
    expect(computeConsecutiveLosingStreak(afterDraw)).toEqual({
      current: 0,
      longest: 5,
    });

    const afterDrawThenLoss = [
      ...afterDraw,
      { matchday: 21, result: 'L' as const },
    ];
    expect(computeConsecutiveLosingStreak(afterDrawThenLoss)).toEqual({
      current: 1,
      longest: 5,
    });
  });

  it('tracks 2nd-from-bottom standings delta accurately as results change', () => {
    const seeded = buildManDanSnapshot(INITIAL_MANDAN_MATCHES, INITIAL_FAN_STORIES);
    expect(seeded.rank).toBe(19);
    expect(seeded.isSecondFromBottom).toBe(true);
    expect(seeded.pointsToSafety).toBe(3);
    expect(seeded.pointsAboveBottom).toBe(2);
  });

  it('records LCP, INP, and CLS measurements via Sentry.setMeasurement with production thresholds', () => {
    const lcp = trackCoreWebVitals({ name: 'LCP', value: 1820 });
    expect(Sentry.setMeasurement).toHaveBeenCalledWith('LCP', 1820, 'millisecond');
    expect(lcp.rating).toBe('good');

    const inp = trackCoreWebVitals({ name: 'INP', value: 140 });
    expect(Sentry.setMeasurement).toHaveBeenCalledWith('INP', 140, 'millisecond');
    expect(inp.rating).toBe('good');

    const cls = trackCoreWebVitals({ name: 'CLS', value: 0.04 });
    expect(Sentry.setMeasurement).toHaveBeenCalledWith('CLS', 0.04, '');
    expect(cls.rating).toBe('good');

    expect(rateWebVital('LCP', 4500)).toBe('poor');
    expect(rateWebVital('INP', 600)).toBe('poor');
    expect(rateWebVital('CLS', 0.3)).toBe('poor');
  });

  it('updates ManDanTracker UI live when recording a Loss (5 -> 6) and snapping the streak with a Win (6 -> 0)', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline test'));

    render(<ManDanTracker user={null} onRequireAuth={vi.fn()} />);

    expect(screen.getByTestId('losing-streak-count')).toHaveTextContent('5');
    expect(screen.getByTestId('mandan-rank')).toHaveTextContent('#19 / 20');

    // Submit default 0-2 defeat -> losing streak increments to 6
    fireEvent.click(screen.getByRole('button', { name: /Record Match Result/i }));
    await waitFor(() => {
      expect(screen.getByTestId('losing-streak-count')).toHaveTextContent('6');
    });

    // Submit a 2-0 victory -> losing streak resets to 0
    fireEvent.change(screen.getByLabelText(/Man Dan FC Goals/i), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText(/Opponent Goals/i), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Record Match Result/i }));

    await waitFor(() => {
      expect(screen.getByTestId('losing-streak-count')).toHaveTextContent('0');
    });
  });
});
