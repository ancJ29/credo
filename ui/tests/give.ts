// A draft confirmed and then given to a driver, the two presses a person makes, for the tests that need an
// order on its way.
import type { SendOrderRequest } from '@credo/shared';
import type { Api, OrderResult } from '../src/api';

export async function confirmThenSend(
  api: Api,
  id: string,
  request: SendOrderRequest,
): Promise<OrderResult> {
  const confirmed = await api.confirmOrder(id, { version: request.version });
  return confirmed.kind === 'done'
    ? await api.sendOrder(id, { ...request, version: confirmed.doc.v })
    : confirmed;
}
