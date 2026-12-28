import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { docIn, docsIn } from '../../../tests/lists';
import { openApp, person, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const customer = DEMO_CUSTOMERS[0];
const product = DEMO_PRODUCTS[0];

const KINDS = [
  { kind: 'customers', record: customer, call: 'deleteCustomer' },
  { kind: 'products', record: product, call: 'deleteProduct' },
] as const;

/** The person holds the delete right as far as the page can read it, whatever the fake's server says. */
const holding =
  (right: 'customers.canDelete' | 'products.canDelete') => (api: Spied, original: Api) =>
    api.me.mockImplementation(async () => {
      const read = await original.me();
      return { user: { ...read.user, permissions: { ...read.user.permissions, [right]: true } } };
    });

const noZone = () => screen.queryByText(words.parts.dangerZone);

describe.each(KINDS)('the $kind page’s delete', ({ kind, record, call }) => {
  const act = words.lists[kind].delete;
  const press = () => screen.findByRole('button', { name: act });

  it('for the root: the one act at the end of the head’s row, with no zone, which asks once, names the record and says what stays', async () => {
    atWidth('wide');
    const { api } = openApp(`/${kind}/${record.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: record.name });

    expect((await press()).closest('[data-act="take"]')).toBeTruthy();
    expect(noZone()).toBeNull();
    await user.click(await press());

    const dialog = await screen.findByRole('dialog', {
      name: new RegExp(
        words.lists.deleteTitle.replace('{{name}}', record.name).replace('?', '\\?'),
      ),
    });
    expect(within(dialog).getByText(words.lists.deleteText)).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: act })).toBeTruthy();
    expect(api[call]).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: words.parts.cancel }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api[call]).not.toHaveBeenCalled();
  });

  it('deletes over the version read, goes back to the list that no longer holds the record and says who was deleted', async () => {
    atWidth('wide');
    const { api } = openApp(`/${kind}/${record.id}`, { language: 'vi' });
    const { v } = await docIn(api, kind, record.id);
    await screen.findByRole('heading', { level: 2, name: record.name });

    await user.click(await press());
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: act }));

    await waitFor(() => expect(api[call]).toHaveBeenCalledExactlyOnceWith(record.id, v));
    expect(
      await screen.findByText(words.lists.deleted.replace('{{name}}', record.name)),
    ).toBeTruthy();
    expect(screen.queryByRole('link', { name: record.name })).toBeNull();
    expect((await docsIn(api, kind)).map((one) => one.record.id)).not.toContain(record.id);
  });

  it('on a phone the zone is a folded row in red words, and the press asks in a sheet', async () => {
    atWidth('phone');
    const { api } = openApp(`/${kind}/${record.id}`, { language: 'vi' });
    const { v } = await docIn(api, kind, record.id);
    await screen.findByText(record.name);

    await user.click(await screen.findByRole('button', { name: words.parts.dangerZone }));
    await user.click(await screen.findByRole('button', { name: act }));
    const sheet = await screen.findByRole('dialog');
    await user.click(within(sheet).getByRole('button', { name: act }));

    await waitFor(() => expect(api[call]).toHaveBeenCalledExactlyOnceWith(record.id, v));
  });

  it('for a person without the right: no danger zone and no act, from 768 and on a phone', async () => {
    atWidth('wide');
    const drawn = openApp(`/${kind}/${record.id}`, { language: 'vi', as: 'EMP-0001' });
    await screen.findByRole('heading', { level: 2, name: record.name });
    // the page is read: its card is drawn once it is whole
    await waitFor(() => expect(document.querySelector('[data-part="record-facts"]')).toBeTruthy());

    expect(noZone()).toBeNull();
    expect(screen.queryByRole('button', { name: act })).toBeNull();
    drawn.unmount();

    atWidth('phone');
    openApp(`/${kind}/${record.id}`, { language: 'vi', as: 'EMP-0001' });
    // a phone's page is read once its sections are drawn
    await screen.findAllByRole('heading', { level: 3 });

    expect(noZone()).toBeNull();
    expect(screen.queryByRole('button', { name: act })).toBeNull();
  });

  it('for a person who holds the right: the act is drawn', async () => {
    atWidth('wide');
    openApp(`/${kind}/${record.id}`, {
      language: 'vi',
      as: person('EMP-0001').code,
      override: holding(`${kind}.canDelete`),
    });
    await screen.findByRole('heading', { level: 2, name: record.name });

    expect(await press()).toBeTruthy();
  });

  it.each([
    ['409', words.lists.deleteConflict],
    ['403', words.lists[kind].deleteForbidden],
    ['503', words.lists[kind].deleteFailed],
  ] as const)(
    'a delete answered %s says so in the dialog, which stays open, and the record is kept',
    async (status, said) => {
      atWidth('wide');
      const { api } = openApp(`/${kind}/${record.id}`, {
        language: 'vi',
        cue: `${call}:${status}`,
      });
      await screen.findByRole('heading', { level: 2, name: record.name });

      await user.click(await press());
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: act }));

      expect(await within(dialog).findByText(said)).toBeTruthy();
      expect(api[call]).toHaveBeenCalledOnce();
      expect(screen.getByRole('heading', { level: 2, name: record.name })).toBeTruthy();
      expect((await docIn(api, kind, record.id)).record).toEqual(record);
    },
  );

  it('a delete that meets a newer record takes it as the refusal carried it, and the next press goes over it', async () => {
    atWidth('wide');
    const { api } = openApp(`/${kind}/${record.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: record.name });
    const { v } = await docIn(api, kind, record.id);
    const values = { version: v, name: 'Người khác sửa', extra: {} };
    if (kind === 'customers') await api.saveCustomer(record.id, values);
    else {
      await api.saveProduct(record.id, { ...values, unit: 'bao', price: 1, stocked: true });
    }
    const asked = api[`${kind}Copy`].mock.calls.length;

    await user.click(await press());
    const confirm = within(await screen.findByRole('dialog')).getByRole('button', {
      name: act,
    });
    await user.click(confirm);

    expect(await screen.findByText(words.lists.deleteConflict)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Người khác sửa' })).toBeTruthy();
    expect(api[`${kind}Copy`].mock.calls).toHaveLength(asked);
    await user.click(confirm);
    expect(
      await screen.findByText(words.lists.deleted.replace('{{name}}', 'Người khác sửa')),
    ).toBeTruthy();
  });
});

describe('the products page’s delete with changes typed', () => {
  it('is not drawn while the boxes are open with changes typed, and is asked, with the record kept, once they are put back', async () => {
    atWidth('wide');
    const { api } = openApp(`/products/${product.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: product.name });
    await user.click(await screen.findByRole('button', { name: words.person.edit }));
    await user.type(
      await screen.findByRole('textbox', { name: new RegExp(`^${words.lists.columns.name}`) }),
      ' mới',
    );
    // the delete is one “Hoàn tác” away: it is not drawn while a box is open
    expect(noZone()).toBeNull();
    expect(screen.queryByRole('button', { name: words.lists.products.delete })).toBeNull();
    await user.click(screen.getByRole('button', { name: words.settings.undo }));

    await user.click(await screen.findByRole('button', { name: words.lists.products.delete }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: words.lists.products.delete,
      }),
    );

    await waitFor(() => expect(api.deleteProduct).toHaveBeenCalledOnce());
  });
});
