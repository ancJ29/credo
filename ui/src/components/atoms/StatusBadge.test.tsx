import {
  colourValues,
  FLOW_COLOURS,
  type FlowColour,
  type FlowIcon,
  ORDER_STATES,
  REQUEST_STATES,
} from '@credo/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Providers } from '../../frame/Providers';
import { GUIDELINE } from '../../design-system/guideline';
import { scaledPx, TONES } from '../../design-system/tokens';
import { en } from '../../i18n/en';
import { STATUS_COLOUR, STATUSES, StatusBadge, type Status } from './StatusBadge';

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
  it('takes every status the records carry, each with one colour name and one word', () => {
    // A set that found nothing would quiet the loop below.
    expect(STATUSES.length).toBeGreaterThan(6);
    for (const carried of [...ORDER_STATES, ...REQUEST_STATES, 'active', 'inactive'])
      expect(STATUSES, carried).toContain(carried);
    expect(Object.keys(STATUS_COLOUR).sort()).toEqual([...STATUSES].sort());
    for (const status of STATUSES) {
      const { unmount } = draw(status);
      const badge = screen.getByText(WORD[status]);
      expect(badge.closest('[data-status]')?.getAttribute('data-status'), status).toBe(status);
      const values = colourValues(STATUS_COLOUR[status])!;
      const style = badge.closest('[data-status]')?.getAttribute('style');
      expect(style, status).toContain(`--badge-bg: ${values.tint}`);
      expect(style, status).toContain(`--badge-color: ${values.text}`);
      expect(style, status).toContain(`--badge-bd: 1px solid ${values.border}`);
      unmount();
    }
  });

  it('draws plain case at every width, never small capitals', () => {
    draw('active');

    expect(screen.getByText(WORD.active).closest('[data-status]')?.getAttribute('style')).toMatch(
      /text-transform:\s*none/,
    );
  });

  it('draws a state it has no word for as the state itself, in the quiet colour', () => {
    draw('sent-on' as Status);
    const badge = screen.getByText('sent-on').closest('[data-status]');
    expect(badge?.getAttribute('data-status')).toBe('sent-on');
    expect(badge?.getAttribute('style')).toContain(`--badge-bg: ${colourValues('hue-1')!.tint}`);
  });

  it('own-statuses#12: says the company’s own word in the status’s colour, and the state’s own word where it gives none', () => {
    const { rerender } = render(
      <Providers colour="#2f7d6d" language="en" test>
        <StatusBadge status="confirmed" word="Đang giao" />
      </Providers>,
    );
    const badge = screen.getByText('Đang giao').closest('[data-status]');
    expect(badge?.getAttribute('data-status')).toBe('confirmed');
    expect(badge?.getAttribute('style')).toContain(`--badge-bg: ${colourValues('info')!.tint}`);
    rerender(
      <Providers colour="#2f7d6d" language="en" test>
        <StatusBadge status="confirmed" word={undefined} />
      </Providers>,
    );
    expect(screen.getByText(en.orders.state.confirmed)).toBeTruthy();
  });

  it('its contract’s states name each status, each at a tone the theme holds', () => {
    const states = GUIDELINE.contracts.find((contract) => contract.part === 'StatusBadge')!.states;
    expect(states.map((state) => state.name)).toEqual([...STATUSES]);
    for (const { name, tone } of states) expect(Object.keys(TONES), name).toContain(tone);
  });
});

describe('StatusBadge, a company’s colour, icon and size', () => {
  const drawn = (props: {
    stepColour?: FlowColour;
    stepIcon?: FlowIcon;
    size?: 'md' | 'sm' | 'xs';
  }) => {
    const view = render(
      <Providers colour="#2f7d6d" language="en" test>
        <StatusBadge status="confirmed" {...props} />
      </Providers>,
    );
    const badge = screen.getByText(WORD.confirmed).closest('[data-status]') as HTMLElement;
    const found = { style: badge.getAttribute('style') ?? '', badge };
    return { ...found, view };
  };

  it('status-colors#S1: draws in its stage’s own colour with none given, and a name no list holds leaves it there', () => {
    const own = colourValues(STATUS_COLOUR.confirmed)!;
    for (const colour of [undefined, 'constructor' as FlowColour]) {
      const { style, view } = drawn(colour === undefined ? {} : { stepColour: colour });
      expect(style, String(colour)).toContain(`--badge-bg: ${own.tint}`);
      expect(style, String(colour)).toContain(`--badge-color: ${own.text}`);
      expect(style, String(colour)).toContain(`--badge-bd: 1px solid ${own.border}`);
      view.unmount();
    }
  });

  it('status-colors#S1: draws each of the thirteen in its own fixed values: a tint ground, a border and the text', () => {
    const seen = new Set<string>();
    for (const colour of FLOW_COLOURS) {
      const values = colourValues(colour)!;
      const { style, view } = drawn({ stepColour: colour });
      seen.add(style);
      expect(style, colour).toContain(`--badge-bg: ${values.tint}`);
      expect(style, colour).toContain(`--badge-color: ${values.text}`);
      expect(style, colour).toContain(`--badge-bd: 1px solid ${values.border}`);
      view.unmount();
    }
    expect(seen.size).toBe(13);
  });

  it('draws its three sizes, and the icon of a step before the word at the size’s icon', () => {
    const sizes = {
      md: { height: 26, text: 13, icon: 15 },
      sm: { height: 24, text: 12, icon: 14 },
      xs: { height: 22, text: 12, icon: 13 },
    } as const;
    for (const size of ['md', 'sm', 'xs'] as const) {
      const { style, badge, view } = drawn({ size, stepIcon: 'truck' });
      expect(badge.getAttribute('data-size'), size).toBe(size);
      expect(style, size).toContain(`--badge-height: ${scaledPx(sizes[size].height)}`);
      expect(style, size).toContain(`--badge-fz: ${scaledPx(sizes[size].text)}`);
      const icon = badge.querySelector('svg');
      expect(icon?.getAttribute('width'), size).toBe(String(sizes[size].icon));
      expect(icon?.getAttribute('aria-hidden'), size).toBe('true');
      view.unmount();
    }
  });

  it('draws no icon where none is given or the name is no icon’s', () => {
    for (const stepIcon of [undefined, 'constructor' as FlowIcon]) {
      const { badge, view } = drawn(stepIcon === undefined ? {} : { stepIcon });
      expect(badge.querySelector('svg'), String(stepIcon)).toBeNull();
      view.unmount();
    }
  });
});
