import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showToast, toast } from './toast.svelte';

describe('showToast', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.runAllTimers();
    vi.useRealTimers();
  });

  it('keeps a warning visible for its full duration before showing later toasts', () => {
    showToast('warn', 8000, true);
    showToast('a');
    showToast('b');
    expect(toast.text).toBe('warn');
    vi.advanceTimersByTime(7999);
    expect(toast.text).toBe('warn');
    vi.advanceTimersByTime(1);
    expect(toast.text).toBe('b');
    vi.advanceTimersByTime(1800);
    expect(toast.text).toBeNull();
  });

  it('shows queued warnings one after the other', () => {
    showToast('w1', 8000, true);
    showToast('w2', 8000, true);
    vi.advanceTimersByTime(8000);
    expect(toast.text).toBe('w2');
  });
});
