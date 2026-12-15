import { DEMO_CUSTOMERS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import { useNavigate } from 'react-router';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { docIn } from '../../../tests/lists';
import { openApp } from '../../../tests/open';
import { openRecordPage } from '../../../tests/record';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

afterEach(() => {
  vi.useRealTimers();
});

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const customer = DEMO_CUSTOMERS[0];
const product = DEMO_PRODUCTS[0];

const turnTo = (width: 'wide' | 'phone') => {
  act(() => {
    atWidth(width);
  });
};
const pause = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
const box = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
/** A name box, its star (a required box's) allowed after the label. */
const nameBox = () =>
  screen.getByRole<HTMLInputElement>('textbox', {
    name: new RegExp(`^${words.lists.columns.name}`),
  });
const hasCancel = () => screen.queryByRole('button', { name: words.person.stopEdit }) !== null;

/** The customer's page at a computer's width, pressed "Sửa", a digit typed after the phone number and not saved. */
async function typedCustomer(path = `/customers/${customer.id}`, cue?: string) {
  atWidth('wide');
  const drawn = openApp(path, { language: 'vi', cue });
  await screen.findByRole('heading', { level: 2, name: customer.name });
  await user.click(screen.getByRole('button', { name: words.person.edit }));
  const was = box(words.lists.columns.phone).value;
  await user.type(box(words.lists.columns.phone), '9');
  return { drawn, was, typed: `${was}9` };
}
/** The product's page at a computer's width, pressed "Sửa", a word typed after its name and not saved. */
async function typedProduct() {
  atWidth('wide');
  const drawn = openApp(`/products/${product.id}`, { language: 'vi' });
  await screen.findByRole('heading', { level: 2, name: product.name });
  await user.click(screen.getByRole('button', { name: words.person.edit }));
  await user.type(nameBox(), ' mới');
  return { drawn, typed: `${product.name} mới` };
}

describe('what was typed on a customer’s page and not saved stays when the width changes', () => {
  it('through a turn to a phone’s width and straight back, and after a while', async () => {
    const { typed } = await typedCustomer();

    turnTo('phone');
    turnTo('wide');
    expect(box(words.lists.columns.phone).value).toBe(typed);

    turnTo('phone');
    await pause(150);
    turnTo('wide');
    expect(box(words.lists.columns.phone).value).toBe(typed);
  });

  it('at a phone’s width the form is open with its Hủy and the typed text in it', async () => {
    const { typed } = await typedCustomer();

    turnTo('phone');

    expect(hasCancel()).toBe(true);
    expect(box(words.lists.columns.phone).value).toBe(typed);
  });

  it('a newer record that the app’s own ask brings in leaves the open form and what was typed', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true });
    const { drawn, typed } = await typedCustomer();
    const { api } = drawn;
    const read = await docIn(api, 'customers', customer.id);
    await api.saveCustomer(customer.id, { version: read.v, name: 'Someone else', extra: {} });

    await act(() => vi.advanceTimersByTimeAsync(60_000));

    expect(await screen.findByRole('heading', { level: 2, name: 'Someone else' })).toBeTruthy();
    expect(box(words.lists.columns.phone).value).toBe(typed);
    expect(box(words.lists.columns.name).value).toBe(customer.name);
  });

  it('a colleague’s new code under an open form is no change of this form: no bar appears, and one change typed counts one', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'], shouldAdvanceTime: true });
    const { drawn, typed } = await typedCustomer();
    const { api } = drawn;
    const read = await docIn(api, 'customers', customer.id);
    await api.saveCustomer(customer.id, {
      version: read.v,
      code: 'KH-777',
      name: customer.name,
      extra: {},
    });

    await act(() => vi.advanceTimersByTimeAsync(60_000));

    expect(box(words.lists.columns.phone).value).toBe(typed);
    expect(await screen.findByRole('button', { name: words.settings.save })).toBeTruthy();
    expect(screen.getByText(words.settings.dirty.replace('{{count}}', '1'))).toBeTruthy();
  });

  it.each([
    ['customer', 'customers', customer, 'saveCustomer', words.lists.customers.saved],
    ['product', 'products', product, 'saveProduct', words.lists.products.saved],
  ] as const)(
    'a %s’s code saved with its answer lost keeps the bar once the saved record has reached the page, and the press again ends as saved',
    async (_kind, list, record, save, saved) => {
      vi.useFakeTimers({
        toFake: ['setInterval', 'clearInterval', 'Date'],
        shouldAdvanceTime: true,
      });
      atWidth('wide');
      const drawn = openApp(`/${list}/${record.id}`, { language: 'vi' });
      await screen.findByRole('heading', { level: 2, name: record.name });
      await user.click(screen.getByRole('button', { name: words.person.edit }));
      const code = screen.getByRole<HTMLInputElement>('textbox', {
        name: new RegExp(`^${words.lists.columns.code}( \\*)?$`),
      });
      await user.clear(code);
      await user.type(code, 'KH-888');
      const send = drawn.api[save].getMockImplementation() ?? drawn.api[save];
      (drawn.api[save] as ReturnType<typeof vi.fn>).mockImplementationOnce(
        async (...args: unknown[]) => {
          await (send as (...rest: unknown[]) => Promise<unknown>)(...args);
          throw new TypeError('the answer was lost');
        },
      );
      await user.click(screen.getByRole('button', { name: words.settings.save }));
      await screen.findByRole('alert');

      await act(() => vi.advanceTimersByTimeAsync(60_000));
      // the saved record has reached the page: its copy holds the code the save wrote
      await waitFor(async () => {
        const held = await docIn(drawn.api, list, record.id);
        expect(held.record.code).toBe('KH-888');
      });
      await act(() => vi.advanceTimersByTimeAsync(1_000));

      expect(screen.getByRole('button', { name: words.settings.save })).toBeTruthy();
      expect(screen.getByRole('alert')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: words.settings.save }));
      expect((await screen.findByRole('status')).textContent).toBe(saved);
    },
  );

  it('a phone that has nothing typed reads the customer, as before', async () => {
    atWidth('wide');
    openApp(`/customers/${customer.id}`, { language: 'vi' });
    await screen.findByRole('heading', { level: 2, name: customer.name });

    turnTo('phone');

    expect(hasCancel()).toBe(false);
    expect(screen.getByRole('button', { name: words.person.edit })).toBeTruthy();
  });

  it('a newer record under an untouched form is not typed text: a phone reads it, with no Hủy', async () => {
    atWidth('wide');
    // the record's page opens from the list; the check it makes as it opens answers, after the form is drawn, with a newer copy
    let delivered = false;
    let answer: () => void = () => undefined;
    const late = new Promise<void>((resolve) => {
      answer = resolve;
    });
    openApp('/customers', {
      language: 'vi',
      override: (spied, original) => {
        let first: Awaited<ReturnType<typeof spied.customersCopy>> | null = null;
        spied.customersCopy.mockImplementation(async (version) => {
          const read = await (original as unknown as typeof spied).customersCopy(version);
          if (first === null) {
            first = read;
            return read;
          }
          if (!first.changed) return read;
          await late;
          delivered = true;
          return {
            ...first,
            version: 'b'.repeat(64),
            data: {
              ...first.data,
              records: first.data.records.map((doc) =>
                doc.record.id === customer.id
                  ? { ...doc, record: { ...doc.record, name: 'Someone else' } }
                  : doc,
              ),
            },
          };
        });
      },
    });
    await screen.findByRole('link', { name: customer.name });
    // the list's copy is a minute old by the time its row is pressed, so the record's page checks it as it opens
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 61_000);
    await openRecordPage(customer.name, words.staff.openFull, user);
    await screen.findByRole('heading', { level: 3, name: words.lists.customers.basic });
    expect(hasCancel()).toBe(false);

    answer();
    await waitFor(() => expect(delivered).toBe(true));
    await pause(50);
    turnTo('phone');

    expect(hasCancel()).toBe(false);
    expect(await screen.findByRole('heading', { level: 2, name: 'Someone else' })).toBeTruthy();
  });

  it('a save starts fresh: nothing is held open as an edit afterwards', async () => {
    await typedCustomer();
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    expect((await screen.findByRole('status')).textContent).toBe(words.lists.customers.saved);

    turnTo('phone');

    expect(hasCancel()).toBe(false);
  });

  it('a save on a phone reads the record at once: the form is not drawn one more time', async () => {
    atWidth('phone');
    openApp(`/customers/${customer.id}`, { language: 'vi' });
    await user.click(await screen.findByRole('button', { name: words.person.edit }));
    await user.type(box(words.lists.columns.phone), '9');
    const redrawn: string[] = [];
    const watch = new MutationObserver((records) => {
      for (const added of records.flatMap((one) => [...one.addedNodes])) {
        if (added instanceof Element && added.querySelector('input, textarea') !== null) {
          redrawn.push(added.tagName);
        }
      }
    });
    watch.observe(document.body, { childList: true, subtree: true });

    await user.click(screen.getByRole('button', { name: words.settings.save }));
    expect((await screen.findByRole('status')).textContent).toBe(words.lists.customers.saved);
    await waitFor(() => expect(hasCancel()).toBe(false));
    watch.disconnect();

    expect(redrawn).toEqual([]);
  });

  it('“show theirs” after a conflict draws the saved text again and the edit stays open, on a phone too', async () => {
    const { was } = await typedCustomer(`/customers/${customer.id}`, 'saveCustomer:409');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    const notice = await screen.findByRole('alert');
    await user.click(
      within(notice).getByRole('button', { name: words.lists.customers.conflictReload }),
    );
    await screen.findByRole('heading', { level: 2, name: customer.name });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(box(words.lists.columns.phone).value).toBe(was);

    turnTo('phone');

    expect(hasCancel()).toBe(true);
  });
});

describe('what was typed on a product’s page and not saved stays when the width changes', () => {
  it('through a turn to a phone’s width and straight back, and after a while', async () => {
    const { typed } = await typedProduct();

    turnTo('phone');
    turnTo('wide');
    expect(nameBox().value).toBe(typed);

    turnTo('phone');
    await pause(150);
    turnTo('wide');
    expect(nameBox().value).toBe(typed);
  });

  it('at a phone’s width the form is open with its Hủy and the typed text in it', async () => {
    const { typed } = await typedProduct();

    turnTo('phone');

    expect(hasCancel()).toBe(true);
    expect(nameBox().value).toBe(typed);
  });

  it('a save starts fresh', async () => {
    await typedProduct();
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    expect((await screen.findByRole('status')).textContent).toBe(words.lists.products.saved);

    turnTo('phone');

    expect(hasCancel()).toBe(false);
  });
});

describe('the add windows', () => {
  it('keep what was typed through a turn (they never drew the form by width)', async () => {
    atWidth('wide');
    openApp('/products/new', { language: 'vi' });
    await user.type(
      await screen.findByRole('textbox', { name: new RegExp(`^${words.lists.columns.name}`) }),
      'Cô Ba',
    );

    turnTo('phone');
    turnTo('wide');

    expect(nameBox().value).toBe('Cô Ba');
  });
});

describe('a customer’s page starts fresh when the address goes straight to another customer', () => {
  it('shows the second customer’s own boxes, not what was typed on the first', async () => {
    const other = DEMO_CUSTOMERS[1];
    function Go() {
      const navigate = useNavigate();
      return (
        <button onClick={() => void navigate(`/customers/${other.id}`)}>go to the other</button>
      );
    }
    atWidth('wide');
    openApp(`/customers/${customer.id}`, { language: 'vi', beside: <Go /> });
    await screen.findByRole('heading', { level: 2, name: customer.name });
    await user.click(screen.getByRole('button', { name: words.person.edit }));
    const typed = `${box(words.lists.columns.phone).value}9`;
    await user.type(box(words.lists.columns.phone), '9');
    expect(box(words.lists.columns.phone).value).toBe(typed);

    await user.click(screen.getByRole('button', { name: 'go to the other' }));

    // the other customer is read first: no box, and no edit held over from the first
    await screen.findByRole('heading', { level: 2, name: other.name });
    expect(screen.queryByRole('textbox', { name: words.lists.columns.phone })).toBeNull();
    expect(hasCancel()).toBe(false);
  });
});
