// @vitest-environment node
import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { installDom, matchesWidth, prepareDom, viewport } from './dom';

describe('a DOM for a Node process', () => {
  it('gives the page the fonts a growing text box listens to', () => {
    const win = new JSDOM('').window as unknown as Window & typeof globalThis;
    prepareDom(win);
    const fonts = (win.document as unknown as { fonts: EventTarget }).fonts;
    const listener = () => {};
    expect(() => {
      fonts.addEventListener('loadingdone', listener);
      fonts.removeEventListener('loadingdone', listener);
    }).not.toThrow();
  });

  it('gives Node a window, a document and the classes React reaches for, then takes them away', () => {
    const had = 'document' in globalThis;

    const restore = installDom();
    const kept = {
      document: typeof document,
      element: typeof Element,
      matchMedia: typeof window.matchMedia,
      title: document.title,
      // Node's own globals are kept.
      structuredClone: typeof structuredClone,
    };
    restore();

    expect(had).toBe(false);
    expect(kept).toEqual({
      document: 'object',
      element: 'function',
      matchMedia: 'function',
      title: '',
      structuredClone: 'function',
    });
    expect('document' in globalThis).toBe(false);
    expect('Element' in globalThis).toBe(false);
  });

  it('reads a form of its own with the window’s FormData, since Node’s refuses one, and gives Node’s back', () => {
    const node = globalThis.FormData;
    const restore = installDom();

    const form = document.createElement('form');
    form.innerHTML = '<input name="a" value="1">';
    const read = (() => {
      try {
        return new FormData(form).get('a');
      } catch {
        return 'refused';
      }
    })();
    restore();

    expect(read).toBe('1');
    expect(globalThis.FormData).toBe(node);
  });

  it('puts back a global Node had, if it set one over', () => {
    const before = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

    const restore = installDom();
    expect(globalThis.navigator).not.toBe(undefined);
    restore();

    expect(Object.getOwnPropertyDescriptor(globalThis, 'navigator')).toEqual(before);
  });

  it('prepares a window: a media query that never matches, sizes watched by nothing, scrolling by none', () => {
    const win = new JSDOM('').window as unknown as Window & typeof globalThis;

    prepareDom(win);
    const query = win.matchMedia('(min-width: 1px)');
    const observer = new win.ResizeObserver(() => {});

    expect(query.matches).toBe(false);
    expect(query.media).toBe('(min-width: 1px)');
    expect(() => {
      query.addEventListener('change', () => {});
      query.removeEventListener('change', () => {});
      query.addListener(() => {});
      query.removeListener(() => {});
      query.dispatchEvent(new win.Event('change'));
      observer.observe(win.document.body);
      observer.unobserve(win.document.body);
      observer.disconnect();
      win.document.body.scrollIntoView();
    }).not.toThrow();
  });

  it('answers a width query for the width a screen is drawn at, and none while there is none', () => {
    const win = new JSDOM('').window as unknown as Window & typeof globalThis;
    prepareDom(win);

    expect(matchesWidth('(max-width: 47.99em)', null)).toBe(false);
    expect(matchesWidth('(max-width: 47.99em)', 390)).toBe(true);
    expect(matchesWidth('(max-width: 47.99em)', 768)).toBe(false);
    expect(matchesWidth('(min-width: 75em)', 1280)).toBe(true);
    expect(matchesWidth('(min-width: 75em)', 1199)).toBe(false);
    expect(matchesWidth('(min-width: 48em) and (max-width: 74.99em)', 768)).toBe(true);
    expect(matchesWidth('(min-width: 48em) and (max-width: 74.99em)', 1280)).toBe(false);
    expect(matchesWidth('(min-width: 500px)', 600)).toBe(true);
    expect(matchesWidth('(prefers-color-scheme: dark)', 390)).toBe(false);
    expect(matchesWidth('(pointer: coarse) and (max-width: 767px), (max-height: 767px)', 390)).toBe(
      true,
    );
    expect(
      matchesWidth('(pointer: coarse) and (max-width: 767px), (max-height: 767px)', 1280),
    ).toBe(false);
    expect(matchesWidth('(pointer: coarse)', 768)).toBe(false);
    expect(matchesWidth('(min-width: 75em), (pointer: coarse)', 1280)).toBe(true);

    viewport.width = 390;
    expect(win.matchMedia('(max-width: 47.99em)').matches).toBe(true);
    viewport.width = null;
    expect(win.matchMedia('(max-width: 47.99em)').matches).toBe(false);
  });

  it('keeps a size watcher the window already has', () => {
    const win = new JSDOM('').window as unknown as Window & typeof globalThis;
    const own = class {} as unknown as typeof ResizeObserver;
    win.ResizeObserver = own;

    prepareDom(win);

    expect(win.ResizeObserver).toBe(own);
  });
});

describe('a dialog for jsdom', () => {
  it('opens with showModal, and close shuts it and says so with a close event', () => {
    const win = new JSDOM('<!doctype html><dialog></dialog>').window as unknown as Window &
      typeof globalThis;
    prepareDom(win);
    const dialog = win.document.querySelector('dialog')!;
    const closed = vi.fn();
    dialog.addEventListener('close', closed);

    expect(dialog.open).toBe(false);
    dialog.showModal();
    expect(dialog.open).toBe(true);
    dialog.close();

    expect(dialog.open).toBe(false);
    expect(closed).toHaveBeenCalledTimes(1);
  });
});
