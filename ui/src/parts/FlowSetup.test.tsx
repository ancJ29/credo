import { DEFAULT_FLOW } from '@credo/shared';
import { DEMO_WAREHOUSE } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { choose } from '../../tests/choose';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { FlowSetup } from './FlowSetup';

const doc = { flow: DEFAULT_FLOW, version: 'v1' };

describe('FlowSetup', () => {
  it('draws the title and the way back it is given', () => {
    draw(
      <FlowSetup
        head={{ title: 'Statuses', back: { href: '/settings', children: 'Settings' } }}
        doc={doc}
        page={{ onSignedOut: vi.fn() }}
        save={vi.fn()}
        put={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Statuses' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
  });

  it('draws the title with no way back where the page is given none (the one section open)', () => {
    draw(
      <FlowSetup
        head={{ title: 'Statuses' }}
        doc={doc}
        page={{ onSignedOut: vi.fn() }}
        save={vi.fn()}
        put={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Statuses' })).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('on a phone the head is the section pages’ title row: the way back, the title, the pencil, and “Cancel” in its place while editing', async () => {
    atWidth('phone');
    draw(
      <FlowSetup
        head={{ title: 'Statuses', back: { href: '/settings', children: 'Settings' } }}
        doc={doc}
        page={{ onSignedOut: vi.fn() }}
        save={vi.fn()}
        put={vi.fn()}
      />,
    );

    const row = screen
      .getByRole('heading', { level: 2, name: 'Statuses' })
      .closest<HTMLElement>('[data-title-row]')!;
    expect(row.contains(screen.getByRole('link', { name: 'Settings' }))).toBe(true);
    expect(row.contains(screen.getByRole('button', { name: 'Edit' }))).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(row.contains(screen.getByRole('button', { name: 'Cancel editing' }))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel editing' }));
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
  });

  it('says, before the save, that a step with its own list loses its use as the step a give lands on', async () => {
    atWidth('wide');
    const user = userEvent.setup({ delay: null });
    const words = DICTIONARIES.en.flow;
    draw(
      <FlowSetup
        head={{ title: 'Statuses' }}
        doc={{ flow: DEMO_WAREHOUSE, version: 'v1' }}
        limited={['order/on-the-way', 'order/prepared']}
        page={{ onSignedOut: vi.fn() }}
        save={vi.fn()}
        put={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const given = () => screen.getByRole<HTMLInputElement>('combobox', { name: words.given });
    const note = () =>
      screen.queryByText(words.edit.givenLimited.replace('{{name}}', 'On its way'));
    expect(note()).toBeNull();

    await choose(user, given(), 'On its way');
    expect(note()).toBeTruthy();
    await choose(user, given(), words.givenNone);
    expect(note()).toBeNull();
  }, 30_000);
});
