import { newFiledId, NO_LINES_REFUSED, PHOTOS_UNSENT } from '@credo/shared';
import {
  DEMO_CONFIG,
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  demoId,
} from '@credo/shared/demo';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BROWSER, browserOf } from '../../browser';
import { choose, named } from '../../../tests/choose';
import { unhurried } from '../../../tests/taps';
import { byRoot, openApp, type Spied } from '../../../tests/open';
import { menuAct, pressMenuAct } from '../../../tests/orderMenu';
import { draw, drawApp } from '../../../tests/render';
import { SLOW } from '../../../tests/wait';
import { personOf } from '../../../tests/staff';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { App } from '../../App';
import { type Api, ApiError } from '../../api';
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

/** The numbers of the order and of the note the last `held` made. */
const numbers = { order: '', note: '' };

/** The app drawn over a fake that already holds an order with no products: a draft, or given to the driver. */
async function held(
  path: string,
  {
    as = OFFICE,
    confirm = false,
    give = false,
    pictured = false,
    off = false,
    lined = false,
    kv,
    shrink,
  }: {
    as?: string;
    confirm?: boolean;
    give?: boolean;
    pictured?: boolean;
    off?: boolean;
    lined?: boolean;
    kv?: KeyValue;
    shrink?: (file: File) => Promise<string>;
  } = {},
) {
  const parts = sceneParts({ as, language: 'vi' });
  const { api, device } = parts;
  const root = <T,>(press: () => Promise<T>) => byRoot(device, press);
  await root(() => api.saveConfig(ticked, 'v1'));
  const PHOTO = demoId(903);
  const sentOrder = pictured ? { ...order, message: { photos: [PHOTO] } } : order;
  const made = await root(() =>
    api.createOrder(
      lined
        ? {
            ...sentOrder,
            noLines: undefined,
            lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 1 }],
          }
        : sentOrder,
    ),
  );
  if (pictured) {
    const picture = 'data:image/jpeg;base64,AAAA';
    const asked = await root(() =>
      api.askOrderPhotoAddress(ID, { id: PHOTO, type: 'image/jpeg', bytes: 3 }),
    );
    if (asked.kind !== 'address') throw new Error('not asked');
    await api.putPhoto(asked.url, picture);
    await root(() => api.orderPhotoSent(ID, { id: PHOTO }));
  }
  if (made.kind === 'done') numbers.order = made.doc.record.number;
  if ((confirm || give) && made.kind === 'done') {
    const confirmed = await root(() => api.confirmOrder(ID, { version: made.doc.v }));
    if (give && confirmed.kind === 'done') {
      const sent = await root(() =>
        api.sendOrder(ID, {
          id: NOTE_ID,
          version: confirmed.doc.v,
          driverId: DRIVER.id,
          day: DEMO_TODAY,
        }),
      );
      if (sent.kind === 'done') numbers.note = sent.doc.request!.record.number;
    }
  }
  if (off) await root(() => api.saveConfig(DEMO_CONFIG, 'v2'));
  const app = (
    <App
      {...(kv ? { heldStore: kv } : {})}
      api={api}
      device={device}
      passkeys={parts.passkeys}
      build={parts.build}
      today={parts.today}
      shrink={parts.shrink}
      shrinkOrderPhoto={shrink ?? parts.shrinkOrderPhoto}
      camera={parts.camera}
      place={parts.place}
      placeWords={parts.placeWords}
      test
    />
  );
  const drawn = drawApp(app, path);
  /** The page left and loaded again, over the same server and device. */
  const again = () => {
    drawn.unmount();
    drawApp(app, path);
  };
  return Object.assign(api, { again });
}

const theBox = () =>
  screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.orders.message });
/** The foot's press: step 1's way on, and at step 2 "Lưu nháp". */
const next = () =>
  screen.getByRole('button', {
    name: new RegExp(`^(${words.orders.stepNext}|${words.orders.saveDraft})$`),
  });
/** The goods of a phone's one page, waited for by their title. */
const tab = async (name: string) => user.click(await screen.findByRole('tab', { name }, SLOW));
const goodsRead = () => screen.findByRole('heading', { level: 3, name: words.orders.lines }, SLOW);

/** The clipboard as a browser gives it on a secure page. */
function clipboard(read: () => Promise<unknown>) {
  Object.defineProperty(navigator, 'clipboard', { value: { read }, configurable: true });
}
const items = (type: string, text: string) => () =>
  Promise.resolve([
    { types: [type], getType: () => Promise.resolve({ text: () => Promise.resolve(text) }) },
  ]);

beforeEach(unhurried);
beforeEach(hideByWidthNow);
afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
});

/** A new order on a phone, gone to its second step with a walk-in buyer. */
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
  await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
  return drawn;
}

describe('a company that takes orders with no products', () => {
  it('types one by what the customer sent: the box open over the products, the order saved with none', async () => {
    const drawn = await toProducts();
    // nothing yet: the way on waits, and says what it waits for
    expect(screen.getByText(words.orders.needsGoods)).toBeTruthy();
    expect(next().hasAttribute('disabled')).toBe(true);
    await user.type(theBox(), 'một{Enter}hai');
    expect(screen.queryByText(words.orders.needsGoods)).toBeNull();
    await user.click(next());
    await waitFor(() => expect(drawn.api.createOrder).toHaveBeenCalledOnce());
    expect(drawn.api.createOrder.mock.calls[0][0]).toMatchObject({
      lines: [],
      noLines: true,
      message: { text: 'một\nhai' },
    });
  });

  it('asks for no product once one is chosen, its quantity not yet typed', async () => {
    await toProducts();
    expect(screen.getByText(words.orders.needsGoods)).toBeTruthy();
    const press = (await screen.findAllByRole('button', { name: named(words.orders.lines) })).find(
      (one) => one.getAttribute('aria-haspopup') === 'dialog',
    )!;
    await user.click(press);
    const sheet = within(await screen.findByRole('dialog', { name: words.orders.product }));
    await user.click(await sheet.findByRole('radio', { name: named(DEMO_PRODUCTS[0].name) }));
    const quantity = await screen.findByLabelText<HTMLInputElement>(words.orders.quantity);
    expect(quantity.value).toBe('');
    expect(screen.queryByText(words.orders.needsGoods)).toBeNull();
  });

  it('pastes a text at the cursor, and says why where it cannot', async () => {
    clipboard(items('text/plain', 'dán vào'));
    await toProducts();
    const press = () => user.click(screen.getByRole('button', { name: words.orders.paste }));
    await user.type(theBox(), 'ab');
    theBox().setSelectionRange(1, 1);
    await press();
    await waitFor(() => expect(theBox().value).toBe('adán vàob'));

    clipboard(items('text/html', ''));
    await press();
    expect(await screen.findByText(words.orders.pasteNothing)).toBeTruthy();
    clipboard(() => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })));
    theBox().setSelectionRange(2, 2);
    await press();
    expect(await screen.findByText(words.orders.pasteDeniedKeys)).toBeTruthy();
    expect(document.activeElement).toBe(theBox());
    expect(theBox().selectionStart).toBe(2);
    await user.keyboard('c');
    expect(screen.queryByText(words.orders.pasteDeniedKeys)).toBeNull();
    clipboard(() => Promise.reject(new Error('broken')));
    await press();
    expect(await screen.findByText(words.orders.pasteFailed)).toBeTruthy();
    fireEvent.paste(window, { clipboardData: { files: [png()] } });
    expect(screen.queryByText(words.orders.pasteFailed)).toBeNull();
  });

  const refused = () => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
  const own = { ...BROWSER };
  /** The page is read as on this browser. */
  const browser = (userAgent: string) =>
    Object.assign(BROWSER, browserOf({ userAgent, platform: '', maxTouchPoints: 0 }));
  afterEach(() => Object.assign(BROWSER, own));

  it.each([
    ['an iPhone', 'iPhone Safari/604.1', 'pasteDeniedOrHold'],
    ['Safari on a computer', 'Macintosh Safari/605.1.15', 'pasteDenied'],
  ] as const)(
    'on %s says before the press that it takes two, until something is in',
    async (_, agent, after) => {
      browser(agent);
      clipboard(refused);
      await toProducts();
      expect(screen.getByText(words.orders.pasteTwice)).toBeTruthy();

      await user.click(screen.getByRole('button', { name: words.orders.paste }));
      expect(await screen.findByText(words.orders[after])).toBeTruthy();
      expect(screen.queryByText(words.orders.pasteTwice)).toBeNull();
      await user.type(theBox(), 'a');
      expect(screen.queryByText(words.orders.pasteTwice)).toBeNull();
      await user.clear(theBox());
      expect(screen.getByText(words.orders.pasteTwice)).toBeTruthy();
      fireEvent.paste(window, { clipboardData: { files: [png()] } });
      await waitFor(() => expect(screen.queryByText(words.orders.pasteTwice)).toBeNull());
    },
  );

  it('on Android says nothing before the press, and once refused to hold the box', async () => {
    browser('Android Chrome/120.0 Mobile Safari/537.36');
    clipboard(refused);
    await toProducts();
    expect(screen.queryByText(words.orders.pasteTwice)).toBeNull();

    await user.click(screen.getByRole('button', { name: words.orders.paste }));
    expect(await screen.findByText(words.orders.pasteDeniedHold)).toBeTruthy();
  });

  it('after a refused paste takes the box without a scroll, and drops its sentence by every other way in', async () => {
    clipboard(refused);
    await toProducts();
    const focus = vi.spyOn(theBox(), 'focus');
    const said = () => screen.queryByText(words.orders.pasteDeniedKeys);
    const ways = {
      drop: () => fireEvent.drop(theBox(), { dataTransfer: { files: [png('d')] } }),
      camera: () => choosing([png('t')], 'take'),
      files: () => choosing([png('c')]),
      ownPaste: () => user.paste('dán'),
      pagePaste: () =>
        fireEvent.paste(window, {
          clipboardData: { files: [], items: [], getData: () => 'từ trang' },
        }),
    };
    for (const [name, way] of Object.entries(ways)) {
      await user.click(screen.getByRole('button', { name: words.orders.paste }));
      expect(await screen.findByText(words.orders.pasteDeniedKeys), name).toBeTruthy();
      await way();
      expect(said(), name).toBeNull();
    }
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('draws no paste press where the browser reads no clipboard', async () => {
    clipboard(undefined as never);
    browser('iPhone');
    await toProducts();

    expect(screen.queryByRole('button', { name: words.orders.paste })).toBeNull();
    expect(screen.queryByText(words.orders.pasteTwice)).toBeNull();
  });

  it('keeps the words on the device, and the unsaved block says no products', async () => {
    const kv = memory();
    await toProducts(kv);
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
    expect(await screen.findByDisplayValue('còn đây', undefined, SLOW)).toBeTruthy();
    openApp('/orders/new', { as: OFFICE, language: 'vi', heldStore: kv, override: tick });
    expect(await screen.findByText(new RegExp(words.orders.noProducts + ' · '))).toBeTruthy();
  });

  it('a draft reads as what was sent, and its copy takes the words, saved with no product', async () => {
    atWidth('phone');
    const api = await held(`/orders/${ID}`);
    await goodsRead();
    expect(await screen.findByText(/10 áo đen/)).toBeTruthy();
    expect(screen.getByText(words.orders.noProducts)).toBeTruthy();
    const create = vi.spyOn(api, 'createOrder');
    await pressMenuAct(user, words.orders.copy);
    // the number is its own piece of the head's line
    await screen.findByText(
      new RegExp(words.orders.copiedFrom.replace('{{number}}', '').trim()),
      {},
      SLOW,
    );
    await user.click(next());
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    expect(theBox().value).toBe(TEXT);
    await user.click(next());
    await waitFor(() => expect(create).toHaveBeenCalledOnce());
    expect(create.mock.calls[0][0]).toMatchObject({
      copiedFrom: ID,
      lines: [],
      noLines: true,
      message: { text: TEXT },
    });
  });

  it.each([
    ['of photos alone', { pictured: true }],
    ['of words, the setting since off', { off: true }],
  ])('an order %s offers no copy', async (_what, how) => {
    atWidth('phone');
    await held(`/orders/${ID}`, how);
    await goodsRead();
    expect(await menuAct(user, words.orders.copy)).toBeNull();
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
    // the note with no lines takes the words with the order
    const done = await (correct.mock.results[0].value as ReturnType<Api['correctOrder']>);
    expect(done.kind === 'done' && done.doc.request?.record.message).toEqual({
      text: `${TEXT} dài`,
    });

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
    // closed, the fold says what it holds and takes no paste
    const fold = screen.getByRole('button', { name: words.orders.message });
    const counted = (word: string, count: number) => word.replace('{{count}}', String(count));
    expect(screen.getByText(counted(words.orders.messageLines, 2))).toBeTruthy();
    fireEvent.paste(window, { clipboardData: { files: [png()], items: [] } });
    await user.click(fold);
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    expect(squares()).toHaveLength(0);
    // open, it takes one, and says so closed again
    fireEvent.paste(window, { clipboardData: { files: [png()], items: [] } });
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    await user.click(fold);
    const one = counted(words.orders.photosCountOne, 1);
    expect(screen.getByText(new RegExp(`, ${one}$`))).toBeTruthy();
    await user.click(fold);
    choosing([png('b')]);
    await waitFor(() => expect(squares()).toHaveLength(2), SLOW);
    await user.clear(theBox());
    await user.type(theBox(), 'một');
    await user.click(fold);
    expect(
      screen.getByText(
        `${counted(words.orders.messageLinesOne, 1)}, ${counted(words.orders.photosCount, 2)}`,
      ),
    ).toBeTruthy();
    await user.click(fold);
    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh 2' }));
    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh 1' }));
    await user.clear(theBox());
    await user.type(theBox(), `${TEXT}`.replace('\n', '{Enter}'));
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

  it.each([
    [
      'from 768, under a table with its total, the closed fold draws no line of its own',
      'wide',
      '',
    ],
    ['on a phone, under rows that end with none, the closed fold draws its line', 'phone', '1px'],
  ] as const)('%s', async (_name, width, line) => {
    atWidth(width);
    await held(`/orders/${ID}`, { lined: true, confirm: true });
    if (width === 'phone') await goodsRead();
    const fold = await screen.findByRole('button', { name: words.orders.message }, SLOW);

    expect(fold.closest<HTMLElement>('[data-fold-item]')!.style.borderTop.slice(0, 3)).toBe(line);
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

const png = (name = 'list.png') => new File([name], name, { type: 'image/png' });
const choosing = (files: File[], which = 'choose') =>
  fireEvent.change(document.querySelector(`input[data-${which}]`)!, { target: { files } });
const squares = () => screen.queryAllByRole('img', { name: /^Ảnh \d+$/ });
const counted = (word: string, count: number) => word.replace('{{count}}', String(count));

/** A new order on a phone at its second step, two photos chosen. */
async function withPhotos(kv = memory()) {
  const drawn = await toProducts(kv);
  choosing([png('a'), png('b')]);
  await waitFor(() => expect(squares()).toHaveLength(2));
  return drawn;
}

describe('the photos of what a customer sent', () => {
  it('are chosen, one taken off, and sent before the new order is confirmed', async () => {
    const kv = memory();
    const drawn = await withPhotos(kv);
    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh 2' }));
    expect(squares()).toHaveLength(1);
    choosing([png('c')], 'take');
    await waitFor(() => expect(squares()).toHaveLength(2));
    await user.click(squares()[0]);
    const window = await screen.findByRole('dialog', undefined, SLOW);
    expect(within(window).getByRole('img').getAttribute('referrerpolicy')).toBe('no-referrer');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: words.orders.saveOrder }));
    await waitFor(() => expect(drawn.api.confirmOrder).toHaveBeenCalledOnce(), SLOW);
    expect(drawn.api.orderPhotoSent).toHaveBeenCalledTimes(2);
    expect(drawn.api.createOrder.mock.calls[0][0].message?.photos).toHaveLength(2);
    await goodsRead();
    await waitFor(() => expect(squares()).toHaveLength(2), SLOW);
    // sent: the device keeps none
    expect([...kv.held.keys()].filter((key) => key.startsWith('held-order'))).toEqual([]);
  });

  it('that do not go leave the order a draft, said with a press that sends them', async () => {
    const drawn = await withPhotos();
    drawn.api.putPhoto.mockRejectedValueOnce(new Error('no network'));
    await user.click(screen.getByRole('button', { name: words.orders.saveOrder }));
    expect(
      await screen.findByText(new RegExp(words.orders.photosNotArrived), undefined, SLOW),
    ).toBeTruthy();
    expect(drawn.api.confirmOrder).not.toHaveBeenCalled();
    await goodsRead();
    expect(await screen.findByText(counted(words.orders.photosUnsent, 2), undefined, SLOW));
    await user.click(screen.getByRole('button', { name: words.orders.photosSendAgain }));
    await waitFor(() => expect(drawn.api.orderPhotoSent).toHaveBeenCalledTimes(2), SLOW);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: words.orders.photosSendAgain })).toBeNull(),
    );
  });

  it('are pasted or dropped, up to ten, and a file that is no picture is said', async () => {
    clipboard(items('image/png', 'x'));
    await toProducts();
    await user.click(screen.getByRole('button', { name: words.orders.paste }));
    await waitFor(() => expect(squares()).toHaveLength(1));
    const data = { files: [png('p'), new File(['t'], 't.txt', { type: 'text/plain' })], items: [] };
    fireEvent.paste(window, { clipboardData: data });
    await waitFor(() => expect(squares()).toHaveLength(2));
    // a paste with items alone, and one with nothing
    fireEvent.paste(window, {
      clipboardData: {
        files: [],
        items: [{ kind: 'string' }, { kind: 'file', getAsFile: () => png('i') }],
      },
    });
    await waitFor(() => expect(squares()).toHaveLength(3));
    fireEvent.paste(window, {});
    fireEvent.dragOver(theBox());
    fireEvent.drop(theBox(), { dataTransfer: { files: [png('d')] } });
    fireEvent.drop(theBox(), { dataTransfer: { files: [], items: [] } });
    await waitFor(() => expect(squares()).toHaveLength(4));
    const bad = png('bad');
    bad.arrayBuffer = () => Promise.reject(new Error('no picture'));
    choosing([bad]);
    expect(await screen.findByText(words.orders.photoUnreadable)).toBeTruthy();
    choosing(Array.from({ length: 12 }, (_, n) => png(`n${n}`)));
    await waitFor(() => expect(squares()).toHaveLength(10));
    expect(screen.getByText(words.orders.photosFull.replace('{{max}}', '10'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.photoChoose })).toBeNull();
    choosing([png('more')]);
    expect(squares()).toHaveLength(10);
  });

  it('open the phone’s own camera and its files, and a paste on the page adds a picture', async () => {
    const press = vi.spyOn(HTMLInputElement.prototype, 'click');
    await toProducts();
    await user.click(screen.getByRole('button', { name: words.orders.photoChoose }));
    await user.click(screen.getByRole('button', { name: words.orders.photoTake }));
    expect(press).toHaveBeenCalledTimes(2);
    press.mockRestore();
    fireEvent.paste(window, { clipboardData: { files: [png()] } });
    await waitFor(() => expect(squares()).toHaveLength(1));
  });

  it('of a saved draft: one taken off and saved, one more that does not go, and a confirm the server refuses', async () => {
    atWidth('wide');
    const api = await held(`/orders/${ID}`, { pictured: true });
    const save = vi.spyOn(api, 'saveOrder');
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    choosing([png('new')]);
    await waitFor(() => expect(squares()).toHaveLength(2), SLOW);
    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh 1' }));
    vi.spyOn(api, 'putPhoto').mockRejectedValueOnce(new ApiError(null));
    await user.click(screen.getByRole('button', { name: words.orders.saveDraft }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce(), SLOW);
    expect(save.mock.calls[0][1].message?.photos).toHaveLength(1);
    expect(
      await screen.findByRole('button', { name: words.orders.photosSendAgain }, SLOW),
    ).toBeTruthy();
    expect(screen.getByText(counted(words.orders.photosUnsentOne, 1))).toBeTruthy();
  });

  it('a new order whose confirm the server refuses for a photo says so', async () => {
    const drawn = await withPhotos();
    drawn.api.confirmOrder.mockRejectedValueOnce(new ApiError(400, false, null, PHOTOS_UNSENT));
    await user.click(screen.getByRole('button', { name: words.orders.saveOrder }));
    expect(
      await screen.findByText(new RegExp(words.orders.photosNotArrived), undefined, SLOW),
    ).toBeTruthy();
  });

  it('a text past the most a message holds is cut and said, typed or pasted', async () => {
    clipboard(items('text/plain', 'b'.repeat(10)));
    await toProducts();
    const cut = words.orders.messageCut.replace('{{max}}', '4000');
    fireEvent.change(theBox(), { target: { value: 'a'.repeat(4001) } });
    expect(theBox().value).toHaveLength(4000);
    expect(screen.getByText(cut)).toBeTruthy();
    fireEvent.change(theBox(), { target: { value: 'a'.repeat(3995) } });
    expect(screen.queryByText(cut)).toBeNull();
    theBox().setSelectionRange(3995, 3995);
    await user.click(screen.getByRole('button', { name: words.orders.paste }));
    expect(await screen.findByText(cut)).toBeTruthy();
    expect(theBox().value).toHaveLength(4000);
  });
});

describe('the photos where they are read', () => {
  it('open full width, and one that does not load is asked again', async () => {
    atWidth('phone');
    await held(`/deliveries/${NOTE_ID}`, { give: true, pictured: true });
    await tab(words.orders.lines);
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    await user.click(squares()[0]);
    const window = await screen.findByRole('dialog', undefined, SLOW);
    fireEvent.error(within(window).getByRole('img'));
    expect(await within(window).findByText(words.orders.proofMissing)).toBeTruthy();
    await user.click(within(window).getByRole('button', { name: words.common.retry }));
    expect(within(window).getByRole('img')).toBeTruthy();
  });

  it('say so where their addresses are not read, with a press that reads them', async () => {
    atWidth('phone');
    const api = await held(`/orders/${ID}`, { pictured: true });
    vi.spyOn(api, 'getOrderPhotos').mockRejectedValueOnce(new ApiError(503));
    await goodsRead();
    expect(await screen.findByText(words.orders.proofMissing, undefined, SLOW)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.common.retry }));
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
  });

  it.each([
    ['an order’s', '/orders', 'order'],
    ['a note’s', '/deliveries', 'note'],
  ] as const)('are drawn on %s quick view', async (_name, path, of) => {
    atWidth('wide');
    await held(path, { give: true, pictured: true });
    await user.click(await screen.findByRole('link', { name: new RegExp(numbers[of]) }, SLOW));
    await screen.findByRole('dialog', undefined, SLOW);
    await waitFor(() => expect(squares().length).toBeGreaterThan(0), SLOW);
  });
});

/** The id of a photo a colleague adds. */
const THEIRS = demoId(904);

/** A photo sent to a confirmed order, as a colleague's page does before it names it. */
async function sentPhoto(api: Api, id: string) {
  const asked = await api.askOrderPhotoAddress(ID, { id, type: 'image/jpeg', bytes: 3 });
  if (asked.kind !== 'address') throw new Error('not asked');
  await api.putPhoto(asked.url, 'data:image/jpeg;base64,BBBB');
  await api.orderPhotoSent(ID, { id });
}

/** The correction's form of an order with no products, open. */
const correcting = async () =>
  user.click(await screen.findByRole('button', { name: words.orders.typeProducts }, SLOW));
const correctPress = () =>
  user.click(screen.getByRole('button', { name: words.orders.correctSave }));

describe('a correction of what a customer sent', () => {
  it('keeps the photos under new words and the words under new photos, sent before the save', async () => {
    const api = await held(`/orders/${ID}`, { confirm: true, pictured: true });
    const correct = vi.spyOn(api, 'correctOrder');
    const put = vi.spyOn(api, 'putPhoto');
    const said = () => correct.mock.lastCall![1].message;
    const again = async (calls: number) => {
      await waitFor(() => expect(correct).toHaveBeenCalledTimes(calls), SLOW);
      await correcting();
      await waitFor(() => expect(squares().length).toBeGreaterThan(0), SLOW);
    };
    await correcting();
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    await user.type(theBox(), 'thêm');
    await correctPress();
    await waitFor(() => expect(correct).toHaveBeenCalledOnce(), SLOW);
    expect(said()).toEqual({ text: 'thêm', photos: [demoId(903)] });
    expect(put).not.toHaveBeenCalled();

    await again(1);
    choosing([png('new')]);
    await waitFor(() => expect(squares()).toHaveLength(2), SLOW);
    put.mockRejectedValueOnce(new ApiError(null));
    await correctPress();
    expect(await screen.findByText(words.orders.correctPhotosUnsent, undefined, SLOW)).toBeTruthy();
    expect(correct).toHaveBeenCalledOnce();
    expect(squares()).toHaveLength(2);
    await correctPress();
    await waitFor(() => expect(correct).toHaveBeenCalledTimes(2), SLOW);
    expect(said()?.text).toBe('thêm');
    expect(said()?.photos).toHaveLength(2);

    await again(2);
    await user.clear(theBox());
    await correctPress();
    await waitFor(() => expect(correct).toHaveBeenCalledTimes(3), SLOW);
    expect(said()).toEqual({ photos: expect.any(Array) as unknown });
    expect(said()?.photos).toHaveLength(2);
  });

  it('left with a photo added and not sent comes back with it, and once saved the device keeps none', async () => {
    const kv = memory();
    const api = await held(`/orders/${ID}`, { confirm: true, kv });
    const correct = vi.spyOn(api, 'correctOrder');
    const kept = (prefix: string) => [...kv.held.keys()].filter((key) => key.startsWith(prefix));
    await correcting();
    choosing([png('new')]);
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    await waitFor(() => expect([...kv.held.values()].join()).toContain('"photos"'), SLOW);
    api.again();

    await user.click(await screen.findByRole('button', { name: words.orders.editGoOn }, SLOW));
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    expect(correct).not.toHaveBeenCalled();
    await correctPress();

    await waitFor(() => expect(correct).toHaveBeenCalledOnce(), SLOW);
    expect(correct.mock.calls[0][1].message?.photos).toHaveLength(1);
    await waitFor(() => expect([...kept('held-order'), ...kept('typed|')]).toEqual([]), SLOW);
  });

  it('forgets a photo added and taken off again, on the form and on the device', async () => {
    const kv = memory();
    const api = await held(`/orders/${ID}`, { confirm: true, kv });
    const correct = vi.spyOn(api, 'correctOrder');
    await correcting();
    choosing([png('new')]);
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    await user.click(screen.getByRole('button', { name: 'Bỏ ảnh 1' }));
    expect(squares()).toHaveLength(0);
    await waitFor(() =>
      expect([...kv.held.keys()].filter((key) => key.startsWith('held-order'))).toEqual([]),
    );
    await user.type(theBox(), '!');
    await correctPress();

    await waitFor(() => expect(correct).toHaveBeenCalledOnce(), SLOW);
    expect(correct.mock.calls[0][1].message).toEqual({ text: `${TEXT}!` });
  });

  it('holds its save while a picture is made small, and both presses while the photos are on their way', async () => {
    let made!: (picture: string) => void;
    const shrink = () => new Promise<string>((resolve) => (made = resolve));
    const api = await held(`/orders/${ID}`, { confirm: true, shrink });
    let arrived!: () => void;
    const putPhoto = api.putPhoto.bind(api);
    vi.spyOn(api, 'putPhoto').mockImplementationOnce(async (url, picture) => {
      await new Promise<void>((resolve) => (arrived = resolve));
      return putPhoto(url, picture);
    });
    const correct = vi.spyOn(api, 'correctOrder');
    const press = (name: string) => screen.getByRole('button', { name });
    await correcting();
    await user.type(theBox(), '!');
    choosing([png('slow')]);
    expect(press(words.orders.correctSave).hasAttribute('disabled')).toBe(true);
    await act(() => Promise.resolve(made('data:image/jpeg;base64,CCCC')));
    await waitFor(() =>
      expect(press(words.orders.correctSave).hasAttribute('disabled')).toBe(false),
    );

    await correctPress();
    await waitFor(() => expect(arrived).toBeDefined(), SLOW);
    expect(press(words.orders.correctSave).hasAttribute('disabled')).toBe(true);
    expect(press(words.person.stopEdit).hasAttribute('disabled')).toBe(true);
    expect(correct).not.toHaveBeenCalled();
    await act(() => Promise.resolve(arrived()));
    await waitFor(() => expect(correct).toHaveBeenCalledOnce(), SLOW);
  });

  it.each([
    ['other pictures, as many', [THEIRS], () => words.orders.movedPhotos],
    ['more', [demoId(903), THEIRS], () => '1 ảnh → 2 ảnh'],
    ['none', [], () => `1 ảnh → ${words.orders.movedNone}`],
  ])('says a colleague’s photos: %s', async (_name, photos, sentence) => {
    const api = await held(`/orders/${ID}`, { confirm: true, pictured: true });
    const correct = api.correctOrder.bind(api);
    vi.spyOn(api, 'correctOrder').mockImplementationOnce(async (id, request) => {
      if (photos.includes(THEIRS)) await sentPhoto(api, THEIRS);
      await correct(id, {
        version: request.version,
        lines: [],
        noLines: true,
        message: photos.length > 0 ? { photos } : { text: 'x' },
      });
      return correct(id, request);
    });
    await correcting();
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    // theirs typed too where the box is to hold what was chosen here
    if (photos.length === 0) {
      choosing([png('mine')]);
      await waitFor(() => expect(squares()).toHaveLength(2), SLOW);
    } else await user.type(screen.getByRole('textbox', { name: words.orders.note }), 'gọi');
    await correctPress();
    expect(await screen.findByText(new RegExp(sentence()), undefined, SLOW)).toBeTruthy();
    if (photos.length === 0)
      expect(
        screen.getByText(new RegExp(words.orders.movedYourPhotos.replace('{{mine}}', '2 ảnh'))),
      ).toBeTruthy();
  });

  it('with the setting off since, draws the photos to read', async () => {
    await held(`/orders/${ID}`, { confirm: true, pictured: true, off: true });
    await correcting();
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    expect(screen.queryByRole('button', { name: words.orders.photoChoose })).toBeNull();
    expect(screen.queryByRole('textbox', { name: words.orders.message })).toBeNull();
  });

  it.each([
    ['words', false],
    ['photos', true],
  ])('leaves a draft’s %s to read with the setting off', async (_name, pictured) => {
    atWidth('wide');
    await held(`/orders/${ID}`, { pictured, off: true });
    const drawn = () =>
      pictured ? expect(squares()).toHaveLength(1) : screen.getByText(/10 áo đen/);
    await waitFor(drawn, SLOW);
    expect(screen.queryByRole('textbox', { name: words.orders.message })).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.photoChoose })).toBeNull();
  });

  it('is sent a photo by the fake as by the server: by its maker on a draft, by whoever edits after', async () => {
    const { api, device } = sceneParts({ as: OFFICE, language: 'vi' });
    await byRoot(device, () => api.saveConfig(ticked, 'v1'));
    const ask = () =>
      api.askOrderPhotoAddress(ID, { id: THEIRS, type: 'image/jpeg' as const, bytes: 3 });
    const made = await api.createOrder({ ...order, message: { photos: [THEIRS] } });
    if (made.kind !== 'done') throw new Error('not made');
    expect((await ask()).kind).toBe('address');
    await api.orderPhotoSent(ID, { id: THEIRS });
    const confirmed = await api.confirmOrder(ID, { version: made.doc.v });
    if (confirmed.kind !== 'done') throw new Error('not confirmed');
    const other = () =>
      api.askOrderPhotoAddress(ID, { id: demoId(905), type: 'image/jpeg' as const, bytes: 3 });
    expect((await other()).kind).toBe('address');
    await expect(
      api.correctOrder(ID, {
        version: confirmed.doc.v,
        lines: [],
        noLines: true,
        message: { photos: [demoId(905)] },
      }),
    ).rejects.toMatchObject({ detail: PHOTOS_UNSENT });
    const sent = await api.sendOrder(ID, {
      id: NOTE_ID,
      version: confirmed.doc.v,
      driverId: DRIVER.id,
      day: DEMO_TODAY,
    });
    if (sent.kind !== 'done') throw new Error('not sent');
    expect((await other()).kind).toBe('address');
    await api.cancelOrder(ID, { version: sent.doc.v });
    await expect(other()).rejects.toMatchObject({ status: 400 });
  });

  it('is refused by the fake as by the server to whoever may only create, on another’s draft or a confirmed one', async () => {
    const { api, device } = sceneParts({ as: DRIVER.code, language: 'vi' });
    const mine = device.authId()!;
    const staffIs = async (...rights: string[]) => {
      device.setAuthId('fake.session');
      const found = await personOf(api, DRIVER.id);
      await api.saveEmployee(DRIVER.id, {
        version: found.version,
        name: found.employee.name,
        extra: {},
        permissions: Object.fromEntries(rights.map((one) => [one, true])),
      });
      device.setAuthId(mine);
    };
    await byRoot(device, () => api.saveConfig(ticked, 'v1'));
    const made = await byRoot(device, () =>
      api.createOrder({ ...order, message: { photos: [THEIRS] } }),
    );
    if (made.kind !== 'done') throw new Error('not made');
    const ask = (id: string, photo = THEIRS) =>
      api.askOrderPhotoAddress(id, { id: photo, type: 'image/jpeg' as const, bytes: 3 });
    await staffIs('orders.canView', 'orders.canCreate');
    await expect(ask(ID)).rejects.toMatchObject({ status: 403 });
    const own = newFiledId('orders', DEMO_TODAY, demoId(906));
    await api.createOrder({ ...order, id: own, message: { photos: [demoId(907)] } });
    expect((await ask(own, demoId(907))).kind).toBe('address');
    await expect(ask(own, demoId(908))).rejects.toMatchObject({ status: 400 });
    // arrived and confirmed by the root, then asked by whoever may only create: refused
    device.setAuthId('fake.session');
    await sentPhoto(api, THEIRS);
    await api.confirmOrder(ID, { version: made.doc.v });
    device.setAuthId(mine);
    await expect(ask(ID, demoId(908))).rejects.toMatchObject({ status: 403 });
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
    const worded = await api.saveOrder(ID, {
      ...body,
      message: { text: TEXT },
      version: made.doc.v,
    });
    if (worded.kind !== 'done') throw new Error('not saved');
    // the words it holds sent again, then taken off
    const again = await api.saveOrder(ID, {
      ...body,
      message: { text: TEXT },
      version: worded.doc.v,
    });
    if (again.kind !== 'done') throw new Error('not saved');
    const saved = await api.saveOrder(ID, { ...body, message: null, version: again.doc.v });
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
