import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { bare } from './bare';
import { backToWide, matchesNow, onWidthChange } from './width';

// A test file that sets `@vitest-environment node` (the demo file made as the walk spec makes it)
// has no window to prepare.
if (typeof window !== 'undefined') {
  // jsdom has no layout: Mantine reads the colour scheme through matchMedia, and its controls
  // watch sizes and scroll options into view.
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => {
      const stops = new Map<EventListenerOrEventListenerObject, () => void>();
      return {
        // read at each ask, as a real list is, so a width a test changes after the draw shows
        get matches() {
          return matchesNow(query);
        },
        media: query,
        onchange: null,
        addEventListener: (type: string, fn: EventListenerOrEventListenerObject) => {
          if (type !== 'change' || stops.has(fn)) return;
          const call = () =>
            (typeof fn === 'function' ? fn : fn.handleEvent.bind(fn))(new Event('change'));
          stops.set(fn, onWidthChange(call));
        },
        removeEventListener: (_type: string, fn: EventListenerOrEventListenerObject) => {
          stops.get(fn)?.();
          stops.delete(fn);
        },
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      };
    },
  });
  window.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  // jsdom has no font set; an auto-growing textarea listens to it to measure again once a face loads.
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { addEventListener() {}, removeEventListener() {} },
  });
  Element.prototype.scrollIntoView = () => {};
}

// every company's steps are its line, but for the tests that ask for the bare flow (`tests/bare.ts`)
vi.mock(import('@credo/shared'), async (original) => {
  const real = await original();
  const { bare } = await import('./bare');
  return {
    ...real,
    flowOfLine: (line) => bare.change?.(real.flowOfLine(line)) ?? real.flowOfLine(line),
  };
});

afterEach(() => {
  bare.change = undefined;
  cleanup();
  backToWide();
});
