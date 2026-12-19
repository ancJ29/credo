import { FLOW_COLOURS, type FlowColour, ORDER_STATES, REQUEST_STATES } from '@credo/shared';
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

/** The badge's own element as it was drawn before a company could give a colour. */
const BEFORE =
  '<div style="--badge-radius: calc(0.25rem * var(--mantine-scale)); --badge-bg: var(--mantine-color-warning-light); --badge-color: var(--mantine-color-warning-light-color); --badge-bd: calc(0.0625rem * var(--mantine-scale)) solid transparent; text-transform: none;" class="_root_0cad96 m_347db0ec mantine-Badge-root" data-variant="light" data-status="confirmed"><span class="_label_0cad96 m_5add502a mantine-Badge-label">Confirmed</span></div>';

describe('StatusBadge, a company’s colour', () => {
  const styleOf = (colour?: FlowColour) => {
    const view = render(
      <Providers colour="#2f7d6d" language="en" test>
        <StatusBadge status="confirmed" stepColour={colour} />
      </Providers>,
    );
    const badge = screen.getByText(WORD.confirmed).closest('[data-status]') as HTMLElement;
    const found = { style: badge.getAttribute('style') ?? '', html: badge.outerHTML };
    view.unmount();
    return found;
  };

  it('status-colors#S1: draws exactly as before with no colour given', () => {
    const none = styleOf();
    expect(none.style).toContain(`--mantine-color-${TONES.warning}-`);
    expect(none.style).not.toContain('--credo-dept');
    expect(none.html).toBe(BEFORE);
    // a colour no list holds (an inherited name) leaves the stage's tone
    expect(styleOf('constructor' as FlowColour).html).toBe(BEFORE);
  });

  it('status-colors#S1: draws each of the thirteen in its own colour: the four meanings in their tones, the nine hues in the departments’ colours', () => {
    const drawn = new Set<string>();
    for (const colour of FLOW_COLOURS) {
      const { style } = styleOf(colour);
      drawn.add(style);
      if (colour.startsWith('hue-')) {
        expect(style, colour).toContain(`--credo-dept-${colour.slice(4)}`);
      } else {
        expect(style, colour).toContain(`--mantine-color-${TONES[colour as keyof typeof TONES]}-`);
      }
    }
    expect(drawn.size).toBe(13);
  });
});
