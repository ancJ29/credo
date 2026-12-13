import { within } from '@testing-library/react';
/** What a drop-down's helper needs of a user: `userEvent` itself or one from `setup()`. */
type UserEvent = {
  click: (element: Element) => Promise<unknown>;
  keyboard: (keys: string) => Promise<unknown>;
};

/**
 * Picks an option of one of Mantine's drop-downs (`Select`) as a person does: presses the box, then
 * the option by its name. `field` is the box (its label's input); the list is read in the page, where
 * Mantine draws it, and shown by the same press.
 */
export async function choose(user: UserEvent, field: HTMLElement, option: string | RegExp) {
  await user.click(field);
  // The page the box is in: a drawn frame is another document.
  const list = await within(field.ownerDocument.body).findByRole('listbox');
  await user.click(await within(list).findByRole('option', { name: option }));
}

/** The names of a drop-down's options, as a person reads them: the list opened by a press and closed again. */
export async function optionsOf(user: UserEvent, field: HTMLElement) {
  await user.click(field);
  const list = await within(field.ownerDocument.body).findByRole('listbox');
  const names = within(list)
    .getAllByRole('option')
    .map((option) => option.textContent ?? '');
  await user.keyboard('{Escape}');
  return names;
}

/** An option of a record picker by its name: the option also carries a grey line under the name, so it is found by where its words start. */
export const named = (name: string) =>
  new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
