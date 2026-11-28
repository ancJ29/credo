import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { TONES } from '../../design-system/tokens';
import { en } from '../../i18n/en';
import { Countdown } from './Countdown';

const MINUTE = 60_000;
const START = new Date('2026-11-29T09:00:00Z').getTime();

const show = () =>
  draw(
    <Countdown
      endsAt={START + 15 * MINUTE}
      total={15 * MINUTE}
      warnUnder={2 * MINUTE}
      ended="Expired"
    />,
  );
const bar = () => document.querySelector('[role="progressbar"], .mantine-Progress-root')!;
const section = () => document.querySelector('.mantine-Progress-section')!;
const text = (words: string) => screen.getByText(words);
const tick = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

describe('Countdown', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(START);
  });
  afterEach(() => vi.useRealTimers());

  it('reads in whole minutes while there are more than two, steady through the first minute, over a full bar', () => {
    show();

    expect(text(en.parts.countdownMinutes.replace('{{count}}', '15'))).toBeDefined();
    const full = section().getAttribute('style');
    tick(30_000);
    expect(text(en.parts.countdownMinutes.replace('{{count}}', '15'))).toBeDefined();
    expect(section().getAttribute('style')).toBe(full);
    tick(60_000);
    expect(text(en.parts.countdownMinutes.replace('{{count}}', '14'))).toBeDefined();
    expect(bar()).not.toBeNull();
  });

  it('reads by the second in its last two minutes, in the warning tone, and then at zero in the ended words', () => {
    show();

    tick(13 * MINUTE);
    const warn = text(en.parts.countdownSeconds.replace('{{time}}', '02:00'));
    expect(warn.getAttribute('style') ?? '').toContain(`--mantine-color-${TONES.warning}-`);
    expect(section().getAttribute('style') ?? '').toContain(TONES.warning);
    tick(1_000);
    expect(text(en.parts.countdownSeconds.replace('{{time}}', '01:59'))).toBeDefined();
    tick(MINUTE + 58_000);
    expect(text(en.parts.countdownSeconds.replace('{{time}}', '00:01'))).toBeDefined();
    tick(1_000);
    expect(text('Expired')).toBeDefined();
    // a clock past its end stays at the ended words
    tick(5_000);
    expect(text('Expired')).toBeDefined();
  });

  it('never reads more than the whole run, as when this clock runs behind the one that set the end', () => {
    draw(
      <Countdown
        endsAt={START + 15 * MINUTE + 5_000}
        total={15 * MINUTE}
        warnUnder={2 * MINUTE}
        ended="Expired"
      />,
    );

    expect(text(en.parts.countdownMinutes.replace('{{count}}', '15'))).toBeDefined();
  });

  it('keeps no timer once it is gone', () => {
    const { unmount } = show();
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
