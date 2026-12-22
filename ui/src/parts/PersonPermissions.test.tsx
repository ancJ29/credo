import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth, type Width } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { RecordSections } from '../components/organisms/SectionCard';
import { PersonPermissions } from './PersonPermissions';
import { RIGHT_TICKS } from '../../tests/rights';

const words = DICTIONARIES.vi;

const drawn = (editing: boolean, onChange = vi.fn(), againstBase = false) => {
  draw(
    <RecordSections editing={editing}>
      <PersonPermissions
        own={{ 'staff.canView': false }}
        below={[{ 'staff.canView': true, 'orders.canView': true }, {}]}
        fields={[]}
        busy={false}
        onChange={onChange}
        onUndo={vi.fn()}
        onSave={vi.fn()}
        editing={editing}
        againstBase={againstBase}
      />
    </RecordSections>,
    'vi',
  );
  return onChange;
};

const tick = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });

describe('PersonPermissions', () => {
  it.each<Width>(['wide', 'rows', 'phone'])(
    'draws every right once as a tick, the one set against the department and position with a dot, at %s',
    async (width) => {
      atWidth(width);
      drawn(true);
      // on a phone the areas stay folds while edited: each is pressed open
      if (width === 'phone') {
        for (const area of Object.values(words.permissions.area)) {
          await userEvent.click(screen.getByRole('button', { name: area }));
        }
        await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(RIGHT_TICKS));
      }

      expect(screen.getAllByRole('checkbox')).toHaveLength(RIGHT_TICKS);
      expect(tick(words.permissions.staff_canView).checked).toBe(false);
      expect(tick(words.permissions.orders_canView).checked).toBe(true);
      expect(
        document.getElementById(
          tick(words.permissions.staff_canView).getAttribute('aria-describedby') ?? '',
        )?.textContent,
      ).toBe(words.permissions.differsPerson);
      expect(screen.queryAllByRole('radio')).toHaveLength(0);
    },
  );

  it('presses a right back to what the department gives, which stores nothing', async () => {
    const onChange = drawn(true);

    await userEvent.click(tick(words.permissions.staff_canView));
    expect(onChange).toHaveBeenLastCalledWith({});
    await userEvent.click(tick(words.permissions.orders_canView));
    expect(onChange).toHaveBeenLastCalledWith({
      'staff.canView': false,
      'orders.canView': false,
    });
  });

  it('on a phone, read, every area is a closed fold whose line says the rights given, the dot on the one that differs; its ticks, opened, are disabled', async () => {
    atWidth('phone');
    drawn(false);

    const head = screen.getByRole('button', { name: words.permissions.area.orders });
    expect(head.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.getAllByText(words.permissions.none).length).toBeGreaterThan(0);
    expect(head.getAttribute('aria-describedby')).toBeTruthy();
    expect(document.getElementById(head.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      words.permissions.act.view,
    );
    expect(document.querySelectorAll('[data-head-dot]')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: words.permissions.area.staff }));
    await screen.findAllByRole('checkbox');
    expect(tick(words.permissions.staff_canView).disabled).toBe(true);
  });

  it('on a phone the areas stay folds while the record edits, and the ticks of one opened can be pressed', async () => {
    atWidth('phone');
    drawn(true);

    const head = screen.getByRole('button', { name: words.permissions.area.staff });
    expect(head.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    await userEvent.click(head);
    await screen.findAllByRole('checkbox');
    expect(tick(words.permissions.staff_canView).disabled).toBe(false);
  });

  it('on a PC the ticks can be pressed without editing', () => {
    drawn(false);

    expect(tick(words.permissions.staff_canView).disabled).toBe(false);
  });

  it('says what a person with no department and no position is read against: everyone’s permissions', () => {
    drawn(true, vi.fn(), true);

    expect(
      document.getElementById(
        tick(words.permissions.staff_canView).getAttribute('aria-describedby') ?? '',
      )?.textContent,
    ).toBe(words.permissions.differsBase);
    expect(screen.getAllByText(words.permissions.differsBase).length).toBeGreaterThan(0);
    expect(screen.queryByText(words.permissions.differsPerson)).toBeNull();
  });
});
