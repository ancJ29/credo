import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';

// Whether the tab row fits a phone's window is the walk's pins' to prove (the row's styles); this reads only the markup they hang on.
describe('the driver’s list on a phone', () => {
  it('Each tab’s count sits in a part of its own', async () => {
    atWidth('phone');
    openApp('/my-deliveries', { as: 'EMP-0005' });

    const tabs = await screen.findAllByRole('tab');
    // waiting, "Đã gửi", delivered and cancelled
    expect(tabs).toHaveLength(4);
    // the count alone in its element, never inside the name's
    await waitFor(() => expect(within(tabs[0]).getByText(/^\d+$/)).toBeTruthy());
  });
});
