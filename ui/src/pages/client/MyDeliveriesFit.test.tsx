import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';

describe('the driver’s list fits a phone’s window', () => {
  it('Each tab’s count sits in a part of its own, in a tab row of its own, so a phone can tighten them and keep the row inside the window', async () => {
    atWidth('phone');
    openApp('/my-deliveries', { as: 'EMP-0005' });

    const tabs = await screen.findAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(screen.getByRole('tablist').className).toMatch(/tabs/);
    await waitFor(() =>
      expect(tabs[0].querySelector('[class*="section"]')?.textContent).toMatch(/^\d+$/),
    );
  });
});
