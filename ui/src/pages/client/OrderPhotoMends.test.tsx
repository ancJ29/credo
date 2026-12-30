import { newFiledId, type OrderDoc } from '@credo/shared';
import { DEMO_CONFIG, DEMO_CUSTOMERS, DEMO_PRODUCTS, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { byRoot } from '../../../tests/open';
import { menuAct } from '../../../tests/orderMenu';
import { drawApp } from '../../../tests/render';
import { SLOW } from '../../../tests/wait';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { App } from '../../App';
import { type Api, ApiError } from '../../api';
import type { KeyValue } from '../../copies';
import { orderPhotos } from '../../heldPhotos';
import { DICTIONARIES } from '../../i18n';
import type { PageProps } from '../../page';
import { useCorrectMessage } from '../../parts/useCorrectMessage';
import { useMessagePhotos } from '../../parts/useMessagePhotos';
import { useOrderMessage } from '../../parts/useOrderMessage';
import { sceneParts } from '../../scene';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const ID = newFiledId('orders', DEMO_TODAY, demoId(901));
const PHOTO = demoId(903);
const ticked = { ...DEMO_CONFIG, orderByMessage: true };
const TEXT = '10 áo đen';

function memory(): KeyValue & { held: Map<string, string> } {
  const held = new Map<string, string>();
  return {
    held,
    get: (key) => Promise.resolve(held.get(key)),
    set: (key, value) => Promise.resolve(void held.set(key, value)),
    del: (key) => Promise.resolve(void held.delete(key)),
    keys: () => Promise.resolve([...held.keys()]),
  };
}
const photoKeys = (kv: ReturnType<typeof memory>) =>
  [...kv.held.keys()].filter((key) => key.startsWith('held-order'));

/** The app drawn over a fake that holds one order: with no products unless `lined`, its photo sent where `sent`,
 * named and nowhere where `gone`; the setting turned off after where `off`. */
async function drawn(
  path: string,
  {
    confirm = false,
    sent = false,
    gone = false,
    lined = false,
    off = false,
    kv = memory(),
  }: {
    confirm?: boolean;
    sent?: boolean;
    gone?: boolean;
    lined?: boolean;
    off?: boolean;
    kv?: KeyValue;
  } = {},
) {
  const parts = sceneParts({ as: OFFICE, language: 'vi' });
  const { api, device } = parts;
  const root = <T,>(press: () => Promise<T>) => byRoot(device, press);
  await root(() => api.saveConfig(ticked, 'v1'));
  const goods = lined
    ? { lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 1 }] }
    : { lines: [], noLines: true as const };
  const made = await root(() =>
    api.createOrder({
      id: ID,
      customerId: DEMO_CUSTOMERS[0].id,
      ...goods,
      message: { text: TEXT, ...(sent || gone ? { photos: [PHOTO] } : {}) },
      extra: {},
    }),
  );
  if (made.kind !== 'done') throw new Error('not made');
  if (sent) {
    const asked = await root(() =>
      api.askOrderPhotoAddress(ID, { id: PHOTO, type: 'image/jpeg', bytes: 3 }),
    );
    if (asked.kind !== 'address') throw new Error('not asked');
    await api.putPhoto(asked.url, 'data:image/jpeg;base64,AAAA');
    await root(() => api.orderPhotoSent(ID, { id: PHOTO }));
  }
  let version = made.doc.v;
  if (confirm) {
    const confirmed = await root(() => api.confirmOrder(ID, { version }));
    if (confirmed.kind !== 'done') throw new Error('not confirmed');
    version = confirmed.doc.v;
  }
  if (off) await root(() => api.saveConfig(DEMO_CONFIG, 'v2'));
  const app = (
    <App
      heldStore={kv}
      api={api}
      device={device}
      passkeys={parts.passkeys}
      build={parts.build}
      today={parts.today}
      shrink={parts.shrink}
      shrinkOrderPhoto={parts.shrinkOrderPhoto}
      camera={parts.camera}
      place={parts.place}
      placeWords={parts.placeWords}
      test
    />
  );
  const view = drawApp(app, path);
  const again = () => {
    view.unmount();
    drawApp(app, path);
  };
  return Object.assign(api, { again, root, version });
}

const png = (name = 'list.png') => new File([name], name, { type: 'image/png' });
const choosing = (files: File[]) =>
  fireEvent.change(document.querySelector('input[data-choose]')!, { target: { files } });
const squares = () => screen.queryAllByRole('img', { name: /^Ảnh \d+$/ });
const theBox = () =>
  screen.getByRole<HTMLTextAreaElement>('textbox', { name: words.orders.message });
const noteBox = () => screen.getByRole('textbox', { name: words.orders.note });
const press = (name: string) => screen.getByRole('button', { name });
const tab = async (name: string) => user.click(await screen.findByRole('tab', { name }, SLOW));
const correcting = async () =>
  user.click(await screen.findByRole('button', { name: words.orders.typeProducts }, SLOW));
const closed = (node: Element) => node.matches(':disabled');
const remove = () => screen.getByRole('button', { name: 'Bỏ ảnh 1' });

/** A send that waits until the test ends it, either way. */
function waiting(api: Api) {
  let end!: (ok: boolean) => void;
  const put = api.putPhoto.bind(api);
  const spy = vi.spyOn(api, 'putPhoto').mockImplementationOnce(async (url, picture) => {
    const ok = await new Promise<boolean>((resolve) => (end = resolve));
    if (!ok) throw new ApiError(null);
    return put(url, picture);
  });
  return {
    spy,
    end: (ok: boolean) =>
      act(() => {
        end(ok);
        return Promise.resolve();
      }),
  };
}

beforeEach(hideByWidthNow);
afterEach(() => {
  Reflect.deleteProperty(navigator, 'clipboard');
  onlineManager.setOnline(true);
});

describe('a square says what is true of its photo', () => {
  it.each([
    ['a draft’s form', false],
    ['the correction of a confirmed order', true],
  ])('says %s’s addresses were not read, and reads them at a press', async (_name, confirm) => {
    atWidth('wide');
    const api = await drawn(`/orders/${ID}`, { sent: true, confirm });
    const read = vi.spyOn(api, 'getOrderPhotos').mockRejectedValue(new ApiError(503));
    if (confirm) await correcting();
    expect(await screen.findByText(words.orders.proofMissing, undefined, SLOW)).toBeTruthy();
    expect(screen.queryByText(words.orders.photoWaiting)).toBeNull();
    read.mockRestore();
    await user.click(press(words.common.retry));
    await waitFor(() => expect(squares()[0].tagName).toBe('IMG'), SLOW);
    expect(screen.queryByText(words.orders.proofMissing)).toBeNull();
  });

  it('says a photo being read is being loaded, not made', async () => {
    atWidth('wide');
    const api = await drawn(`/orders/${ID}`, { sent: true });
    vi.spyOn(api, 'getOrderPhotos').mockReturnValue(new Promise(() => undefined));
    expect(await screen.findByText(words.orders.photoReading, undefined, SLOW)).toBeTruthy();
    expect(screen.queryByText(words.orders.photoMaking)).toBeNull();
  });

  it('counts a read held back by a device that is offline as not read', async () => {
    onlineManager.setOnline(false);
    const client = new QueryClient();
    const page = { api: {} } as unknown as PageProps;
    const { result } = renderHook(() => useMessagePhotos(page, { order: ID }, [PHOTO]), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    });
    await waitFor(() => expect(result.current.failed).toBe(true));
    expect(result.current.reading).toBe(false);
  });

  it.each([
    ['the form of a draft', 'wide'],
    ['the order’s page', 'phone'],
  ] as const)('says on %s what to do for a photo nobody holds', async (_name, width) => {
    atWidth(width);
    await drawn(`/orders/${ID}`, { gone: true });
    if (width === 'phone') await tab(words.orders.lines);
    expect(await screen.findByText(words.orders.photoGone, undefined, SLOW)).toBeTruthy();
    expect(screen.getByText(words.orders.photoWaiting)).toBeTruthy();
  });
});

describe('words beside a picture of them', () => {
  const pasted = (text: string, file = png('image.png')) => ({
    clipboardData: { files: [file], items: [], getData: () => text },
  });

  it('are what a paste takes, unless they are the carried file’s name', async () => {
    atWidth('wide');
    await drawn(`/orders/${ID}`);
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    // the browser's own paste is left to put them into the box
    expect(fireEvent.paste(theBox(), pasted('10\táo đen'))).toBe(true);
    expect(fireEvent.paste(theBox(), pasted('list.png', png('list.png')))).toBe(false);
    await waitFor(() => expect(squares()).toHaveLength(1));
  });

  it.each([
    ['words', '10 áo đen', 0, `${TEXT}10 áo đen`],
    ['the picture’s file name', 'Screen Shot.PNG', 1, TEXT],
  ])('are what “Dán” takes: %s', async (_name, text, count, held) => {
    atWidth('wide');
    const types = ['text/plain', 'image/png'];
    const getType = (type: string) => Promise.resolve({ text: () => Promise.resolve(text), type });
    Object.defineProperty(navigator, 'clipboard', {
      value: { read: () => Promise.resolve([{ types, getType }]) },
      configurable: true,
    });
    await drawn(`/orders/${ID}`);
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    theBox().setSelectionRange(TEXT.length, TEXT.length);
    await user.click(press(words.orders.paste));
    await waitFor(() => expect(squares()).toHaveLength(count));
    await waitFor(() => expect(theBox().value).toBe(held));
  });
});

describe('a form whose photos are on their way', () => {
  it('takes nothing more on a correction, and opens with all of it where the send fails', async () => {
    atWidth('wide');
    const api = await drawn(`/orders/${ID}`, { confirm: true });
    await correcting();
    choosing([png('new')]);
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    await user.type(noteBox(), 'gọi trước');
    const put = waiting(api);
    await user.click(press(words.orders.correctSave));
    await waitFor(() => expect(put.spy).toHaveBeenCalled(), SLOW);
    for (const one of [noteBox(), theBox(), remove()]) expect(closed(one)).toBe(true);
    fireEvent.paste(window, { clipboardData: { files: [png()], items: [] } });
    fireEvent.drop(theBox(), { dataTransfer: { files: [png()], items: [] } });
    await put.end(false);
    expect(await screen.findByText(words.orders.correctPhotosUnsent, undefined, SLOW)).toBeTruthy();
    expect(closed(noteBox())).toBe(false);
    expect((noteBox() as HTMLTextAreaElement).value).toBe('gọi trước');
    expect(squares()).toHaveLength(1);
  });

  it.each([
    ['a draft', `/orders/${ID}`, words.orders.saveDraft],
    ['a new order', '/orders/new', words.orders.saveDraft],
  ])('takes nothing more on %s', async (name, path, save) => {
    atWidth('wide');
    const api = await drawn(path);
    if (name === 'a new order') {
      await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }, SLOW));
      await user.type(screen.getByLabelText(new RegExp(`^${words.orders.walkInName}`)), 'Mai');
      await user.click(screen.getByRole('switch', { name: words.orders.noProducts }));
    }
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    choosing([png('new')]);
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    const put = waiting(api);
    await user.click(press(save));
    await waitFor(() => expect(put.spy).toHaveBeenCalled(), SLOW);
    for (const one of [theBox(), remove()]) expect(closed(one)).toBe(true);
    await put.end(true);
  });

  it('stays open through a save with no photo to send', async () => {
    atWidth('wide');
    const api = await drawn(`/orders/${ID}`, { confirm: true, sent: true });
    await correcting();
    await user.type(noteBox(), 'gọi');
    const correct = vi.spyOn(api, 'correctOrder').mockReturnValue(new Promise(() => undefined));
    await user.click(press(words.orders.correctSave));
    await waitFor(() => expect(correct).toHaveBeenCalled(), SLOW);
    expect(closed(noteBox())).toBe(false);
  });
});

describe('the small ones beside them', () => {
  it('keeps the switch off for products typed on an order set back to a draft', async () => {
    atWidth('wide');
    const kv = memory();
    const api = await drawn(`/orders/${ID}`, { confirm: true, kv });
    await correcting();
    await user.click(screen.getByRole('combobox', { name: words.orders.product }));
    await user.click(
      await screen.findByRole('option', { name: new RegExp(DEMO_PRODUCTS[0].name) }),
    );
    await user.click(press(words.orders.addLine));
    await waitFor(() => expect([...kv.held.values()].join()).toContain(DEMO_PRODUCTS[0].id), SLOW);
    await api.root(() => api.reopenOrder(ID, { version: api.version }));
    api.again();
    // from 768 a draft's form is open, and takes up what was kept by itself
    const off = await screen.findByRole('switch', { name: words.orders.noProducts }, SLOW);
    expect((off as HTMLInputElement).checked).toBe(false);
    expect(screen.getAllByText(new RegExp(DEMO_PRODUCTS[0].name)).length).toBeGreaterThan(0);
  });

  it('draws a phone’s correction with no quantity box before a product is chosen', async () => {
    atWidth('phone');
    await drawn(`/orders/${ID}`, { confirm: true });
    await user.click((await menuAct(user, words.orders.correct))!);
    const quantity = () => screen.queryByRole('textbox', { name: words.orders.quantity });
    await screen.findByRole('button', { name: words.orders.correctSave }, SLOW);
    expect(quantity()).toBeNull();
  });

  it('offers no switch on an order with lines once the setting is off, its words still read', async () => {
    atWidth('wide');
    await drawn(`/orders/${ID}`, { lined: true, off: true });
    await user.click(await screen.findByRole('button', { name: words.orders.message }, SLOW));
    expect(await screen.findByText(new RegExp(TEXT))).toBeTruthy();
    expect(screen.queryByRole('switch', { name: words.orders.noProducts })).toBeNull();
  });

  it.each([
    ['a correction', true, 'wide'],
    ['a draft', false, 'phone'],
  ] as const)('lets the photos added on %s go with its cancel', async (_name, confirm, width) => {
    atWidth(width);
    const kv = memory();
    await drawn(`/orders/${ID}`, { confirm, kv });
    if (confirm) await correcting();
    else {
      await screen.findByRole('tab', { name: words.orders.lines }, SLOW);
      await user.click((await menuAct(user, words.orders.correct))!);
      // the draft's form on a phone folds its sections
      await user.click(
        await screen.findByRole('button', { name: new RegExp(`^${words.orders.lines}`) }, SLOW),
      );
    }
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    choosing([png('new')]);
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    expect(photoKeys(kv)).toHaveLength(1);
    // the way out stands above a phone's order cancel, which carries the same word
    await user.click(screen.getAllByRole('button', { name: words.person.stopEdit })[0]);
    await waitFor(() => expect(photoKeys(kv)).toEqual([]));
  });

  it('leaves the photos of a draft’s save under way to it, whatever is pressed', async () => {
    atWidth('phone');
    const kv = memory();
    const api = await drawn(`/orders/${ID}`, { kv });
    await screen.findByRole('tab', { name: words.orders.lines }, SLOW);
    await user.click((await menuAct(user, words.orders.correct))!);
    await user.click(
      await screen.findByRole('button', { name: new RegExp(`^${words.orders.lines}`) }, SLOW),
    );
    choosing([png('new')]);
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    const save = vi.spyOn(api, 'saveOrder').mockReturnValue(new Promise(() => undefined));
    await user.click(press(words.orders.saveDraft));
    await waitFor(() => expect(save).toHaveBeenCalled(), SLOW);
    await user.click(screen.getAllByRole('button', { name: words.person.stopEdit })[0]);
    expect(photoKeys(kv)).toHaveLength(1);
  });

  it('counts the photos being made with a colleague’s that arrive meanwhile', async () => {
    let made!: (picture: string) => void;
    const shrink = vi.fn(() => new Promise<string>((resolve) => (made = resolve)));
    const page = { api: {}, byMessage: true, shrinkOrderPhoto: shrink } as unknown as PageProps;
    const client = new QueryClient();
    const { result } = renderHook(
      () => useOrderMessage(page, null, { noLines: true, message: '', photos: [] }),
      {
        wrapper: ({ children }: { children: ReactNode }) =>
          createElement(QueryClientProvider, { client }, children),
      },
    );
    act(() => void result.current.add([png()]));
    act(() => result.current.follow(Array.from({ length: 9 }, (_, n) => demoId(910 + n))));
    // nine of theirs and one being made: the box is full
    await act(() => result.current.add([png()]));
    expect(shrink).toHaveBeenCalledOnce();
    await act(() => {
      made('data:image/jpeg;base64,AAAA');
      return Promise.resolve();
    });
    expect(result.current.photos).toHaveLength(10);
  });
});

/** The message's hooks over a device that can be read, its photos made when the test says. */
function making() {
  const kv = memory();
  const done: ((picture: string) => void)[] = [];
  const shrink = vi.fn(() => new Promise<string>((resolve) => done.push(resolve)));
  const page = {
    api: {},
    byMessage: true,
    shrinkOrderPhoto: shrink,
    orderPhotos: orderPhotos(kv, { company: 'c', person: 'p' }),
  } as unknown as PageProps;
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  /** Each photo asked for is made, the ones asked as it goes too, and what follows it has run. */
  const finish = async () => {
    for (let at = 0; at < done.length; at += 1) {
      await act(async () => {
        done[at]('data:image/jpeg;base64,AAAA');
        for (let turn = 0; turn < 50; turn += 1) await Promise.resolve();
      });
    }
  };
  const message = () =>
    renderHook(() => useOrderMessage(page, null, { noLines: true, message: '', photos: [] }), {
      wrapper,
    });
  return { kv, page, shrink, wrapper, finish, message };
}
const theirs = (count: number) => Array.from({ length: count }, (_, n) => demoId(920 + n));

describe('the ten-photo limit with a colleague’s photos', () => {
  it('takes none beside ten of theirs and one being made, and lets that one go', async () => {
    const { kv, shrink, finish, message } = making();
    const { result } = message();
    act(() => void result.current.add([png()]));
    act(() => result.current.follow(theirs(10)));
    await act(() => result.current.add([png(), png(), png()]));
    expect(shrink).toHaveBeenCalledOnce();
    await finish();
    expect(result.current.photos).toEqual(theirs(10));
    expect(result.current.making).toBe(0);
    expect(photoKeys(kv)).toEqual([]);
  });

  it('keeps of two being made the one that still fits', async () => {
    const { kv, finish, message } = making();
    const { result } = message();
    act(() => void result.current.add([png(), png()]));
    act(() => result.current.follow(theirs(9)));
    await finish();
    expect(result.current.photos).toHaveLength(10);
    expect(photoKeys(kv)).toHaveLength(1);
  });
});

describe('a photo still being made when its edit is let go', () => {
  it('is dropped by “Hủy sửa” on a correction, and never lands in the next edit', async () => {
    const { kv, page, wrapper, finish, shrink } = making();
    const doc = { record: { id: ID, lines: [] } } as unknown as OrderDoc;
    const { result } = renderHook(() => useCorrectMessage(page, doc, true), { wrapper });
    act(() => void result.current.state.add([png(), png()]));
    act(() => result.current.letGo(() => undefined)());
    expect(result.current.state.making).toBe(0);
    await finish();
    expect(shrink).toHaveBeenCalledOnce();
    expect(result.current.state.photos).toEqual([]);
    expect(photoKeys(kv)).toEqual([]);
    // the box counts from what it holds: ten more are taken
    act(() => void result.current.state.add(Array.from({ length: 11 }, () => png())));
    expect(result.current.state.making).toBe(10);
  });

  it('says nothing where it could not be read after all', async () => {
    const { page, wrapper, shrink } = making();
    let fail!: () => void;
    shrink.mockImplementationOnce(
      () => new Promise<string>((_resolve, reject) => (fail = () => reject(new Error('unread')))),
    );
    const doc = { record: { id: ID, lines: [] } } as unknown as OrderDoc;
    const { result } = renderHook(() => useCorrectMessage(page, doc, true), { wrapper });
    act(() => void result.current.state.add([png()]));
    act(() => result.current.letGo(() => undefined)());
    await act(async () => {
      fail();
      await Promise.resolve();
    });
    expect(result.current.state.unusable).toBe(false);
  });

  it('is not kept for a form that is gone', async () => {
    const { kv, finish, message } = making();
    const view = message();
    act(() => void view.result.current.add([png()]));
    view.unmount();
    await finish();
    expect(photoKeys(kv)).toEqual([]);
  });

  it('is taken off the device where the edit is let go as it is written', async () => {
    const { kv, finish, message } = making();
    const view = message();
    const set = kv.set;
    kv.set = async (key, value) => {
      await set(key, value);
      view.unmount();
    };
    act(() => void view.result.current.add([png()]));
    await finish();
    expect(photoKeys(kv)).toEqual([]);
  });
});

describe('“Bỏ” lets the photos of the unsaved work go', () => {
  const letGo = async () => {
    const asks = async () => screen.findAllByRole('button', { name: words.orders.letGo }, SLOW);
    await user.click((await asks())[0]);
    await user.click((await asks()).at(-1)!);
  };

  it('for an edit of a saved order', async () => {
    atWidth('phone');
    const kv = memory();
    const api = await drawn(`/orders/${ID}`, { kv });
    await screen.findByRole('tab', { name: words.orders.lines }, SLOW);
    await user.click((await menuAct(user, words.orders.correct))!);
    await user.click(
      await screen.findByRole('button', { name: new RegExp(`^${words.orders.lines}`) }, SLOW),
    );
    choosing([png('new')]);
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    await waitFor(() => expect(photoKeys(kv)).toHaveLength(1));
    await waitFor(() => expect(kv.held.size).toBeGreaterThan(1), SLOW);
    api.again();
    await letGo();
    await waitFor(() => expect(photoKeys(kv)).toEqual([]));
  });

  it('keeps them for an edit whose save met no answer, at “Hủy”', async () => {
    atWidth('phone');
    const kv = memory();
    const api = await drawn(`/orders/${ID}`, { kv });
    await screen.findByRole('tab', { name: words.orders.lines }, SLOW);
    await user.click((await menuAct(user, words.orders.correct))!);
    await user.click(
      await screen.findByRole('button', { name: new RegExp(`^${words.orders.lines}`) }, SLOW),
    );
    choosing([png('new')]);
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    await waitFor(() => expect(photoKeys(kv)).toHaveLength(1));
    const save = vi.spyOn(api, 'saveOrder').mockRejectedValueOnce(new ApiError(null));
    await user.click(press(words.orders.saveDraft));
    await waitFor(() => expect(save).toHaveBeenCalled(), SLOW);
    await waitFor(() => expect(press(words.orders.saveDraft)).toHaveProperty('disabled', false));
    await user.click(screen.getAllByRole('button', { name: words.person.stopEdit })[0]);
    await screen.findByRole('tab', { name: words.orders.lines }, SLOW);
    expect(photoKeys(kv)).toHaveLength(1);
  });

  it('keeps them for a new order whose save was pressed and met no answer', async () => {
    atWidth('wide');
    const kv = memory();
    const api = await drawn('/orders/new', { kv });
    await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }, SLOW));
    await user.type(screen.getByLabelText(new RegExp(`^${words.orders.walkInName}`)), 'Mai');
    await user.click(screen.getByRole('switch', { name: words.orders.noProducts }));
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    choosing([png('new')]);
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    await waitFor(() => expect(photoKeys(kv)).toHaveLength(1));
    const save = vi.spyOn(api, 'createOrder').mockRejectedValueOnce(new ApiError(null));
    await user.click(press(words.orders.saveDraft));
    await waitFor(() => expect(save).toHaveBeenCalled(), SLOW);
    await waitFor(() => expect(press(words.orders.saveDraft)).toHaveProperty('disabled', false));
    api.again();
    await letGo();
    await waitFor(() =>
      expect(screen.queryAllByRole('button', { name: words.orders.letGo })).toEqual([]),
    );
    expect(photoKeys(kv)).toHaveLength(1);
  });

  it('for a new order', async () => {
    atWidth('wide');
    const kv = memory();
    const api = await drawn('/orders/new', { kv });
    await user.click(await screen.findByRole('switch', { name: words.orders.walkIn }, SLOW));
    await user.type(screen.getByLabelText(new RegExp(`^${words.orders.walkInName}`)), 'Mai');
    await user.click(screen.getByRole('switch', { name: words.orders.noProducts }));
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    choosing([png('new')]);
    await waitFor(() => expect(squares()).toHaveLength(1), SLOW);
    await waitFor(() => expect(photoKeys(kv)).toHaveLength(1));
    await waitFor(() => expect(kv.held.size).toBeGreaterThan(1), SLOW);
    api.again();
    await letGo();
    await waitFor(() => expect(photoKeys(kv)).toEqual([]));
  });
});

describe('words pasted with no box in hand', () => {
  const cells = {
    clipboardData: { files: [png('image.png')], items: [], getData: () => '10\táo đen' },
  };

  it('go into the message box, the picture of them not added', async () => {
    atWidth('wide');
    await drawn(`/orders/${ID}`);
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    theBox().setSelectionRange(0, 0);
    expect(fireEvent.paste(document.body, cells)).toBe(false);
    // at the end, on a line of its own, wherever the box's cursor was left
    expect(theBox().value).toBe(`${TEXT}\n10\táo đen`);
    expect(squares()).toHaveLength(0);
    // a switch in hand is no text box either
    fireEvent.paste(screen.getByRole('switch', { name: words.orders.noProducts }), cells);
    expect(theBox().value).toBe(`${TEXT}\n10\táo đen\n10\táo đen`);
  });

  it('are taken with no picture too, and left to the browser in a text box', async () => {
    atWidth('wide');
    await drawn(`/orders/${ID}`);
    await screen.findByRole('textbox', { name: words.orders.message }, SLOW);
    const plain = { clipboardData: { files: [], items: [], getData: () => 'giao sớm' } };
    expect(fireEvent.paste(document.body, plain)).toBe(false);
    expect(theBox().value).toBe(`${TEXT}\ngiao sớm`);
    expect(fireEvent.paste(theBox(), plain)).toBe(true);
    expect(theBox().value).toBe(`${TEXT}\ngiao sớm`);
    // into an empty box, with no line before them
    fireEvent.change(theBox(), { target: { value: '' } });
    fireEvent.paste(document.body, plain);
    expect(theBox().value).toBe('giao sớm');
  });
});

describe('the fake asks and refuses as the server does', () => {
  const ask = (api: Api, id = ID) =>
    api.askOrderPhotoAddress(id, { id: PHOTO, type: 'image/jpeg', bytes: 3 });

  async function fake() {
    const { api, device } = sceneParts({ as: OFFICE, language: 'vi' });
    const root = <T,>(run: () => Promise<T>) => byRoot(device, run);
    await root(() => api.saveConfig(ticked, 'v1'));
    const order = (id: string, photos: string[], lined = false) =>
      root(() =>
        api.createOrder({
          id,
          customerId: DEMO_CUSTOMERS[0].id,
          ...(lined
            ? { lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 1 }] }
            : { lines: [], noLines: true as const }),
          ...(photos.length > 0 ? { message: { photos } } : {}),
          extra: {},
        }),
      );
    return { api, device, root, order };
  }

  it('asks the right before it says a photo arrived, and holds a photo to its order', async () => {
    const { api, device, root, order } = await fake();
    await order(ID, [PHOTO]);
    await root(() => ask(api));
    await root(() =>
      api.putPhoto(`https://photos.invalid/order/${PHOTO}`, 'data:image/jpeg;base64,AAAA'),
    );
    await root(() => api.orderPhotoSent(ID, { id: PHOTO }));
    // a session that may neither edit nor made it
    const driver = sceneParts({ as: 'EMP-0005', language: 'vi' }).device.authId()!;
    device.setAuthId(driver);
    await expect(ask(api)).rejects.toMatchObject({ status: 403 });

    const other = newFiledId('orders', DEMO_TODAY, demoId(911));
    const made = await order(other, [PHOTO]);
    if (made.kind !== 'done') throw new Error('not made');
    await expect(
      root(() => api.confirmOrder(other, { version: made.doc.v })),
    ).rejects.toMatchObject({ detail: 'photos-unsent' });
    const lined = newFiledId('orders', DEMO_TODAY, demoId(912));
    const plain = await order(lined, [], true);
    if (plain.kind !== 'done') throw new Error('not made');
    const confirmed = await root(() => api.confirmOrder(lined, { version: plain.doc.v }));
    if (confirmed.kind !== 'done') throw new Error('not confirmed');
    await expect(
      root(() =>
        api.correctOrder(lined, {
          version: confirmed.doc.v,
          lines: [{ productId: DEMO_PRODUCTS[0].id, quantity: 1 }],
          message: { photos: [PHOTO] },
        }),
      ),
    ).rejects.toMatchObject({ detail: 'photos-unsent' });
  });

  it('gives no address with the setting off for an order that holds no message', async () => {
    const { api, root, order } = await fake();
    const made = await order(ID, [], true);
    if (made.kind !== 'done') throw new Error('not made');
    await root(() => api.confirmOrder(ID, { version: made.doc.v }));
    await root(() => api.saveConfig(DEMO_CONFIG, 'v2'));
    await expect(root(() => ask(api))).rejects.toMatchObject({ detail: 'no-lines' });
  });
});
