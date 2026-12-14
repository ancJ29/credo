import { describe, expect, it, vi } from 'vitest';
import { formOpen, siteServesAnother } from './newVersion';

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
