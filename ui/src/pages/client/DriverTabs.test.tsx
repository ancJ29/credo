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
      expect(screen.getAllByRole('radio').map((tab) => tab.parentElement!.textContent)).toEqual([
        expect.stringMatching(/^\d+Chờ lấy hàng$/),
        expect.stringMatching(/^\d+Đang giao$/),
        expect.stringMatching(/^\d+Đã giao$/),
        expect.stringMatching(/^\d+Không giao$/),
      ]),
    );
    expect(screen.getAllByRole('radiogroup')).toHaveLength(1);
  });
});
