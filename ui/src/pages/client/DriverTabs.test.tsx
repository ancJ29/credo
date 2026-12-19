import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';

const TUNG = 'EMP-0005';

describe('the driver’s tabs on a phone', () => {
  it('a company with its own steps gives a driver four tabs, each drawn whole with its count, in one list', async () => {
    atWidth('phone');
    openApp('/my-deliveries', { as: TUNG, language: 'vi', ownStatuses: true });

    await waitFor(() =>
      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        expect.stringMatching(/^Chờ lấy hàng · \d+$/),
        expect.stringMatching(/^Đang giao · \d+$/),
        expect.stringMatching(/^Đã giao · \d+$/),
        expect.stringMatching(/^Không giao · \d+$/),
      ]),
    );
    expect(screen.getAllByRole('tablist')).toHaveLength(1);
  });
});
