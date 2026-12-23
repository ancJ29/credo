import { SHOWN_GROUPS, type SettingsShown } from '@credo/shared';
import type { TFunction } from 'i18next';
import { describe, expect, it } from 'vitest';
import { OPERATOR_GROUPS, OPERATOR_ROWS } from './companyGroups';
import { COMPANY_PAGES, rootTagged, SHOWN_WORDS, shownLine } from './companySections';
import { GROUPS } from './settingsGroups';

const t = ((key: string, options?: Record<string, string>) =>
  options ? `${key}:${JSON.stringify(options)}` : key) as unknown as TFunction;

describe('the pages and the rows', () => {
  it('has every page of a company once: the ticks, the eleven sections at their own addresses, the staff items, the operator’s rows and the delete', () => {
    expect(COMPANY_PAGES).toEqual([
      'settings-shown',
      'branding',
      'languages',
      'staff-setup',
      'customer-setup',
      'order-setup',
      'delivery-setup',
      'reconcile',
      'flow',
      'product-setup',
      'prices',
      'stock',
      'staff',
      'sign-in-methods',
      'root-password',
      'settings-file',
      'move',
      'delete',
    ]);
    expect(new Set(COMPANY_PAGES).size).toBe(COMPANY_PAGES.length);
  });

  it('puts each of the operator’s own rows in one of its two groups, and the words of the ticks read off the eleven sections', () => {
    const groups = OPERATOR_GROUPS.map(({ group }) => group);
    expect(groups).toEqual(['signIn', 'storage']);
    expect(OPERATOR_ROWS.every((row) => groups.includes(row.group))).toBe(true);
    expect(SHOWN_WORDS.map(([key]) => key)).toEqual(GROUPS.map((group) => group.id));
    expect(new Set(SHOWN_WORDS.map(([key]) => key))).toEqual(new Set(SHOWN_GROUPS));
  });
});

describe('the line of the root row', () => {
  it('counts the sections the root may set and names them while they are one or two: none is 0 of eleven, three or more the count alone', () => {
    const none: SettingsShown = {
      branding: false,
      languages: false,
      staff: false,
      customers: false,
      orders: false,
      deliveries: false,
      reconcile: false,
      products: false,
      prices: false,
      stock: false,
      flow: false,
    };
    expect(shownLine(none, t)).toBe('operator.shownCount:{"on":0,"all":11}');
    expect(shownLine({ ...none, branding: true }, t)).toBe(
      'operator.shownCount:{"on":1,"all":11} · settings.group.branding.name',
    );
    expect(shownLine({ ...none, flow: true, languages: true }, t)).toBe(
      'operator.shownCount:{"on":2,"all":11} · settings.group.languages.name, settings.group.flow.name',
    );
    expect(shownLine({ ...none, flow: true, languages: true, stock: true }, t)).toBe(
      'operator.shownCount:{"on":3,"all":11}',
    );
    expect(
      shownLine(Object.fromEntries(SHOWN_GROUPS.map((key) => [key, true])) as SettingsShown, t),
    ).toBe('operator.shownCount:{"on":11,"all":11}');
  });

  it('tags a section “Root” only where it is set and not all eleven are', () => {
    const all = Object.fromEntries(SHOWN_GROUPS.map((key) => [key, true])) as SettingsShown;
    expect(SHOWN_GROUPS.some((key) => rootTagged(all, key))).toBe(false);

    const most = { ...all, flow: false };
    expect(SHOWN_GROUPS.filter((key) => rootTagged(most, key))).toHaveLength(10);
    expect(rootTagged(most, 'flow')).toBe(false);
    expect(rootTagged(most, 'branding')).toBe(true);
  });
});
