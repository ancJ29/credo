import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DICTIONARIES } from '../src/i18n';

/** Opens a client's row menu on the operator's list (at a PC's width) and presses the act with these words. */
export async function pressClientAct(code: string, act: string) {
  const row = await screen.findByRole('row', { name: new RegExp(code) });
  await userEvent.click(within(row).getByRole('button', { name: DICTIONARIES.en.person.moreActs }));
  await userEvent.click(within(row).getByRole('menuitem', { name: act }));
}
