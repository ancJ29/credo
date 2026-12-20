import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { expect } from 'vitest';
import { DICTIONARIES } from '../src/i18n';

const words = DICTIONARIES.vi.settings.prices;

/** Answers the question a new company is asked before its first order, product or import: "Có" by default, "Không" with `yes` false. */
export async function answerPrices(user: UserEvent, yes = true) {
  const dialog = within(await screen.findByRole('dialog', { name: words.askTitle }));
  await user.click(dialog.getByRole('radio', { name: yes ? words.askYes : words.askNo }));
  await user.click(dialog.getByRole('button', { name: words.askContinue }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: words.askTitle })).toBeNull());
}
