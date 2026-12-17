import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { CopyAge, CopyFailed } from './CopyAge';

const words = DICTIONARIES.en.common;
const NOW = Date.UTC(2026, 10, 28, 9, 0, 0);
const MINUTE = 60_000;

afterEach(() => {
  vi.useRealTimers();
});

const shown = (ago: number, over: Partial<Parameters<typeof CopyAge>[0]> = {}) =>
  draw(
    <CopyAge
      checkedAt={NOW - ago}
      failed={false}
      checking={false}
      onRefresh={() => undefined}
      {...over}
    />,
  );

describe('the age of the copy', () => {
  it('Says nothing under a minute, with the icon alone, then minutes, hours and days, with the number', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: NOW });
    for (const [ago, text] of [
      [0, ''],
      [59_000, ''],
      [3 * MINUTE, words.copyMinutes.replace('{{count}}', '3')],
      [2 * 60 * MINUTE + 5, words.copyHours.replace('{{count}}', '2')],
      [3 * 24 * 60 * MINUTE, words.copyDays.replace('{{count}}', '3')],
      [-5000, ''],
    ] as const) {
      const drawn = shown(ago);
      expect(screen.getByTestId('copy-age').textContent, String(ago)).toBe(text);
      expect(screen.getByRole('button', { name: words.copyRefresh }), String(ago)).toBeDefined();
      drawn.unmount();
    }
  });

  it('Quiet, draws nothing of a copy under a minute old, no icon ever, and says the age once a minute old or a check failed', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: NOW });
    const fresh = shown(10_000, { quiet: true });
    expect(screen.queryByTestId('copy-age')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    fresh.unmount();
    const old = shown(3 * MINUTE, { quiet: true });
    expect(screen.getByTestId('copy-age').textContent).toBe(
      words.copyMinutes.replace('{{count}}', '3'),
    );
    expect(screen.queryByRole('button')).toBeNull();
    old.unmount();
    shown(10_000, { quiet: true, failed: true });
    expect(screen.getByTestId('copy-age').textContent).toContain(words.copyFailed);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('Reads the clock again as time passes, and the refresh icon says now and asks for a check', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: NOW });
    const refresh = vi.fn();
    shown(0, { onRefresh: refresh });
    expect(screen.getByTestId('copy-age').textContent).toBe('');

    vi.setSystemTime(NOW + 3 * MINUTE);
    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(screen.getByTestId('copy-age').textContent).toBe(
      words.copyMinutes.replace('{{count}}', '3'),
    );

    // the icon is a button by its name; a press reads the time again at once
    vi.setSystemTime(NOW + 3 * MINUTE + 5000);
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(screen.getByRole('button', { name: words.copyRefresh }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('Says a failed check kept the copy, and shows the icon at work while it checks', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: NOW });
    shown(2 * MINUTE, { failed: true, checking: true });
    expect(screen.getByTestId('copy-age').textContent).toContain(words.copyFailed);
    expect(
      screen.getByRole('button', { name: words.copyRefresh }).hasAttribute('data-loading'),
    ).toBe(true);
  });
});

describe('CopyFailed', () => {
  it('says nothing while reads succeed, the saved copy where a held day failed, and a day never read in its own line', () => {
    const { unmount } = draw(<CopyFailed failed={false} />);
    expect(screen.queryByTestId('copy-failed')).toBeNull();
    expect(screen.queryByTestId('day-missed')).toBeNull();
    unmount();

    const held = draw(<CopyFailed failed />);
    expect(screen.getByTestId('copy-failed').textContent).toBe(words.copyFailed);
    expect(screen.queryByTestId('day-missed')).toBeNull();
    held.unmount();

    draw(<CopyFailed failed={false} missed />);
    expect(screen.getByTestId('day-missed').textContent).toBe(words.dayMissed);
    expect(screen.queryByTestId('copy-failed')).toBeNull();
  });
});
