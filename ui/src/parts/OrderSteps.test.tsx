import { addDays, filedKindOf, madeOn, type OrderDoc, type SendOrderRequest } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { type Api, ApiError } from '../api';
import type { PageProps } from '../page';
import { useSteps } from './OrderSteps';

const draft = DEMO_ORDERS.find((one) => one.state === 'draft')!;
const doc = (v: string): OrderDoc => ({ v, record: draft });
const OVER = 'a'.repeat(26);
const NEWER = 'b'.repeat(26);

/** A page whose date is read when asked, the api's two sends being the spies. */
function steps(today: () => string) {
  const confirmOrder = vi.fn<Api['confirmOrder']>();
  const sendOrder = vi.fn<Api['sendOrder']>();
  const page = {
    api: { confirmOrder, sendOrder },
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
    today,
  } as unknown as PageProps;
  const hook = renderHook(() => useSteps(page, vi.fn()));
  const press = async (over: string, confirming = true) => {
    act(() => hook.result.current.send(doc(over), confirming)('driver', DEMO_TODAY));
    await waitFor(() => expect(hook.result.current.sending.busy).toBe(false));
  };
  return { confirmOrder, sendOrder, press };
}
const idOf = (call: Parameters<Api['confirmOrder']>) => (call[1] as SendOrderRequest).id;

describe('a delivery’s id is made at the first press, from the device’s own date', () => {
  it('is a delivery’s id made on the page’s date, and the press again after a lost answer sends the same one, midnight between', async () => {
    let date = DEMO_TODAY;
    const { confirmOrder, press } = steps(() => date);
    confirmOrder.mockRejectedValueOnce(new ApiError(null));
    confirmOrder.mockResolvedValue({ kind: 'done', doc: doc(NEWER) } as never);

    await press(OVER);
    date = addDays(DEMO_TODAY, 1);
    await press(OVER);

    const [first, second] = confirmOrder.mock.calls;
    expect(filedKindOf(idOf(first))).toBe('deliveries');
    expect(madeOn(idOf(first))).toBe(DEMO_TODAY);
    expect(idOf(second)).toBe(idOf(first));
  });

  it('is made anew over another version of the order, and where the server refused it (a 400) or the order moved (a conflict)', async () => {
    const { confirmOrder, sendOrder, press } = steps(() => DEMO_TODAY);
    confirmOrder.mockRejectedValueOnce(new ApiError(400));
    confirmOrder.mockResolvedValueOnce({ kind: 'conflict', current: doc(NEWER) } as never);
    confirmOrder.mockRejectedValueOnce(new ApiError(503));
    sendOrder.mockResolvedValue({ kind: 'done', doc: doc(NEWER) } as never);

    await press(OVER);
    await press(OVER);
    await press(OVER);
    // the answer to the third was lost: over another version of the order, a fourth press is another delivery
    await press(NEWER, false);

    const ids = [...confirmOrder.mock.calls.map(idOf), idOf(sendOrder.mock.calls[0])];
    expect(new Set(ids).size).toBe(4);
    expect(sendOrder.mock.calls[0][1]).toMatchObject({ version: NEWER });
  });

  it('keeps a refusal that is not a 400 for the next press, which sends the same id', async () => {
    const { confirmOrder, press } = steps(() => DEMO_TODAY);
    confirmOrder.mockRejectedValueOnce(new ApiError(503));
    confirmOrder.mockResolvedValue({ kind: 'done', doc: doc(NEWER) } as never);

    await press(OVER);
    await press(OVER);

    expect(idOf(confirmOrder.mock.calls[1])).toBe(idOf(confirmOrder.mock.calls[0]));
  });
});
