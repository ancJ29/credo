import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DICTIONARIES } from '../src/i18n';

/** Opens a company's page from the operator's list (at a PC's width) as a person goes: its name opens the quick view, whose foot opens the page; then presses the card with these words. */
export async function pressCompanyCard(code: string, card: string) {
  const row = await screen.findByRole('row', { name: new RegExp(code) });
  await userEvent.click(within(row).getAllByRole('button')[0]);
  const sheet = within(await screen.findByRole('dialog'));
  await userEvent.click(
    sheet.getByRole('button', {
      name: new RegExp(
        `^(${DICTIONARIES.en.operator.companySettings}|${DICTIONARIES.vi.operator.companySettings})$`,
      ),
    }),
  );
  await userEvent.click(await screen.findByRole('link', { name: new RegExp(`^${card}`) }));
}
