import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createI18n, DICTIONARIES } from './index';

/** Every key of a dictionary, by its dotted path. */
const keysOf = (group: object, at = ''): string[] =>
  Object.entries(group).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${at}${key}`] : keysOf(value as object, `${at}${key}.`),
  );

describe('the dictionaries', () => {
  it('Both dictionaries hold the same keys', () => {
    expect(keysOf(DICTIONARIES.vi).sort()).toEqual(keysOf(DICTIONARIES.en).sort());
  });
});

/** Every string of a dictionary by its dotted path. */
const entriesOf = (group: object, at = ''): [string, string][] =>
  Object.entries(group).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [[`${at}${key}`, value] as [string, string]]
      : entriesOf(value as object, `${at}${key}.`),
  );

describe('the Vietnamese dictionary', () => {
  it('Every new screen reads fully in Vietnamese: no value is the English one left behind, but the names and the pattern of words that are the same in both', () => {
    const english = new Map(entriesOf(DICTIONARIES.en));
    const same = entriesOf(DICTIONARIES.vi)
      .filter(([key, value]) => english.get(key) === value)
      .map(([key]) => key);

    expect(same.sort()).toEqual([
      'app.name',
      'column.sortedDown',
      'column.sortedUp',
      'lists.products.priceLine',
      'lists.stock.heldOrder',
      'lists.stock.line',
      'nav.menu',
      'operator.companyTitle',
      'operator.docsLink',
      'operator.walksLink',
      'orders.lineEach',
      'orders.movedPart',
      'orders.pickBox',
      'orders.placeLinkHint',
      'pager.range',
      'payments.row',
      'settings.logo',
      'settings.summaryBranding',
    ]);
  });
});

/** The words the gallery alone still reads, each to go with its sample: the list only shrinks. `staff.back` stays
 * while a partner's words file is out. */
const GALLERY_ONLY = [
  'history.side.by',
  'history.side.to',
  'permissions.allow',
  'permissions.custom',
  'permissions.inherit',
  'permissions.refuse',
  'staff.back',
];

/** The groups whose words a page takes off the dictionary as one object, so no source names a key of theirs. */
const READ_BY_GROUP = ['import.', 'landing.', 'unsupported.'];

describe('the words the app reads', () => {
  it('No word is read by no source, and none by the gallery alone but the ones listed, which only get fewer', () => {
    const src = `${import.meta.dirname}/..`;
    const files = globSync('**/*.{ts,tsx}', { cwd: src }).filter(
      (path) => !path.startsWith('i18n/') && !/\.test\.tsx?$/.test(path),
    );
    const textOf = (paths: string[]) =>
      paths.map((path) => readFileSync(`${src}/${path}`, 'utf8')).join('\n');
    const gallery = textOf(files.filter((path) => path.startsWith('design-system/')));
    // The build's own pages (the landing's, the unsupported browser's) stand beside `src`.
    const app = textOf([
      ...files.filter((path) => !path.startsWith('design-system/')),
      ...globSync('*.ts', { cwd: `${src}/..` }).map((path) => `../${path}`),
    ]);
    // A glob that found nothing, or a folder moved, would quiet the check below.
    expect(gallery.length).toBeGreaterThan(0);
    expect(app.length).toBeGreaterThan(0);

    const literal = (key: string) => key.replaceAll('.', '\\.');
    // A key built from parts, `orders.state.${state}`, reads each word it can name.
    const built = [...app.matchAll(/`([a-z][A-Za-z0-9]*\.(?:[\w.]|\$\{[^}]*\})*)`/g)]
      .filter(([, template]) => template.includes('${'))
      .map(([, template]) => template.split(/\$\{[^}]*\}/).map(literal))
      .map((parts) => new RegExp(`^${parts.join('\\w+')}$`));
    // Gathered once, not searched for key by key: the whole dictionary is asked of.
    const quotedIn = (text: string) =>
      new Set([...text.matchAll(/(?<=['"`])[\w.]+(?=['"`])/g)].map(([word]) => word));
    // Every run of parts after a dot: `words.orders.state` reads `orders`, `orders.state` and `state`.
    const dotted = new Set(
      [...app.matchAll(/\w+(?:\??\.\w+)+/g)].flatMap(([chain]) => {
        const parts = chain.split(/\??\./);
        return parts.flatMap((_, from) =>
          from === 0
            ? []
            : parts.slice(from).map((_, to) => parts.slice(from, from + to + 1).join('.')),
        );
      }),
    );
    const inApp = quotedIn(app);
    const inGallery = quotedIn(gallery);
    const appReads = (key: string) =>
      inApp.has(key) || dotted.has(key) || built.some((pattern) => pattern.test(key));
    const keys = [
      ...new Set(entriesOf(DICTIONARIES.en).map(([key]) => key.replace(/_(one|other)$/, ''))),
    ];
    const alone = keys.filter((key) => inGallery.has(key) && !appReads(key));
    const unread = keys.filter((key) => {
      if (appReads(key) || inGallery.has(key)) return false;
      const group = READ_BY_GROUP.find((name) => key.startsWith(name));
      // Such a word is read by its own name, off the group or a branch of it.
      const name = key.slice(key.lastIndexOf('.') + 1);
      return group === undefined || (!dotted.has(name) && !inApp.has(name));
    });

    expect(unread).toEqual([]);
    expect(alone.sort()).toEqual(GALLERY_ONLY);
  });
});

describe('createI18n', () => {
  it('speaks the language it starts in, each instance on its own', () => {
    const vi = createI18n('vi');
    const en = createI18n('en');

    expect(vi.t('auth.submit')).toBe(DICTIONARIES.vi.auth.submit);
    expect(en.t('auth.submit')).toBe(DICTIONARIES.en.auth.submit);
  });
});
