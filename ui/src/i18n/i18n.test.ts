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
      'orders.actOn',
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

describe('the words the gallery reads', () => {
  it('No word is read by the gallery alone, but the ones listed, which only get fewer', () => {
    const src = `${import.meta.dirname}/..`;
    const files = globSync('**/*.{ts,tsx}', { cwd: src }).filter(
      (path) => !path.startsWith('i18n/') && !/\.test\.tsx?$/.test(path),
    );
    const textOf = (paths: string[]) =>
      paths.map((path) => readFileSync(`${src}/${path}`, 'utf8')).join('\n');
    const gallery = textOf(files.filter((path) => path.startsWith('design-system/')));
    const app = textOf(files.filter((path) => !path.startsWith('design-system/')));
    // A glob that found nothing, or a folder moved, would quiet the check below.
    expect(gallery.length).toBeGreaterThan(0);
    expect(app.length).toBeGreaterThan(0);

    const literal = (key: string) => key.replaceAll('.', '\\.');
    // A key built from parts, `orders.state.${state}`, reads each word it can name.
    const built = [...app.matchAll(/`([a-z][A-Za-z0-9]*\.(?:[\w.]|\$\{[^}]*\})*)`/g)]
      .filter(([, template]) => template.includes('${'))
      .map(([, template]) => template.split(/\$\{[^}]*\}/).map(literal))
      .map((parts) => new RegExp(`^${parts.join('\\w+')}$`));
    const quoted = (text: string, key: string) =>
      new RegExp(`['"\`]${literal(key)}['"\`]`).test(text);
    const appReads = (key: string) =>
      quoted(app, key) ||
      new RegExp(`\\w\\.${literal(key)}\\b`).test(app) ||
      built.some((pattern) => pattern.test(key));
    const keys = entriesOf(DICTIONARIES.en).map(([key]) => key.replace(/_(one|other)$/, ''));
    const alone = [...new Set(keys)].filter((key) => quoted(gallery, key) && !appReads(key));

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
