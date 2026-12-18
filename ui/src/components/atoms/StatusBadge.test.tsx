import { ORDER_STATES, REQUEST_STATES } from '@credo/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Providers } from '../../frame/Providers';
import { GUIDELINE } from '../../design-system/guideline';
import { TONES } from '../../design-system/tokens';
import { en } from '../../i18n/en';
import { STATUS_TONE, STATUSES, StatusBadge, type Status } from './StatusBadge';

const draw = (status: Status) =>
  render(
    <Providers colour="#2f7d6d" language="en" test>
      <StatusBadge status={status} />
    </Providers>,
  );

/** The word each status is said in, from the dictionary the screens read. */
const WORD: Record<Status, string> = {
  draft: en.orders.state.draft,
  confirmed: en.orders.state.confirmed,
  fulfilled: en.orders.state.fulfilled,
  cancelled: en.orders.state.cancelled,
  waiting: en.orders.state.waiting,
  delivered: en.orders.state.delivered,
  active: en.staff.chipActive,
  inactive: en.staff.chipInactive,
};

describe('StatusBadge', () => {
  it('takes every status the records carry, each with one tone and one word', () => {
    // A set that found nothing would quiet the loop below.
    expect(STATUSES.length).toBeGreaterThan(6);
    for (const carried of [...ORDER_STATES, ...REQUEST_STATES, 'active', 'inactive'])
      expect(STATUSES, carried).toContain(carried);
    expect(Object.keys(STATUS_TONE).sort()).toEqual([...STATUSES].sort());
    for (const status of STATUSES) {
      const { unmount } = draw(status);
      const badge = screen.getByText(WORD[status]);
      expect(badge.closest('[data-status]')?.getAttribute('data-status'), status).toBe(status);
      expect(badge.closest('[data-status]')?.getAttribute('style'), status).toContain(
        `--mantine-color-${TONES[STATUS_TONE[status]]}-`,
      );
      unmount();
    }
  });

  it('draws plain case at every width, never small capitals', () => {
    draw('active');

    expect(screen.getByText(WORD.active).closest('[data-status]')?.getAttribute('style')).toMatch(
      /text-transform:\s*none/,
    );
  });

  it('draws a state it has no word for as the state itself, in the quiet tone', () => {
    draw('sent-on' as Status);
    const badge = screen.getByText('sent-on').closest('[data-status]');
    expect(badge?.getAttribute('data-status')).toBe('sent-on');
    expect(badge?.getAttribute('style')).toContain(`--mantine-color-${TONES.info}-`);
  });

  it('own-statuses#12: says the company’s own word in the status’s tone, and the state’s own word where it gives none', () => {
    const { rerender } = render(
      <Providers colour="#2f7d6d" language="en" test>
        <StatusBadge status="confirmed" word="Đang giao" />
      </Providers>,
    );
    const badge = screen.getByText('Đang giao').closest('[data-status]');
    expect(badge?.getAttribute('data-status')).toBe('confirmed');
    expect(badge?.getAttribute('style')).toContain(`--mantine-color-${TONES.warning}-`);
    rerender(
      <Providers colour="#2f7d6d" language="en" test>
        <StatusBadge status="confirmed" word={undefined} />
      </Providers>,
    );
    expect(screen.getByText(en.orders.state.confirmed)).toBeTruthy();
  });

  it('its contract’s states name each status and the tone the part draws it at', () => {
    const states = GUIDELINE.contracts.find((contract) => contract.part === 'StatusBadge')!.states;
    expect(states.map((state) => state.name)).toEqual([...STATUSES]);
    for (const { name, tone } of states) expect(tone, name).toBe(STATUS_TONE[name as Status]);
  });
});

describe('StatusBadge, a department’s turn', () => {
  it('draws the chip in the department’s colour when given its slot, as before without one', () => {
    const slotted = render(
      <Providers colour="#2f7d6d" language="en" test>
        <StatusBadge status="confirmed" slot={3} />
      </Providers>,
    );
    const style = screen.getByText(WORD.confirmed).closest('[data-status]')?.getAttribute('style');
    expect(style).toContain('--credo-dept-3');
    expect(style).not.toContain(`--mantine-color-${TONES.warning}-`);
    slotted.unmount();
    const plain = draw('confirmed');
    const before = screen.getByText(WORD.confirmed).closest('[data-status]')?.getAttribute('style');
    expect(before).toContain(`--mantine-color-${TONES.warning}-`);
    expect(before).not.toContain('--credo-dept');
    plain.unmount();
  });
});
