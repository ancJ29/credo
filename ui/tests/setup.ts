import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import { backToWide, matchesNow, onWidthChange } from './width';

// A test file that sets `@vitest-environment node` (the demo file made as the walk spec makes it)
// has no window to prepare.
if (typeof window !== 'undefined') {
  // The operator's console, Cài đặt and the imports are fetched when first opened (`lazyPage`): the first
  // draw of one in a test file waits on its code being read, which under a whole gate's load took over
  // the 1 s `findBy` waits for by default.
  configure({ asyncUtilTimeout: 10_000 });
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

afterEach(() => {
  cleanup();
  backToWide();
});
