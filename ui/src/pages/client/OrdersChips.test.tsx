import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;

beforeEach(hideByWidthNow);

describe('the phone’s status chips', () => {
  it('toggle several statuses on and off in the filter, and "All" clears them', async () => {
    const user = userEvent.setup({ delay: null });
    atWidth('phone');
    openApp('/orders', { language: 'en' });

    const group = await screen.findByRole('group', { name: words.orders.chipsLabel });
    await waitFor(() => expect(within(group).getAllByRole('button').length).toBeGreaterThan(2));
    const pressed = () =>
      within(group)
        .getAllByRole('button')
        .filter((chip) => chip.getAttribute('aria-pressed') === 'true')
        .map((chip) => chip.textContent);
    const chip = (word: string) =>
      within(group)
        .getAllByRole('button')
        .find((one) => one.textContent?.startsWith(word))!;
    expect(pressed()).toHaveLength(1);
    await user.click(chip('Draft'));
    await user.click(chip('New'));
    await waitFor(() =>
      expect(pressed().map((one) => one?.replace(/\d+$/, ''))).toEqual(['Draft', 'New']),
    );
    await user.click(chip('Draft'));
    await waitFor(() => expect(pressed().map((one) => one?.replace(/\d+$/, ''))).toEqual(['New']));
    await user.click(chip('All'));
    await waitFor(() => expect(pressed()).toHaveLength(1));
    expect(pressed()[0]).toMatch(/^All/);
  });
});
