import { colourValues, type FlowColour } from '@credo/shared';
import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { TONES } from '../../design-system/tokens';
import { DICTIONARIES } from '../../i18n';
import { DangerZone } from './DangerZone';

const words = DICTIONARIES.en.parts;

/** A colour value as the browser reads it back from a style (jsdom turns a hex into `rgb(...)`). */
const asStyled = (value: string) => {
  const probe = document.createElement('div');
  probe.style.color = value;
  return probe.style.color;
};

const rows = (lock: () => void, remove: () => void) => [
  { title: 'Lock the account', line: 'Disable the sign-in', icon: <svg />, onAct: lock },
  { title: 'Delete', line: 'Remove for good', icon: <svg />, onAct: remove },
];

describe('DangerZone', () => {
  it('draws its title in capitals in the danger tone, in a card of the danger tone’s tint and edge', () => {
    draw(<DangerZone rows={rows(vi.fn(), vi.fn())} />);

    const title = screen.getByRole('heading', { name: words.dangerZone, level: 3 });
    expect(title.getAttribute('style')).toContain('text-transform: uppercase');
    expect(title.getAttribute('style')).toContain(`--mantine-color-${TONES.danger}`);
    const card = title.closest('section')!;
    expect(card.getAttribute('data-with-border')).toBe('true');
    expect(card.getAttribute('style')).toContain(`--mantine-color-${TONES.danger}-light`);
    expect(card.getAttribute('style')).toContain(`--mantine-color-${TONES.danger}-outline`);
  });

  it('draws each row as a title over its line, parted by a dashed line, with a framed button named by the title', async () => {
    const lock = vi.fn();
    const remove = vi.fn();
    const { container } = draw(<DangerZone rows={rows(lock, remove)} />);

    const card = screen.getByRole('heading', { name: words.dangerZone }).closest('section')!;
    expect(within(card).getByText('Disable the sign-in')).toBeTruthy();
    expect(within(card).getByText('Remove for good')).toBeTruthy();
    expect(container.querySelectorAll('[data-variant="dashed"]')).toHaveLength(1);
    const first = screen.getByRole('button', { name: 'Lock the account' });
    expect(first.getAttribute('data-variant')).toBe('default');
    await userEvent.click(first);
    expect(lock).toHaveBeenCalledOnce();
    expect(remove).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(remove).toHaveBeenCalledOnce();
  });

  it('with one row it draws no dividing line, and its buttons are not red', () => {
    const { container } = draw(<DangerZone rows={rows(vi.fn(), vi.fn()).slice(1)} />);

    expect(container.querySelectorAll('[data-variant="dashed"]')).toHaveLength(0);
    const button = screen.getByRole('button', { name: 'Delete' });
    expect(button.getAttribute('style') ?? '').not.toContain(TONES.danger);
  });

  it('keeps each act’s reason line for a screen reader: the framed button on a PC and the whole-row press on a phone are described by it', () => {
    const described = (name: string) => {
      const button = screen.getByRole('button', { name, hidden: true });
      return document.getElementById(button.getAttribute('aria-describedby') ?? '')?.textContent;
    };
    const pc = draw(<DangerZone rows={rows(vi.fn(), vi.fn())} />);
    expect(described('Delete')).toBe('Remove for good');
    pc.unmount();
    atWidth('phone');
    draw(<DangerZone collapsible rows={rows(vi.fn(), vi.fn())} />);
    fireEvent.click(screen.getByRole('button', { name: words.dangerZone }));
    expect(described('Lock the account')).toBe('Disable the sign-in');
    expect(described('Delete')).toBe('Remove for good');
  });

  it('status-colors#S16: on a phone a row given a colour draws its icon and title in it, one given none stays red, and the zone’s own title stays red', () => {
    atWidth('phone');
    draw(
      <DangerZone
        collapsible
        rows={[
          { ...rows(vi.fn(), vi.fn())[0], colour: 'info' },
          { ...rows(vi.fn(), vi.fn())[1], colour: 'hue-4' },
          { title: 'Close', line: 'Shut it', icon: <svg />, onAct: vi.fn() },
          {
            title: 'Odd',
            line: 'A colour no list holds',
            icon: <svg />,
            onAct: vi.fn(),
            colour: 'constructor' as FlowColour,
          },
        ]}
      />,
    );
    const zone = screen.getByRole('button', { name: words.dangerZone });
    expect(zone.getAttribute('style') ?? '').not.toContain('hue');
    fireEvent.click(zone);
    const style = (name: string) =>
      screen.getByRole('button', { name, hidden: true }).getAttribute('style') ?? '';
    expect(style('Lock the account')).toContain(asStyled(colourValues('info')!.text));
    expect(style('Delete')).toContain(asStyled(colourValues('hue-4')!.text));
    expect(style('Close')).toContain(`--mantine-color-${TONES.danger}`);
    expect(style('Odd')).toContain(`--mantine-color-${TONES.danger}`);
    const title = screen.getByText('Delete', { selector: 'p' });
    expect(title.getAttribute('style') ?? '').toContain(asStyled(colourValues('hue-4')!.text));
    expect(screen.getByText('Close', { selector: 'p' }).getAttribute('style') ?? '').toContain(
      `--mantine-color-${TONES.danger}`,
    );
  });

  it.each([false, true])(
    'a row with no line draws its act alone, described by nothing, on a phone %s',
    (collapsible) => {
      draw(
        <DangerZone
          collapsible={collapsible}
          rows={[{ title: 'Delete', icon: <svg />, onAct: vi.fn() }]}
        />,
      );
      const fold = screen.queryByRole('button', { name: words.dangerZone });
      if (fold) fireEvent.click(fold);

      const act = screen.getByRole('button', { name: 'Delete', hidden: true });
      expect(act.getAttribute('aria-describedby')).toBeNull();
    },
  );
});
