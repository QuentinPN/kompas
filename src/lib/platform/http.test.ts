import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetThrottle } from '../rate_limit';
import { httpGetBytes, httpGetJson } from './http';

describe('httpGetJson rate limiting', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    resetThrottle();
  });

  it('releases requests waiting after a 429 pause one at a time', async () => {
    vi.useFakeTimers();
    let inFlight = 0;
    let maxInFlight = 0;
    let calls = 0;
    vi.stubGlobal('fetch', async () => {
      const first = ++calls === 1;
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 10));
      inFlight--;
      return first
        ? new Response('{}', { status: 429, headers: { 'retry-after': '30' } })
        : new Response('{}', { status: 200 });
    });
    const url = 'https://ganymede-app.com/api/x';
    const all = Promise.allSettled([httpGetJson(url), httpGetJson(url), httpGetJson(url)]);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(60_000);
    await all;
    expect(calls).toBe(3);
    expect(maxInFlight).toBe(1);
  });
});

describe('httpGetBytes size cap', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('cancels the stream as soon as more than maxBytes are received', async () => {
    let cancelled = false;
    let pulled = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled++;
        controller.enqueue(new Uint8Array(10));
      },
      cancel() {
        cancelled = true;
      },
    });
    vi.stubGlobal('fetch', async () => new Response(body));

    await expect(httpGetBytes('/big', undefined, 25)).rejects.toThrow();

    expect(cancelled).toBe(true);
    expect(pulled).toBeLessThan(10);
  });

  it('returns a body that fits within maxBytes', async () => {
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(25)));
    expect((await httpGetBytes('/ok', undefined, 25)).length).toBe(25);
  });
});
