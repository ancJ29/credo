import { Checkbox } from '@mantine/core';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { TicksPage, useTicks } from './TicksPage';

const words = DICTIONARIES.en;
const BACK = { href: '/operator/clients/demo', children: 'Minh Phát' };

const props = (over: Partial<Parameters<typeof TicksPage>[0]> = {}) => ({
  title: 'Fields',
  back: BACK,
  saved: false,
  changed: [],
  busy: false,
  onUndo: vi.fn(),
  onSubmit: vi.fn(),
  children: <Checkbox label="Photo" />,
  ...over,
});
const page = (over: Partial<Parameters<typeof TicksPage>[0]> = {}) =>
  draw(<TicksPage {...props(over)} />);

describe('TicksPage', () => {
  it('draws the way back above the title and the ticks, and no bar, mark or message while nothing changed', () => {
    page();

    expect(screen.getByRole('link', { name: 'Minh Phát' }).getAttribute('href')).toBe(BACK.href);
    expect(screen.getByRole('heading', { level: 2, name: 'Fields' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Photo' })).toBeTruthy();
    expect(screen.queryByTestId('save-bar')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('draws the save bar while a tick differs, naming the group and each change, with Undo and Save', async () => {
    const onUndo = vi.fn();
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    page({ changed: ['Photo', 'Address'], onUndo, onSubmit });

    expect(screen.getByText(words.settings.dirtyMany.replace('{{count}}', '2'))).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.settings.undo }));
    expect(onUndo).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('holds the save and says why in the bar when it is given a problem', () => {
    page({ changed: ['Photo'], problem: 'Keep one on.' });

    expect(screen.getByText('Keep one on.')).toBeTruthy();
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: words.settings.save }).disabled,
    ).toBe(true);
  });

  it('shows the wait on the save', () => {
    page({ changed: ['Photo'], busy: true });
    expect(
      screen.getByRole('button', { name: words.settings.save }).hasAttribute('data-loading'),
    ).toBe(true);
  });

  it('draws the “Saved” mark by the title once saved', () => {
    page({ saved: true });
    expect(screen.getByRole('status').textContent).toBe(words.settings.savedMark);
  });

  it('draws the “Saved” mark as a message of the saved kind', () => {
    page({ saved: true });
    expect(screen.getByRole('status').className).toContain('mantine-Alert-root');
  });

  it('draws what the last save said above the ticks', () => {
    page({ message: <p>Not saved.</p> });
    expect(screen.getByText('Not saved.')).toBeTruthy();
  });

  it('a newer record that is not carried keeps what was ticked, and the press only clears the message', async () => {
    function Ticks() {
      const { ticks, tick, page } = useTicks({
        doc: { on: { photo: false }, version: null },
        ticksOf: (doc) => doc.on,
        words: [['photo', 'setup.fieldPhoto']],
        text: { failed: 'Failed.', conflict: 'Someone first.' },
        save: () => Promise.resolve({ kind: 'conflict', current: null as never }),
        onSignedOut: vi.fn(),
      });
      return (
        <TicksPage title="Fields" back={BACK} {...page}>
          <Checkbox
            label="Photo"
            checked={ticks.photo}
            onChange={(event) => tick('photo', event.currentTarget.checked)}
          />
        </TicksPage>
      );
    }
    draw(<Ticks />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Photo' }));
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    await userEvent.click(await screen.findByRole('button', { name: words.operator.ticksReload }));

    expect(screen.queryByText('Someone first.')).toBeNull();
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Photo' }).checked).toBe(false);
  });
});
