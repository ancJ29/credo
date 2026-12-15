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

  it('names no day where no day is read from the newest without a gap, in English: the line says only that the list is not complete', () => {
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

    expect(screen.getByRole('status').textContent).toBe(en.growingNone);
    expect(screen.getByRole('status').textContent).not.toContain('2026');
  });

  it('stopped with no day read from the newest says only that not all is loaded, with the press', () => {
    draw(
      <MadeDays
        kind="deliveries"
        readFrom={null}
        {...days}
        whole={false}
        stopped
        onRetry={vi.fn()}
      />,
      'vi',
    );

    expect(screen.getByText(vi_.stoppedNone)).toBeTruthy();
    expect(screen.getByRole('button', { name: DICTIONARIES.vi.common.retry })).toBeTruthy();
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
