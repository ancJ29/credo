import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { MadeDays } from './MadeDays';

const vi_ = DICTIONARIES.vi.madeDays;
const en = DICTIONARIES.en.madeDays;
const days = { to: '2026-12-15' };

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

  it('draws nothing once every day is held: a whole list is no news, and has no press', () => {
    const drawn = draw(
      <MadeDays
        kind="deliveries"
        readFrom="2026-09-17"
        {...days}
        whole
        stopped={false}
        onRetry={vi.fn()}
      />,
      'vi',
    );

    expect(drawn.queryByText(/./)).toBeNull();
    expect(drawn.container.querySelector('[data-made-days="whole"]')).not.toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
