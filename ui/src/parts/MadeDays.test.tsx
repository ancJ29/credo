import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { MadeDays } from './MadeDays';

const vi_ = DICTIONARIES.vi.madeDays;
const en = DICTIONARIES.en.madeDays;
const days = { from: '2026-09-17', to: '2026-12-15' };

describe('the line over a list read in days', () => {
  it('says how far back the list is read and that it is not complete, as a status', () => {
    draw(
      <MadeDays
        kind="deliveries"
        readFrom="2026-11-03"
        {...days}
        whole={false}
        stopped={false}
        onRetry={vi.fn()}
      />,
      'vi',
    );

    const line = screen.getByRole('status');
    expect(line.textContent).toBe(
      vi_.growing.replace('{{noun}}', vi_.noun.deliveries).replace('{{day}}', '03/11/2026'),
    );
    expect(line.textContent).toBe(
      'Đang tải tiếp: mới có đơn giao lập từ 03/11/2026, danh sách chưa đủ.',
    );
  });

  it('says the day the list stands at before any day is read as the newest, in English', () => {
    draw(
      <MadeDays
        kind="deliveries"
        readFrom={null}
        {...days}
        whole={false}
        stopped={false}
        onRetry={vi.fn()}
      />,
      'en',
    );

    expect(screen.getByRole('status').textContent).toBe(
      en.growing.replace('{{noun}}', en.noun.deliveries).replace('{{day}}', '15 Dec 2026'),
    );
  });

  it('stops at a day that could not be read, with the press to try it again', () => {
    const retry = vi.fn();
    draw(
      <MadeDays
        kind="deliveries"
        readFrom="2026-11-03"
        {...days}
        whole={false}
        stopped
        onRetry={retry}
      />,
      'vi',
    );

    expect(screen.getByText('Chưa tải hết: mới có đơn giao lập từ 03/11/2026.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: DICTIONARIES.vi.common.retry }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('says the days it covers once every one is held, and no press', () => {
    draw(
      <MadeDays
        kind="deliveries"
        readFrom={days.from}
        {...days}
        whole
        stopped={false}
        onRetry={vi.fn()}
      />,
      'vi',
    );

    expect(screen.getByText('Gồm đơn giao lập từ 17/09/2026 đến 15/12/2026.')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
