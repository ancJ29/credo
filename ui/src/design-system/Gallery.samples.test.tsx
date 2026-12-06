import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { Gallery } from './Gallery';
import { SAMPLES } from './samples';

const BASE = '/48b74d079/gallery';
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Gallery test />
    </MemoryRouter>,
  );
const part = () => within(screen.getByRole('article'));
const figure = (name: string) => within(part().getByRole('figure', { name }));

describe('Gallery, the samples', () => {
  it('ActionButton draws itself busy, disabled, wide on a phone and with an icon', () => {
    open(`${BASE}/atoms/action-button`);
    const names = part()
      .getAllByRole('figure')
      .map((each) => each.getAttribute('aria-label'));
    expect(names).toEqual([
      'Main',
      'Other',
      'Quiet',
      'Danger',
      'Busy',
      'Disabled',
      'Wide, on a phone',
      'With an icon',
    ]);
    const busy = figure('Busy').getByRole('button');
    expect(busy.hasAttribute('data-loading')).toBe(true);
    expect(figure('Disabled').getByRole('button').hasAttribute('disabled')).toBe(true);
    expect(figure('With an icon').getByRole('button').querySelector('svg')).not.toBeNull();
    const frame = part().getByTitle<HTMLIFrameElement>('Wide, on a phone, at the phone’s width');
    atWidth('phone');
    act(() => {
      fireEvent.load(frame);
    });
    const wide = within(frame.contentDocument!.body).getByRole('button', { name: SAMPLES.vi.save });
    expect(wide.getAttribute('style')).toContain('width: 100%');
  });

  it('FormMessage draws a message with an act under its words', () => {
    open(`${BASE}/molecules/form-message`);
    const withAct = figure('With an act');
    expect(withAct.getByRole('alert').textContent).toContain(SAMPLES.vi.messages['Error']);
    expect(withAct.getByRole('button', { name: DICTIONARIES.vi.common.retry })).toBeDefined();
  });

  it('PageState’s failed picture says the failed load’s message', () => {
    open(`${BASE}/organisms/page-state`);
    expect(figure('Failed').getByRole('alert').textContent).toBe(DICTIONARIES.vi.common.loadFailed);
  });

  it('English samples keep a record’s data as it is in Vietnamese, only the app’s words change', () => {
    window.localStorage.setItem('credo-gallery-language', 'en');
    open(`${BASE}/pages/the-page-base`);
    const page = within(part().getByRole('figure', { name: 'A page, from parts' }));
    expect(page.getByRole('link', { name: SAMPLES.vi.people[1].name })).toBeDefined();
    expect(
      page.getByRole('columnheader', { name: DICTIONARIES.en.lists.columns.name }),
    ).toBeDefined();
    for (const key of ['person', 'shop', 'departmentValue', 'staffMember', 'shortName'] as const)
      expect(SAMPLES.en[key]).toBe(SAMPLES.vi[key]);
    expect(SAMPLES.en.lines).toEqual(SAMPLES.vi.lines);
    expect(SAMPLES.en.save).not.toBe(SAMPLES.vi.save);
    window.localStorage.removeItem('credo-gallery-language');
  });
});
