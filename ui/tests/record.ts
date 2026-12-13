import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** Opens a record's page from its list as a person does from 768: a plain press on the name opens the quick view, and its foot (`foot`, in the language the test reads) leads on to the page. `title` is the panel's own, where it is not the name (an order's number is pressed, its title "Đơn hàng DH-…"). The caller then waits for what only the page has (the quick view's title reads as the page's). */
export async function openRecordPage(
  name: string,
  foot: string,
  press: Pick<typeof userEvent, 'click'> = userEvent,
  title = name,
) {
  await press.click(await screen.findByRole('link', { name }));
  const sheet = await screen.findByRole('dialog', { name: title });
  await press.click(within(sheet).getByRole('button', { name: foot }));
}
