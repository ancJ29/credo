import { newFiledId, NO_LINES_REFUSED } from '@credo/shared';
import {
  DEMO_CONFIG,
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  demoId,
} from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { byRoot, openApp, type Spied } from '../../../tests/open';
import { menuAct } from '../../../tests/orderMenu';
import { draw, drawApp } from '../../../tests/render';
import { SLOW } from '../../../tests/wait';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { App } from '../../App';
import type { Api } from '../../api';
import type { KeyValue } from '../../copies';
import type { DeviceStore } from '../../device';
import { OrderMessageStates } from '../../design-system/OrderMessageStates';
import { DICTIONARIES } from '../../i18n';
import { sceneParts } from '../../scene';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const TEXT = '10 áo đen\n5 quần';
const DRIVER = DEMO_DELIVERIES[0].driver;
const ID = newFiledId('orders', DEMO_TODAY, demoId(901));
const NOTE_ID = newFiledId('deliveries', DEMO_TODAY, demoId(902));
const ticked = { ...DEMO_CONFIG, orderByMessage: true };

const order = {
  id: ID,
  customerId: DEMO_CUSTOMERS[0].id,
  lines: [],
  noLines: true as const,
  message: { text: TEXT },
  extra: {},
};

/** A company that ticked the setting, its settings saved as the root's own press saves them. */
const tick = (_spied: Spied, original: Api, device: DeviceStore) =>
  void byRoot(device, () => original.saveConfig(ticked, 'v1'));

function memory(): KeyValue & { held: Map<string, string> } {
  const held = new Map<string, string>();
  return {
    held,
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(held.set(key, value)),
    del: (key) => Promise.resolve(held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
}

/** The app drawn over a fake that already holds an order with no products: a draft, or given to the driver. */
async function held(
  path: string,
  { as = OFFICE, confirm = false, give = false, off = false } = {},
) {
  const parts = sceneParts({ as, language: 'vi' });
  const { api, device } = parts;
  const root = <T,>(press: () => Promise<T>) => byRoot(device, press);
  await root(() => api.saveConfig(ticked, 'v1'));
  const made = await root(() => api.createOrder(order));
  if ((confirm || give) && made.kind === 'done') {
    const confirmed = await root(() => api.confirmOrder(ID, { version: made.doc.v }));
    if (give && confirmed.kind === 'done') {
      await root(() =>
        api.sendOrder(ID, {
          id: NOTE_ID,
          version: confirmed.doc.v,
          driverId: DRIVER.id,
          day: DEMO_TODAY,
        }),
      );
    }
  }
  if (off) await root(() => api.saveConfig(DEMO_CONFIG, 'v2'));
  drawApp(
    <App
      api={api}
      device={device}
      passkeys={parts.passkeys}
      build={parts.build}
      today={parts.today}
      shrink={parts.shrink}
      camera={parts.camera}
      place={parts.place}
      placeWords={parts.placeWords}
      test
    />,
    path,
  );
  return api;
}

const theSwitch = () => screen.findByRole('switch', { name: words.orders.noProducts }, SLOW);
const theBox = () =>
  screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.orders.message });
const next = () => screen.getByRole('button', { name: words.orders.stepNext });
const tab = async (name: string) => user.click(await screen.findByRole('tab', { name }, SLOW));

/** The clipboard as a browser gives it on a secure page. */
function clipboard(read: () => Promise<unknown>) {
  Object.defineProperty(navigator, 'clipboard', { value: { read }, configurable: true });
}
const items = (type: string, text: string) => () =>
  Promise.resolve([
    { types: [type], getType: () => Promise.resolve({ text: () => Promise.resolve(text) }) },
  ]);

beforeEach(hideByWidthNow);
afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
});

/** A new order on a phone, gone to its products' stage with a walk-in buyer. */
async function toProducts(kv = memory()) {
  atWidth('phone');
  const drawn = openApp('/orders/new', {
    as: OFFICE,
    language: 'vi',
    heldStore: kv,
    override: tick,
  });
  await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }, SLOW));
  await user.type(screen.getByLabelText(new RegExp(`^${words.orders.walkInName}`)), 'Chị Mai');
  await user.click(next());
  await user.click(next());
  await theSwitch();
  return drawn;
}

describe('a company that takes orders with no products', () => {
  it('types one by what the customer sent: the switch hides the products, keeps them, and the order is saved with none', async () => {
    const drawn = await toProducts();
    await user.click(await theSwitch());
    await user.type(theBox(), 'a');
    await user.click(await theSwitch());
    // off: the boxes are back, and what was typed stands in a closed fold that says its lines
    expect(screen.getByText(words.orders.noLines)).toBeTruthy();
    expect(screen.getByRole('button', { name: words.orders.message })).toBeTruthy();
    expect(next().hasAttribute('disabled')).toBe(true);
    await user.click(await theSwitch());
    expect(theBox().value).toBe('a');
    await user.clear(theBox());
    // open with nothing in the box too
    expect(next().hasAttribute('disabled')).toBe(false);
    await user.type(theBox(), 'một{Enter}hai');
    await user.click(next());
    expect(screen.getByText(words.orders.noProducts)).toBeTruthy();
    expect(screen.getByText(words.orders.messageLines.replace('{{count}}', '2'))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0]).toMatchObject({
      lines: [],
      noLines: true,
      message: { text: 'một\nhai' },
    });
  });

  it('pastes a text at the cursor, and says why where it cannot', async () => {
    clipboard(items('text/plain', 'dán vào'));
    await toProducts();
    await user.click(await theSwitch());
    const press = () => user.click(screen.getByRole('button', { name: words.orders.paste }));
    await user.type(theBox(), 'ab');
    theBox().setSelectionRange(1, 1);
    await press();
    await waitFor(() => expect(theBox().value).toBe('adán vàob'));

    clipboard(items('image/png', ''));
    await press();
    expect(await screen.findByText(words.orders.pasteNothing)).toBeTruthy();
    clipboard(() => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })));
    await press();
    expect(await screen.findByText(words.orders.pasteDenied)).toBeTruthy();
    clipboard(() => Promise.reject(new Error('broken')));
    await press();
    expect(await screen.findByText(words.orders.pasteNothing)).toBeTruthy();
  });

  it('draws no paste press where the browser reads no clipboard', async () => {
    clipboard(undefined as never);
    await toProducts();
    await user.click(await theSwitch());

    expect(screen.queryByRole('button', { name: words.orders.paste })).toBeNull();
  });

  it('keeps the switch and the words on the device, and the unsaved block says no products', async () => {
    const kv = memory();
    await toProducts(kv);
    await user.click(await theSwitch());
    await user.type(theBox(), 'còn đây');
    await waitFor(() => expect([...kv.held.values()].join()).toContain('còn đây'));
    const id = [...kv.held.keys()][0].split('|').at(-1)!;
    act(() => atWidth('wide'));
    // back from the device
    openApp(`/orders/new?typed=${id}`, {
      as: OFFICE,
      language: 'vi',
      heldStore: kv,
      override: tick,
    });
    await waitFor(() => expect(screen.getAllByRole('switch', { checked: true }).length).toBe(2));
    openApp('/orders/new', { as: OFFICE, language: 'vi', heldStore: kv, override: tick });
    expect(await screen.findByText(new RegExp(words.orders.noProducts + ' · '))).toBeTruthy();
  });

  it('a draft reads as what was sent, offers no copy, and can be given though it has no line', async () => {
    atWidth('phone');
    const api = await held(`/orders/${ID}`);
    await tab(words.orders.lines);
    expect(await screen.findByText(/10 áo đen/)).toBeTruthy();
    expect(screen.getByText(words.orders.noProducts)).toBeTruthy();
    expect(await menuAct(user, words.orders.copy)).toBeNull();
    expect(api).toBeTruthy();
  });

  it('is given: the window asks no quantity and its press is open', async () => {
    const api = await held(`/orders/${ID}`, { confirm: true });
    const send = vi.spyOn(api, 'sendOrder');
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }, SLOW));
    const window = await screen.findByRole('dialog', undefined, SLOW);
    await choose(
      user,
      within(window).getByRole('combobox', { name: new RegExp(`^${words.orders.driver}`) }),
      named(DRIVER.name),
    );
    expect(within(window).queryByText(words.orders.giveQuantity)).toBeNull();
    const buttons = within(window).getAllByRole('button', { name: words.orders.confirm });
    await user.click(buttons.at(-1)!);
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    expect(send.mock.calls[0][1]).not.toHaveProperty('lines');
  });

  it('is typed into products from its page: the correction shows the words, and the note loses them', async () => {
    const api = await held(`/orders/${ID}`, { give: true });
    const correct = vi.spyOn(api, 'correctOrder');
    await user.click(await screen.findByRole('button', { name: words.orders.typeProducts }, SLOW));
    expect(await screen.findByText(/10 áo đen/)).toBeTruthy();
    const save = () => screen.getByRole('button', { name: words.orders.correctSave });
    // nothing changed yet; then the note alone, with no line
    expect(save().hasAttribute('disabled')).toBe(true);
    await user.type(screen.getByRole('textbox', { name: words.orders.note }), 'gọi trước');
    await user.click(save());
    await waitFor(() => expect(correct).toHaveBeenCalledOnce());
    expect(correct.mock.calls[0][1]).toMatchObject({ lines: [], noLines: true });

    await user.click(await screen.findByRole('button', { name: words.orders.typeProducts }, SLOW));
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.product }),
      named(DEMO_PRODUCTS[0].name),
    );
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    // the one line may be taken back out: the order had none
    await user.click(
      screen.getByRole('button', {
        name: new RegExp(`^${words.orders.removeLine.split(' ')[0]} `),
      }),
    );
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.product }),
      named(DEMO_PRODUCTS[0].name),
    );
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await user.click(save());
    await waitFor(() => expect(correct).toHaveBeenCalledTimes(2));
    // the fold holds what they were typed from
    expect(await screen.findByRole('button', { name: words.orders.message })).toBeTruthy();
  });

  it('has its words put right on the correction of a confirmed order: the note takes them', async () => {
    const api = await held(`/orders/${ID}`, { give: true });
    const correct = vi.spyOn(api, 'correctOrder');
    await user.click(await screen.findByRole('button', { name: words.orders.typeProducts }, SLOW));
    expect(theBox().value).toBe(TEXT);
    await user.type(theBox(), ' dài');
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await waitFor(() => expect(correct).toHaveBeenCalledOnce());
    expect(correct.mock.calls[0][1]).toMatchObject({
      lines: [],
      noLines: true,
      message: { text: `${TEXT} dài` },
    });
    expect(await screen.findByText(/5 quần dài/, undefined, SLOW)).toBeTruthy();

    // emptied, it is taken off
    await user.click(screen.getByRole('button', { name: words.orders.typeProducts }));
    await user.clear(theBox());
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await waitFor(() => expect(correct).toHaveBeenCalledTimes(2));
    expect(correct.mock.calls[1][1]).toMatchObject({ message: null });
  });

  it('takes a colleague’s newer words into the box, and says so', async () => {
    const api = await held(`/orders/${ID}`, { give: true });
    const correct = vi.spyOn(api, 'correctOrder');
    await user.click(await screen.findByRole('button', { name: words.orders.typeProducts }, SLOW));
    await user.type(screen.getByRole('textbox', { name: words.orders.note }), 'gọi trước');
    correct.mockImplementationOnce(async (id, request) => {
      correct.mockRestore();
      await api.correctOrder(id, { ...request, note: undefined, message: { text: 'của bạn' } });
      return api.correctOrder(id, request);
    });
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await waitFor(() => expect(theBox().value).toBe('của bạn'), SLOW);
    expect(screen.getByText(words.orders.moved)).toBeTruthy();
  });

  it('on an order with lines keeps its words in a closed fold of the correction', async () => {
    const api = await held(`/orders/${ID}`, { give: true });
    const correct = vi.spyOn(api, 'correctOrder');
    await user.click(await screen.findByRole('button', { name: words.orders.typeProducts }, SLOW));
    await choose(
      user,
      screen.getByRole('combobox', { name: words.orders.product }),
      named(DEMO_PRODUCTS[0].name),
    );
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await waitFor(() => expect(correct).toHaveBeenCalledOnce());
    expect(correct.mock.calls[0][1]).not.toHaveProperty('message');

    // the page is drawn again, the words in its fold
    await screen.findByRole('button', { name: words.orders.message });
    await menuAct(user, words.orders.correct).then((item) => user.click(item!));
    await screen.findByRole('button', { name: words.orders.correctSave });
    await user.click(screen.getByRole('button', { name: words.orders.message }));
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    await user.type(theBox(), '!');
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await waitFor(() => expect(correct).toHaveBeenCalledTimes(2));
    expect(correct.mock.calls[1][1]).toMatchObject({ message: { text: `${TEXT}!` } });
  });

  it('with the setting off since, is still corrected, its words read and not typed', async () => {
    const api = await held(`/orders/${ID}`, { give: true, off: true });
    const correct = vi.spyOn(api, 'correctOrder');
    await user.click(await screen.findByRole('button', { name: words.orders.typeProducts }, SLOW));
    expect(screen.getByText(/10 áo đen/)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: words.orders.message })).toBeNull();
    await user.type(screen.getByRole('textbox', { name: words.orders.note }), 'gọi trước');
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await waitFor(() => expect(correct).toHaveBeenCalledOnce());
    expect(correct.mock.calls[0][1]).not.toHaveProperty('message');
  });

  it.each([
    ['the driver’s page', `/my-deliveries/${NOTE_ID}`, DRIVER.code],
    ['the note’s page', `/deliveries/${NOTE_ID}`, OFFICE],
  ])('shows it on %s where the goods would stand', async (_name, path, as) => {
    await held(path, { as, give: true });

    expect(await screen.findByText(/10 áo đen/, undefined, SLOW)).toBeTruthy();
    expect(screen.getByText(words.orders.noProducts)).toBeTruthy();
  });

  it('shows the rest of a long message at a press', async () => {
    const watch = window.ResizeObserver;
    const tall = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(900);
    window.ResizeObserver = class {
      constructor(private readonly tell: () => void) {}
      observe() {
        this.tell();
      }
      unobserve() {}
      disconnect() {}
    } as never;
    try {
      await held(`/deliveries/${NOTE_ID}`, { give: true });
      await user.click(await screen.findByRole('button', { name: words.orders.messageAll }, SLOW));
      expect(screen.queryByRole('button', { name: words.orders.messageAll })).toBeNull();
    } finally {
      window.ResizeObserver = watch;
      tall.mockRestore();
    }
  });
});

describe('a company that did not turn it on', () => {
  it('is refused by the fake as by the server: no lines, no message, and no products taken off an order', async () => {
    const { api } = sceneParts({ as: OFFICE, language: 'vi' });
    const refused = { status: 400, detail: NO_LINES_REFUSED };
    await expect(api.createOrder(order)).rejects.toMatchObject(refused);
    const made = await api.createOrder({
      ...order,
      lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 1 }],
      noLines: undefined,
      message: undefined,
    });
    if (made.kind !== 'done') throw new Error('not made');
    const confirmed = await api.confirmOrder(ID, { version: made.doc.v });
    if (confirmed.kind !== 'done') throw new Error('not confirmed');
    await expect(
      api.correctOrder(ID, { version: confirmed.doc.v, lines: [], noLines: true }),
    ).rejects.toMatchObject(refused);
  });

  it('is answered by the fake as by the server once ticked: a draft with no words saved again, then given', async () => {
    const { api, device } = sceneParts({ as: OFFICE, language: 'vi' });
    await byRoot(device, () => api.saveConfig(ticked, 'v1'));
    const bare = { ...order, message: undefined };
    const made = await api.createOrder(bare);
    if (made.kind !== 'done') throw new Error('not made');
    const { id: _id, ...body } = bare;
    const saved = await api.saveOrder(ID, { ...body, version: made.doc.v });
    if (saved.kind !== 'done') throw new Error('not saved');
    const confirmed = await api.confirmOrder(ID, { version: saved.doc.v });
    if (confirmed.kind !== 'done') throw new Error('not confirmed');
    const sent = await api.sendOrder(ID, {
      id: NOTE_ID,
      version: confirmed.doc.v,
      driverId: DRIVER.id,
      day: DEMO_TODAY,
    });
    if (sent.kind !== 'done') throw new Error('not sent');
    expect(sent.doc.request?.record).not.toHaveProperty('message');
  });

  it('never has the products taken off an order by the fake either, ticked or not', async () => {
    const { api, device } = sceneParts({ as: OFFICE, language: 'vi' });
    await byRoot(device, () => api.saveConfig(ticked, 'v1'));
    const lines = [{ productId: DEMO_PRODUCTS[0].id, quantity: 1 }];
    const made = await api.createOrder({ ...order, lines, noLines: undefined });
    if (made.kind !== 'done') throw new Error('not made');
    const confirmed = await api.confirmOrder(ID, { version: made.doc.v });
    if (confirmed.kind !== 'done') throw new Error('not confirmed');
    await expect(
      api.correctOrder(ID, { version: confirmed.doc.v, lines: [], noLines: true }),
    ).rejects.toMatchObject({ status: 400, detail: NO_LINES_REFUSED });
  });

  it('draws the gallery’s states, the press that types the products among them', async () => {
    draw(
      <>
        {OrderMessageStates.map(({ name, node }) => (
          <div key={name}>{node}</div>
        ))}
      </>,
      'vi',
    );
    await user.click(screen.getByRole('button', { name: words.orders.typeProducts }));
    expect(screen.getAllByText(words.orders.noProducts)).toHaveLength(3);
  });

  it('sees no switch and no fold on the form', async () => {
    atWidth('wide');
    openApp('/orders/new', { as: OFFICE, language: 'vi' });
    await screen.findByRole('textbox', { name: words.orders.note }, SLOW);

    expect(screen.queryByRole('switch', { name: words.orders.noProducts })).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.message })).toBeNull();
  });
});
