import { afterEach, describe, expect, it, vi } from 'vitest';
import { recordRateLimit, resetThrottle, retryDelayMs, throttle } from './rate_limit';

const h = (init: Record<string, string> = {}) => new Headers(init);

describe('retryDelayMs', () => {
  it.each([
    [429, {}, 1, 60_000],
    [429, { 'retry-after': '12' }, 1, 12_000],
    [429, { 'retry-after': '600' }, 2, 65_000],
    [429, {}, 3, null],
    [503, {}, 1, null],
  ])('status %i %j attempt %i', (status, headers, attempt, expected) => {
    expect(retryDelayMs(status, h(headers), attempt)).toBe(expected);
  });
});

describe('throttle', () => {
  afterEach(() => {
    vi.useRealTimers();
    resetThrottle();
  });

  it('holds the next request until the window resets when the quota is nearly spent', async () => {
    vi.useFakeTimers();
    recordRateLimit(h({ 'x-ratelimit-remaining': '2' }));
    let released = false;
    void throttle().then(() => (released = true));
    await vi.advanceTimersByTimeAsync(59_000);
    expect(released).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(released).toBe(true);
  });

  it('does not delay while the quota is comfortable', async () => {
    recordRateLimit(h({ 'x-ratelimit-remaining': '20' }));
    await throttle();
  });

  it('uses Retry-After when given', async () => {
    vi.useFakeTimers();
    recordRateLimit(h({ 'x-ratelimit-remaining': '0', 'retry-after': '10' }));
    let released = false;
    void throttle().then(() => (released = true));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(released).toBe(true);
  });
});

describe('429 response', () => {
  afterEach(() => {
    vi.useRealTimers();
    resetThrottle();
  });

  it('pauses other requests for Retry-After, capped at 65 s', async () => {
    vi.useFakeTimers();
    recordRateLimit(h({ 'retry-after': '600' }), 429);
    let released = false;
    void throttle().then(() => (released = true));
    await vi.advanceTimersByTimeAsync(64_000);
    expect(released).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(released).toBe(true);
  });
});
