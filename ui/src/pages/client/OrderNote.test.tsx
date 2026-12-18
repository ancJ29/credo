import { DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const NOTE = 'Gọi trước khi giao';
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;

const noteBox = () =>
  screen.findByRole<HTMLTextAreaElement>('textbox', { name: words.orders.note });
const save = () => screen.getByRole<HTMLButtonElement>('button', { name: words.orders.saveDraft });

describe('a note for the warehouse and the driver', () => {
  it('is typed in the folded box of a new order and kept by the save', async () => {
    atWidth('wide');
    openApp('/orders/new', { as: 'EMP-0001', language: 'vi' });
    await choose(
      user,
      await screen.findByRole('combobox', { name: starting(words.orders.customer) }),
      named(DEMO_CUSTOMERS[0].name),
    );
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named(DEMO_PRODUCTS[0].name),
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText(words.orders.quantity)),
    );
    expect(
      screen.getByRole('button', { name: words.orders.note }).getAttribute('aria-expanded'),
    ).toBe('false');
    await user.click(screen.getByRole('button', { name: words.orders.note }));
    await user.type(await noteBox(), NOTE);
    await user.click(save());

    expect((await noteBox()).value).toBe(NOTE);
  });

  it('counts a change of the note alone as a change to save, keeps it after the save, and takes it off with an empty box', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, { as: 'EMP-0001', language: 'vi' });
    await user.click(await screen.findByRole('button', { name: words.orders.note }));
    const box = await noteBox();
    expect(save().disabled).toBe(true);

    await user.type(box, NOTE);
    expect(save().disabled).toBe(false);
    await user.click(save());
    await waitFor(() => expect(save().disabled).toBe(true));
    const kept = await noteBox();
    expect(kept.value).toBe(NOTE);

    await user.clear(kept);
    expect(save().disabled).toBe(false);
    await user.click(save());
    await waitFor(() => expect(save().disabled).toBe(true));
    expect(screen.queryByDisplayValue(NOTE)).toBeNull();
  });
});
