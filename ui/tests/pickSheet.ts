// A phone's pick box is pressed, not typed: the box is a button named by its label and then what it holds, and
// its list is a sheet of rows under the same label. The orders' tests reach both this way.
import { screen, within } from '@testing-library/react';
import { named } from './choose';

type UserEvent = { click: (element: Element) => Promise<unknown> };

/** The box with this label. */
export const pressBox = (label: string) =>
  screen.findByRole<HTMLButtonElement>('button', { name: named(label) });

/** The sheet the box of this label opened. */
export const sheetOf = async (label: string) =>
  within(await screen.findByRole('dialog', { name: label }));

/** Presses the box and then one row of its sheet. */
export async function pickRow(user: UserEvent, label: string, row: string | RegExp) {
  await user.click(await pressBox(label));
  await user.click(await (await sheetOf(label)).findByRole('radio', { name: row }));
}

/** Presses the box and then the row at its sheet's foot that adds, with nothing typed. */
export async function addRow(user: UserEvent, label: string, words: string) {
  await user.click(await pressBox(label));
  await user.click((await sheetOf(label)).getByRole('button', { name: words }));
}

/** A phone's day box: the group of pills the box's label names. */
export const dayPills = async (label: string) => {
  const group = await screen.findByRole('group', { name: label });
  return {
    ...within(group),
    group,
    /** The filled pill's words; null while no day is chosen. */
    filled: () => within(group).queryByRole('button', { pressed: true })?.textContent ?? null,
    /** The whole box: its label, the chosen day in words and the pills. */
    says: () => group.parentElement!.parentElement!.textContent,
  };
};
