import { customerIdOf, isWalkIn } from '@credo/shared';
import { DEMO_CONFIG, DEMO_CUSTOMERS, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { unhurried } from '../../../tests/taps';
import { byRoot, editing, openApp, type Spied } from '../../../tests/open';
import { SLOW } from '../../../tests/wait';
import { atWidth, hideByWidthNow, type Width } from '../../../tests/width';
import type { Api } from '../../api';
import type { KeyValue } from '../../copies';
import type { DeviceStore } from '../../device';
import { DICTIONARIES } from '../../i18n';

/** A new order once it is saved, gone back to; and a form kept through a turn of the phone and a reload. */

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const source = DEMO_ORDERS.find(
  (one) => one.day === DEMO_TODAY && !isWalkIn(one.customer) && one.lines.length > 1,
)!;
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const first = DEMO_CUSTOMERS.find((one) => one.id === customerIdOf(source.customer))!;

function memory(): KeyValue {
  const held = new Map<string, string>();
  return {
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(held.set(key, value)),
    del: (key) => Promise.resolve(held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
}

const ticked = (_spied: Spied, original: Api, device: DeviceStore) =>
  void byRoot(device, () =>
    original.saveConfig({ ...DEMO_CONFIG, orderByMessage: true, speakMessage: true }, 'v1'),
  );

/** A press that goes to `path` as an act of a page does. */
function Go({ path }: { path: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => void navigate(path)}>
      go
    </button>
  );
}

const open = (
  path: string | { pathname: string; state: unknown },
  {
    width = 'phone',
    kv = memory(),
    history,
    to,
  }: { width?: Width; kv?: KeyValue; history?: 'new' | 'reload'; to?: string } = {},
) => {
  atWidth(width);
  return openApp(path, {
    as: OFFICE,
    language: 'vi',
    heldStore: kv,
    override: ticked,
    ...(history ? { history } : {}),
    ...(to ? { beside: <Go path={to} /> } : {}),
  });
};

const press = async (name: string | RegExp) => {
  const button = await screen.findByRole<HTMLButtonElement>('button', { name }, SLOW);
  await waitFor(() => expect(button.disabled).toBe(false), SLOW);
  await user.click(button);
};
const pickCustomer = async (width: Width = 'phone') => {
  if (width !== 'phone') {
    const field = await screen.findByRole(
      'combobox',
      { name: new RegExp(`^${words.orders.customer}`) },
      SLOW,
    );
    return choose(user, field, named(first.name));
  }
  await user.click(
    await screen.findByRole('button', { name: new RegExp(`^${words.orders.customer}`) }, SLOW),
  );
  const sheet = within(await screen.findByRole('dialog', {}, SLOW));
  await user.click(await sheet.findByRole('radio', { name: named(first.name) }, SLOW));
};
const message = () =>
  screen.findByRole<HTMLTextAreaElement>('textbox', { name: words.orders.message }, SLOW);
const titled = (number: string) =>
  screen.findByRole(
    'heading',
    { name: new RegExp(words.orders.orderTitle.replace('{{number}}', number)) },
    SLOW,
  );
const list = () => screen.findAllByRole('heading', { name: words.nav.orders }, SLOW);
/** The browser's own press, waited for until `arrivals` entries have been reached: a saved form's are each walked past,
 * one arrival each, and none is left on its way to the next test. */
const travel = async (how: 'back' | 'forward', arrivals: number) => {
  let seen = 0;
  const arrived = () => void (seen += 1);
  window.addEventListener('popstate', arrived);
  act(() => window.history[how]());
  await waitFor(() => expect(seen).toBe(arrivals), SLOW);
  window.removeEventListener('popstate', arrived);
};
// "Lưu" goes on to say what the order holds
const saveOrder = new RegExp(`^${words.orders.saveOrder}( · |$)`);
const saves = () =>
  [saveOrder, words.orders.saveDraft].flatMap((name) => screen.queryAllByRole('button', { name }));

beforeEach(unhurried);
beforeEach(hideByWidthNow);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('“‹” at the first step after a reload', () => {
  it('leads to the list where the form is the first page of the tab', async () => {
    const kv = memory();
    open('/orders/new', { kv, history: 'new' });
    // the history as a tab opened on the form holds it: this entry is its first
    window.history.replaceState({ ...window.history.state, idx: 0 }, '');
    await pickCustomer();
    await waitFor(() => expect(window.location.search).toContain('typed='));
    cleanup();

    open('/orders/new', { kv, history: 'reload' });
    await press(words.dock.back);

    await list();
    expect(window.location.pathname).toBe('/orders');
  });
});

describe('an order saved, then gone back from', () => {
  /** The form filled to its save: a copy of `source`, or a customer and words typed from empty. */
  async function filled(copy: boolean, width: Width) {
    if (copy) {
      await press('go');
      if (width !== 'phone') return;
      await press(words.orders.stepNext);
    } else {
      await press('go');
      await pickCustomer(width);
      if (width === 'phone') await press(words.orders.stepNext);
      await user.type(await message(), '10 bao');
    }
  }

  it.each([
    ['phone', 'a copy', 'saveOrder'],
    ['phone', 'a copy', 'saveDraft'],
    ['phone', 'typed from empty', 'saveOrder'],
    ['phone', 'typed from empty', 'saveDraft'],
    ['rows', 'a copy', 'saveDraft'],
    ['rows', 'typed from empty', 'saveOrder'],
  ] as const)('leads where the person came from, %s, %s, %s', async (width, how, button) => {
    const copy = how === 'a copy';
    const { api } = open(copy ? `/orders/${source.id}` : '/orders', {
      width,
      history: 'new',
      to: copy ? `/orders/new?copy=${source.id}` : '/orders/new',
    });
    await (copy ? titled(source.number) : list());
    await filled(copy, width);
    await press(button === 'saveOrder' ? saveOrder : words.orders[button]);
    await waitFor(() => expect(api.createOrder).toHaveBeenCalledOnce(), SLOW);
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/orders\/O/), SLOW);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), SLOW);

    // on a phone the step left of the form is walked past; from 768 the order stands in its one entry
    await travel('back', width === 'phone' ? 2 : 1);

    await waitFor(
      () => expect(window.location.pathname).toBe(copy ? `/orders/${source.id}` : '/orders'),
      SLOW,
    );
    await (copy ? titled(source.number) : list());
    if (width === 'phone') {
      // and on again: walked into a step of the saved form, the history turns back
      await travel('forward', 2);
      await (copy ? titled(source.number) : list());
    }
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.stepNext })).toBeNull();
    expect(saves()).toEqual([]);
    expect(api.createOrder).toHaveBeenCalledOnce();
  });

  it('leads to the list where back is pressed before the order is drawn', async () => {
    const { api } = open('/orders', { history: 'new', to: '/orders/new' });
    await list();
    await filled(false, 'phone');
    const replace = window.history.replaceState.bind(window.history);
    let clock = 0;
    vi.spyOn(window.history, 'replaceState').mockImplementation((...entry) => {
      replace(...entry);
      if (clock > 0 || !String(entry[2]).startsWith('/orders/O')) return;
      // a slow phone: React gives way at every step of its drawing, and the way back is heard first
      vi.spyOn(performance, 'now').mockImplementation(() => (clock += 10));
      clock = 10;
      window.history.back();
    });

    await press(words.orders.saveDraft);

    await waitFor(() => expect(window.location.pathname).toBe('/orders'), SLOW);
    await list();
    expect(screen.queryByRole('button', { name: words.orders.stepNext })).toBeNull();
    expect(saves()).toEqual([]);
    expect(api.createOrder).toHaveBeenCalledOnce();
  });

  it('leads to the list where its address is named again', async () => {
    const kv = memory();
    const { api } = open('/orders/new', { kv, history: 'new' });
    await pickCustomer();
    await press(words.orders.stepNext);
    await user.type(await message(), '10 bao');
    const address = window.location.search;
    await press(words.orders.saveDraft);
    await waitFor(() => expect(window.location.pathname).toMatch(/^\/orders\/O/), SLOW);
    cleanup();

    atWidth('phone');
    window.history.pushState(null, '', '/orders');
    const again = open('/orders', { kv, history: 'reload', to: `/orders/new${address}` });
    await list();
    await press('go');

    await waitFor(() => expect(window.location.pathname).toBe('/orders'), SLOW);
    await list();
    expect(saves()).toEqual([]);
    expect(api.createOrder).toHaveBeenCalledOnce();
    expect(again.api.createOrder).not.toHaveBeenCalled();
  });
});

describe('a turn of the phone while the order is typed', () => {
  /** The microphone pressed and words typed into its window, not yet confirmed. */
  async function saying() {
    vi.stubGlobal('isSecureContext', true);
    await user.click(await screen.findByRole('button', { name: words.speak.mic }, SLOW));
    const window = within(screen.getByRole('dialog', { name: words.orders.message }));
    await user.type(window.getByRole('textbox'), 'ba bao');
  }
  const turned = () => {
    act(() => atWidth('sideways'));
    act(() => atWidth('phone'));
  };
  const said = async () => {
    const window = within(screen.getByRole('dialog', { name: words.orders.message }));
    expect(window.getByRole<HTMLTextAreaElement>('textbox').value).toBe('ba bao');
    await user.click(window.getByRole('button', { name: words.speak.use }));
    expect((await message()).value).toBe('ba bao');
  };

  it('keeps the microphone’s window and its words, a new order', async () => {
    open('/orders/new');
    await pickCustomer();
    await press(words.orders.stepNext);
    await saying();
    turned();
    await said();
  });

  it('keeps the microphone’s window and its words, a saved draft', async () => {
    open(editing(`/orders/${draft.id}`));
    // the products' fold holds the box of the message
    await user.click(
      await screen.findByRole('button', { name: new RegExp(`^${words.orders.lines}`) }, SLOW),
    );
    await saying();
    turned();
    await said();
  });
});
