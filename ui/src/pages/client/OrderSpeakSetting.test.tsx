// Settings > Orders, the root's own: the microphone of what the customer sent follows the orders' message.
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { SLOW } from '../../../tests/wait';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });

describe('the microphone’s tick in the orders’ settings', () => {
  it('is offered as soon as orders take a message, and not before', SLOW, async () => {
    openApp('/settings/orders', { language: 'vi' });
    const tick = (name: string) => screen.findByRole('checkbox', { name });
    const message = await tick(words.orderRules.orderByMessage);
    expect(screen.queryByRole('checkbox', { name: words.orderRules.speakMessage })).toBeNull();

    await user.click(message);
    await user.click(screen.getByRole('button', { name: words.settings.save }));

    expect(await tick(words.orderRules.speakMessage)).toBeTruthy();
  });
});
