import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { createFakeApi } from '../../fake';
import { COPIES, type CopyData } from '../../copies';
import { Providers } from '../../frame/Providers';
import { DICTIONARIES } from '../../i18n';
import { makeQueryClient } from '../../queries';
import { sceneParts } from '../../scene';
import { RecordPage } from './RecordPage';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
const KINDS = [
  { kind: 'customers', one: DEMO_CUSTOMERS[0], name: DEMO_CUSTOMERS[0].name },
  { kind: 'products', one: DEMO_PRODUCTS[0], name: DEMO_PRODUCTS[0].name },
] as const;
const asked = (api: Spied, kind: 'customers' | 'products') =>
  api[kind === 'customers' ? 'customersCopy' : 'productsCopy'];

/** A record's page alone, on the fake, over a copy of its list already held that was checked 30 seconds
 * ago; `lacking` leaves the record out of that copy, as one that was added since. */
async function opened(
  kind: 'customers' | 'products',
  id: string,
  { lacking = false, seed = true, cue = undefined as string | undefined } = {},
) {
  const parts = sceneParts({ language: 'en', cue });
  const api = parts.api as unknown as Spied;
  const original = { ...parts.api };
  for (const name of Object.keys(api) as (keyof Spied)[]) vi.spyOn(api, name);
  const plain = createFakeApi({ device: parts.device, cue: null });
  const whole = await (kind === 'customers' ? plain.customersCopy('') : plain.productsCopy(''));
  if (!whole.changed) throw new Error('a first copy is whole');
  const client = makeQueryClient();
  const data = whole.data as CopyData['customers'] & CopyData['products'];
  const list = kind === 'customers' ? data.customers : data.products;
  const held = {
    // a copy with a record left out is one the server would not call unchanged
    version: lacking ? 'a'.repeat(64) : whole.version,
    [kind]: lacking
      ? list.filter((doc) => ('customer' in doc ? doc.customer.id : doc.product.id) !== id)
      : list,
  };
  if (seed) client.setQueryData(COPIES[kind].key, held, { updatedAt: Date.now() - 30_000 });
  const user = (await original.me()).user;
  render(
    <Providers colour="#2f7d6d" language="en" test>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[`/${kind}/${id}`]}>
          <Routes>
            <Route
              path={`/${kind}/:id`}
              element={
                <RecordPage
                  kind={kind}
                  api={api}
                  user={user}
                  onSignedOut={vi.fn()}
                  onForbidden={vi.fn()}
                  today={parts.today}
                  shrink={parts.shrink}
                />
              }
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </Providers>,
  );
  return { api, client };
}

describe.each(KINDS)('a $kind record’s page over its list’s copy', ({ kind, one, name }) => {
  it('Opens from the copy with no check and no read of the record', async () => {
    const { api } = await opened(kind, one.id);

    expect(await screen.findByRole('heading', { level: 2, name })).toBeTruthy();

    expect(asked(api, kind)).not.toHaveBeenCalled();
    expect(api.getCustomer).not.toHaveBeenCalled();
    expect(api.getProduct).not.toHaveBeenCalled();
  });

  it('A record the copy lacks is checked once, and shown when the check finds it', async () => {
    const { api } = await opened(kind, one.id, { lacking: true });

    expect(await screen.findByRole('heading', { level: 2, name })).toBeTruthy();

    expect(asked(api, kind)).toHaveBeenCalledOnce();
  });

  it('A record still missing after that check is not there, and asks once', async () => {
    const { api } = await opened(kind, '00000000-0000-4000-8000-0000000000ff');

    expect(await screen.findByText(words.lists[kind].notThere)).toBeTruthy();

    expect(asked(api, kind)).toHaveBeenCalledOnce();
  });

  it('Fails when the first check of a copy not held fails', async () => {
    await opened(kind, one.id, { seed: false, cue: `${kind}Copy:503` });

    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);
  });

  it('On a phone a pull from the top checks the list’s copy once, and the mark is drawn meanwhile', async () => {
    atWidth('phone');
    const { api } = await opened(kind, one.id);
    await screen.findByRole('heading', { level: 2, name });
    expect(asked(api, kind)).not.toHaveBeenCalled();

    fireEvent.touchStart(document, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(document, { touches: [{ clientY: 300 }] });
    expect(screen.getByRole('status', { name: words.common.copyRefresh })).toBeTruthy();
    fireEvent.touchEnd(document);

    await waitFor(() => expect(asked(api, kind)).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('On a phone a pull that brings a newer record draws it in the read', async () => {
    atWidth('phone');
    const { api, client } = await opened(kind, one.id);
    await screen.findByRole('heading', { level: 2, name });
    const held = client.getQueryData<CopyData['customers'] & CopyData['products']>(
      COPIES[kind].key,
    );
    const list = kind === 'customers' ? held!.customers : held!.products;
    const read = list.find(
      (doc) => ('customer' in doc ? doc.customer.id : doc.product.id) === one.id,
    )!;
    const newer = kind === 'customers' ? 'Newer street 77' : 'Newer note 77';
    if (kind === 'customers') {
      await api.saveCustomer(one.id, {
        version: read.version,
        name,
        extra: { address: newer },
      });
    } else {
      await api.saveProduct(one.id, {
        version: read.version,
        name,
        unit: 'kg',
        price: 1,
        stocked: true,
        extra: { note: newer },
      });
    }
    expect(screen.queryAllByText(newer)).toHaveLength(0);

    fireEvent.touchStart(document, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(document, { touches: [{ clientY: 300 }] });
    fireEvent.touchEnd(document);

    expect((await screen.findAllByText(newer)).length).toBeGreaterThan(0);
  });

  it('A newer record that lands under an open form meets a conflict on save, not an overwrite', async () => {
    const { api, client } = await opened(kind, one.id);
    await screen.findByRole('heading', { level: 2, name });
    const held = client.getQueryData<CopyData['customers'] & CopyData['products']>(
      COPIES[kind].key,
    );
    const list = kind === 'customers' ? held!.customers : held!.products;
    const read = list.find(
      (doc) => ('customer' in doc ? doc.customer.id : doc.product.id) === one.id,
    )!;
    // a customer is read first: the edit is opened before someone else saves, so the form is drawn from the version read
    if (kind === 'customers')
      await user.click(screen.getByRole('button', { name: words.person.edit }));
    // someone else saves it, and the check the tab's return makes brings theirs under the form
    if (kind === 'customers') {
      await api.saveCustomer(one.id, { version: read.version, name: 'Someone else', extra: {} });
    } else {
      await api.saveProduct(one.id, {
        version: read.version,
        name: 'Someone else',
        unit: 'kg',
        price: 1,
        stocked: true,
        extra: {},
      });
    }
    await client.refetchQueries({ queryKey: COPIES[kind].key });

    await user.type(screen.getAllByRole('textbox')[0], '9');
    await userEvent.click(
      screen.getByRole('button', {
        name: kind === 'customers' ? words.settings.save : words.lists[kind].save,
      }),
    );

    expect((await screen.findByRole('alert')).textContent).toContain(words.lists[kind].conflict);
  });
});
