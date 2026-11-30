import { Checkbox } from '@mantine/core';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { TicksPage } from './TicksPage';

const words = DICTIONARIES.en;
const BACK = { href: '/operator/clients', children: 'Clients' };

const page = (over: Partial<Parameters<typeof TicksPage>[0]> = {}) =>
  draw(
    <TicksPage
      title="Fields"
      intro="Choose what is recorded."
      back={BACK}
      saveLabel="Save"
      busy={false}
      onSubmit={vi.fn()}
      {...over}
    >
      <Checkbox label="Photo" />
    </TicksPage>,
  );

describe('TicksPage', () => {
  it('draws the way back above the title, the intro under it, the ticks, a save and a cancel back', () => {
    page();

    expect(screen.getByRole('link', { name: 'Clients' }).getAttribute('href')).toBe(BACK.href);
    expect(screen.getByRole('heading', { level: 2, name: 'Fields' })).toBeTruthy();
    expect(screen.getByText('Choose what is recorded.')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Photo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(screen.getByRole('link', { name: words.parts.cancel }).getAttribute('href')).toBe(
      BACK.href,
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says what the last save said above the ticks, each kind as its message', () => {
    const { rerender } = page({ message: { kind: 'success', text: 'Saved.' } });
    expect(screen.getByRole('status').textContent).toBe('Saved.');

    rerender(
      <TicksPage
        title="Fields"
        intro="x"
        back={BACK}
        saveLabel="Save"
        busy={false}
        onSubmit={vi.fn()}
        message={{ kind: 'error', text: 'Not saved.' }}
      >
        <Checkbox label="Photo" />
      </TicksPage>,
    );
    expect(screen.getByRole('alert').textContent).toBe('Not saved.');
  });

  it('sends the form on the save, and shows the wait on it', async () => {
    page({ busy: true });
    expect(screen.getByRole('button', { name: 'Save' }).hasAttribute('data-loading')).toBe(true);
  });

  it('sends the form when it is pressed', async () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    page({ onSubmit });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSubmit).toHaveBeenCalledOnce();
  });
});
