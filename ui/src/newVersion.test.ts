import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ASK_EVERY_MS, formOpen, siteServesAnother, useServedAnother } from './newVersion';

const page = (entry: string | null) =>
  new DOMParser().parseFromString(
    `<html><head>${entry === null ? '' : `<script type="module" src="${entry}"></script>`}</head><body></body></html>`,
    'text/html',
  );
const served = (entry: string | null, status = 200) =>
  vi.fn(() =>
    Promise.resolve(
      new Response(entry === null ? '<html></html>' : page(entry).documentElement.outerHTML, {
        status,
      }),
    ),
  );

describe('whether the site serves another page', () => {
  it('is yes when the entry script of the site’s index.html is not this page’s own, read afresh', async () => {
    const read = served('/assets/index-new.js');
    expect(await siteServesAnother(page('/assets/index-old.js'), read)).toBe(true);
    expect(read).toHaveBeenCalledWith('/index.html', { cache: 'no-store' });
  });

  it('is no for the same entry script, a site with none, a page with none, a refused read and a read that failed', async () => {
    expect(await siteServesAnother(page('/assets/index-a.js'), served('/assets/index-a.js'))).toBe(
      false,
    );
    expect(await siteServesAnother(page('/assets/index-a.js'), served(null))).toBe(false);
    expect(await siteServesAnother(page(null), served('/assets/index-b.js'))).toBe(false);
    expect(
      await siteServesAnother(page('/assets/index-a.js'), served('/assets/index-b.js', 404)),
    ).toBe(false);
    expect(
      await siteServesAnother(page('/assets/index-a.js'), () =>
        Promise.reject(new TypeError('offline')),
      ),
    ).toBe(false);
  });
});

describe('whether a form is open', () => {
  it('is yes for a form element and for anything marked data-open-form, no otherwise', () => {
    const doc = page(null);
    expect(formOpen(doc)).toBe(false);
    const marked = doc.createElement('div');
    marked.setAttribute('data-open-form', '');
    doc.body.append(marked);
    expect(formOpen(doc)).toBe(true);
    marked.remove();
    doc.body.append(doc.createElement('form'));
    expect(formOpen(doc)).toBe(true);
  });
});

describe('whether the site serves another page, asked by a page with no minute call', () => {
  afterEach(() => vi.useRealTimers());

  it('asks every 5 minutes while the page is in view, stops once the answer is yes, and asks nothing while it is hidden', async () => {
    vi.useFakeTimers();
    const doc = page(null);
    let visible = false;
    Object.defineProperty(doc, 'visibilityState', { get: () => (visible ? 'visible' : 'hidden') });
    const answers = [false, true];
    const ask = vi.fn(() => Promise.resolve(answers.shift() ?? true));
    const { result } = renderHook(() => useServedAnother(ask, doc));

    await act(() => vi.advanceTimersByTimeAsync(ASK_EVERY_MS));
    expect(ask).not.toHaveBeenCalled();

    visible = true;
    await act(() => vi.advanceTimersByTimeAsync(ASK_EVERY_MS));
    expect(ask).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(false);

    await act(() => vi.advanceTimersByTimeAsync(ASK_EVERY_MS));
    expect(ask).toHaveBeenCalledTimes(2);
    expect(result.current).toBe(true);

    await act(() => vi.advanceTimersByTimeAsync(ASK_EVERY_MS * 3));
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('asks again when the page is shown, one ask at a time, and drops an answer that comes after the page is gone', async () => {
    vi.useFakeTimers();
    const doc = page(null);
    Object.defineProperty(doc, 'visibilityState', { get: () => 'visible' });
    let answer: (old: boolean) => void = () => {};
    const ask = vi.fn(() => new Promise<boolean>((resolve) => (answer = resolve)));
    const { result, unmount } = renderHook(() => useServedAnother(ask, doc));

    doc.dispatchEvent(new Event('visibilitychange'));
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(ask).toHaveBeenCalledTimes(1);

    unmount();
    answer(true);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(result.current).toBe(false);
  });

  it('makes no ask where there is no way to ask', async () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useServedAnother(undefined, page(null)));

    await act(() => vi.advanceTimersByTimeAsync(ASK_EVERY_MS * 2));
    expect(result.current).toBe(false);
  });
});
