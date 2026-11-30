import { EventEmitter } from 'node:events';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchUi, type UiRebuild } from './stack';

vi.mock('vite', () => ({ build: vi.fn() }));

/** A stand-in for Rollup's watcher: the test emits the events Vite would. */
class FakeWatcher extends EventEmitter {
  close = vi.fn(() => Promise.resolve());
}

const result = () => ({ close: vi.fn(() => Promise.resolve()) });

describe('watchUi', () => {
  let watcher: FakeWatcher;
  let seen: UiRebuild[];
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    watcher = new FakeWatcher();
    vi.mocked(build).mockResolvedValue(watcher as never);
    seen = [];
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(build).mockReset();
  });

  it('watches the ui sources and writes into the served folder without emptying it', async () => {
    await watchUi('/served/ui', (rebuild) => seen.push(rebuild));

    expect(build).toHaveBeenCalledWith({
      root: fileURLToPath(new URL('../../ui', import.meta.url)),
      logLevel: 'silent',
      build: { outDir: '/served/ui', emptyOutDir: false, watch: {} },
    });
  });

  it('reports each build with its duration and releases its result', async () => {
    await watchUi('/served/ui', (rebuild) => seen.push(rebuild));
    const first = result();
    watcher.emit('event', { code: 'START' });
    watcher.emit('event', { code: 'BUNDLE_START' });
    vi.setSystemTime(1500);
    watcher.emit('event', { code: 'BUNDLE_END', result: first });
    watcher.emit('event', { code: 'BUNDLE_START' });
    vi.setSystemTime(2300);
    watcher.emit('event', { code: 'BUNDLE_END', result: result() });
    watcher.emit('event', { code: 'END' });

    expect(seen).toEqual([
      { ok: true, ms: 1500 },
      { ok: true, ms: 800 },
    ]);
    expect(first.close).toHaveBeenCalledOnce();
  });

  it('reports an error, releases what it holds, and goes on to the next build', async () => {
    await watchUi('/served/ui', (rebuild) => seen.push(rebuild));
    const failed = result();
    watcher.emit('event', { code: 'ERROR', error: new Error('Unexpected token'), result: failed });
    watcher.emit('event', { code: 'ERROR', error: new Error('no result') });
    watcher.emit('event', { code: 'BUNDLE_START' });
    vi.setSystemTime(400);
    watcher.emit('event', { code: 'BUNDLE_END', result: result() });

    expect(seen).toEqual([
      { ok: false, message: 'Unexpected token' },
      { ok: false, message: 'no result' },
      { ok: true, ms: 400 },
    ]);
    expect(failed.close).toHaveBeenCalledOnce();
    expect(watcher.close).not.toHaveBeenCalled();
  });

  it('stops the watcher on close', async () => {
    const watching = await watchUi('/served/ui', (rebuild) => seen.push(rebuild));

    await watching.close();

    expect(watcher.close).toHaveBeenCalledOnce();
  });
});
