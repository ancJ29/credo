import { screen, within } from '@testing-library/react';
import { type UserEvent } from '@testing-library/user-event';
import { DICTIONARIES } from '../src/i18n';

const more = DICTIONARIES.vi.person.moreActs;

/** The act of the order page's "⋯" menu with these words, the menu opened first: a menu item at a PC, a button of the bottom sheet on a phone. Null where the page has no menu or the menu has no such act. */
export async function menuAct(user: UserEvent, name: string): Promise<HTMLElement | null> {
  const button = await screen.findByRole('button', { name: more });
  await user.click(button);
  const sheet = screen.queryByRole('dialog', { name: more });
  const found = sheet
    ? within(sheet).queryByRole('button', { name })
    : await screen
        .findByRole('menu')
        .then((menu) => within(menu).queryByRole('menuitem', { name }));
  return found;
}

/** Presses the act of the "⋯" menu with these words; fails where it is not there. */
export async function pressMenuAct(user: UserEvent, name: string) {
  const act = await menuAct(user, name);
  if (!act) throw new Error(`no "${name}" in the menu`);
  await user.click(act);
}
