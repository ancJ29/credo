import { type DeliveryDoc, NOTE_MAX, type UserView } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { type Api, ApiError } from '../api';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { useDriverNote } from './DeliveryDriverNote';

const user = userEvent.setup({ delay: null });
const words = DICTIONARIES.vi.orders;
const parts = DICTIONARIES.vi.parts;
const record = DEMO_DELIVERIES.find((one) => one.state === 'waiting')!;
const MEMO = 'Đi cổng sau';

const docOf = (driverNote?: string, v = 1, state = record.state): DeliveryDoc => ({
  v: demoId(v),
  record: { ...record, state, ...(driverNote === undefined ? {} : { driverNote }) },
});
/** The answer of a save: the delivery as it now stands. */
const saved = (doc: DeliveryDoc) =>
  ({
    kind: 'done',
    doc: { ...doc, copy: { before: 'a', after: 'b' }, order: null },
  }) as never;

const OFFICE = { root: false, permissions: { 'orders.canEdit': true } } as unknown as UserView;
const READER = { root: false, permissions: { 'deliveries.canView': true } } as unknown as UserView;

/** The memo as a page draws it: its field, its window and what is said, the newer delivery shown on request. */
function Drawn({ page, first }: { page: PageProps; first: DeliveryDoc | null }) {
  const [doc, setDoc] = useState(first);
  // the page reads the delivery from the copy the save puts its answer in: here the answer is the delivery
  const api = {
    setDriverNote: async (...ask: Parameters<Api['setDriverNote']>) => {
      const answer = await page.api.setDriverNote(...ask);
      if (answer.kind === 'done') setDoc({ v: answer.doc.v, record: answer.doc.record });
      return answer;
    },
  } as unknown as Api;
  const memo = useDriverNote({ ...page, api }, doc, setDoc);
  return (
    <>
      {memo.field}
      {memo.window}
      {memo.says}
      <button type="button" onClick={() => setDoc(docOf(MEMO, 99))}>
        another act
      </button>
      <button type="button" onClick={() => setDoc(docOf(MEMO, 2))}>
        their memo
      </button>
      <button type="button" onClick={() => setDoc(docOf(undefined, 3))}>
        another act on it
      </button>
    </>
  );
}

function drawn(
  first: DeliveryDoc | null,
  { as = OFFICE, save = vi.fn<Api['setDriverNote']>() } = {},
) {
  const page = {
    api: { setDriverNote: save },
    user: as,
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
    today: () => DEMO_TODAY,
  } as unknown as PageProps;
  draw(<Drawn page={page} first={first} />, 'vi');
  return save;
}

const named = (name: string) => screen.queryByRole('button', { name });
const press = (name: string) => user.click(screen.getByRole('button', { name }));
const open = async (name: string) => {
  await press(name);
  const window = within(await screen.findByRole('dialog'));
  return {
    window,
    box: window.getByRole<HTMLTextAreaElement>('textbox', { name: words.driverNote }),
    save: window.getByRole('button', { name: parts.save }),
  };
};
const shut = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

describe('a delivery’s memo for its driver, on its page', () => {
  it('with none is the worded add for whoever may send an order; "Save" waits for words, and the page says it was saved until another act', async () => {
    const save = drawn(docOf());
    save.mockResolvedValue(saved(docOf(MEMO, 2)));
    expect(screen.queryByText(words.driverNote)).toBeNull();

    const { box, save: submit } = await open(words.addDriverNote);
    expect(box.maxLength).toBe(NOTE_MAX);
    expect(submit).toHaveProperty('disabled', true);
    // a submit with nothing to save saves nothing
    fireEvent.submit(box.closest('form')!);
    expect(save).not.toHaveBeenCalled();
    await user.type(box, '   ');
    expect(submit).toHaveProperty('disabled', true);
    await user.clear(box);
    await user.type(box, ` ${MEMO} `);
    await user.click(submit);

    expect(save).toHaveBeenCalledExactlyOnceWith(record.id, {
      version: demoId(1),
      driverNote: MEMO,
    });
    await shut();
    expect(screen.getByText(MEMO)).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain(words.driverNoteSaved);
    expect(named(words.addDriverNote)).toBeNull();
    expect(named(words.editDriverNote)).not.toBeNull();

    await press('another act');
    expect(screen.queryByText(words.driverNoteSaved)).toBeNull();
  });

  it('with one is the memo and its pencil, whose window holds it; an emptied box takes it off', async () => {
    const save = drawn(docOf(MEMO));
    save.mockResolvedValue(saved(docOf(undefined, 2)));

    const { box, save: submit } = await open(words.editDriverNote);
    expect(box.value).toBe(MEMO);
    expect(submit).toHaveProperty('disabled', true);
    await user.clear(box);
    await user.click(submit);

    expect(save).toHaveBeenCalledExactlyOnceWith(record.id, { version: demoId(1), driverNote: '' });
    await shut();
    expect(screen.queryByText(MEMO)).toBeNull();
    expect(screen.getByRole('status').textContent).toContain(words.driverNoteRemoved);
    expect(named(words.addDriverNote)).not.toBeNull();
  });

  it('drops what was typed and what was said at "Cancel"', async () => {
    const save = drawn(docOf(MEMO));
    save.mockRejectedValue(new ApiError(503));
    const first = await open(words.editDriverNote);
    await user.type(first.box, ' nhé');
    await user.click(first.save);
    expect((await first.window.findByRole('alert')).textContent).toContain(words.driverNoteFailed);
    expect(first.box.value).toBe(`${MEMO} nhé`);

    await press(parts.cancel);
    await shut();
    const again = await open(words.editDriverNote);

    expect(again.box.value).toBe(MEMO);
    expect(again.window.queryByRole('alert')).toBeNull();
    await user.keyboard('{Escape}');
    await shut();
    expect(save).toHaveBeenCalledOnce();
  });

  it('says a refusal inside the window, and offers the newer delivery after a conflict', async () => {
    const save = drawn(docOf());
    save
      .mockRejectedValueOnce(new ApiError(403, true))
      .mockResolvedValueOnce({ kind: 'conflict', current: docOf('Của họ', 3) });
    const { window, box, save: submit } = await open(words.addDriverNote);
    await user.type(box, MEMO);

    await user.click(submit);
    expect((await window.findByRole('alert')).textContent).toContain(words.driverNoteForbidden);
    await user.click(submit);
    await user.click(await window.findByRole('button', { name: words.showTheirs }));

    await waitFor(() => expect(window.queryByRole('alert')).toBeNull());
    // what was typed is kept over their note
    expect(box.value).toBe(MEMO);
    expect(screen.getByText('Của họ')).toBeTruthy();
  });

  it('is read by somebody who may not change it, with no pencil, and is nothing for them where there is none', () => {
    drawn(docOf(MEMO), { as: READER });
    expect(screen.getByText(MEMO)).toBeTruthy();
    expect(named(words.editDriverNote)).toBeNull();
    document.body.innerHTML = '';

    drawn(docOf(), { as: READER });
    expect(screen.queryByText(words.driverNote)).toBeNull();
    expect(named(words.addDriverNote)).toBeNull();
  });

  it('is read only on a delivery that no longer waits, and is nothing while none is read', () => {
    for (const state of ['delivered', 'cancelled'] as const) {
      drawn(docOf(MEMO, 1, state));
      expect(screen.getByText(MEMO)).toBeTruthy();
      expect(named(words.editDriverNote)).toBeNull();
      document.body.innerHTML = '';
      drawn(docOf(undefined, 1, state));
      expect(named(words.addDriverNote)).toBeNull();
      document.body.innerHTML = '';
    }
    drawn(null);
    expect(named(words.addDriverNote)).toBeNull();
  });
});

describe('a memo window open while the delivery moves under it', () => {
  const typed = async (save: ReturnType<typeof drawn>) => {
    save.mockResolvedValue({ kind: 'conflict', current: docOf(MEMO, 2) });
    const window = await open(words.addDriverNote);
    await user.type(window.box, 'của tôi');
    return window;
  };
  // the page's own buttons stand under the window, out of a person's reach: the delivery moves by itself
  const moves = (name: string) => fireEvent.click(screen.getByText(name));

  it('saves over the version it opened on where a colleague wrote the memo, and over theirs once that was shown', async () => {
    const save = drawn(docOf());
    const window = await typed(save);
    moves('their memo');

    await user.click(window.save);
    expect(save.mock.lastCall![1]).toEqual({ version: demoId(1), driverNote: 'của tôi' });
    await user.click(
      await window.window.findByRole('button', { name: DICTIONARIES.vi.orders.showTheirs }),
    );
    await user.click(window.save);
    expect(save.mock.lastCall![1]).toEqual({ version: demoId(2), driverNote: 'của tôi' });
  });

  it('saves over the newer version where only something else moved', async () => {
    const save = drawn(docOf());
    const window = await typed(save);
    moves('another act on it');

    await user.click(window.save);
    expect(save.mock.lastCall![1].version).toBe(demoId(3));
  });
});
