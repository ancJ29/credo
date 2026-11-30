import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** Opens a company's page from the operator's list (at a PC's width), by pressing its name in the row, then presses the card with these words. */
export async function pressCompanyCard(code: string, card: string) {
  const row = await screen.findByRole('row', { name: new RegExp(code) });
  await userEvent.click(within(row).getAllByRole('button')[0]);
  await userEvent.click(await screen.findByRole('link', { name: new RegExp(`^${card}`) }));
}
