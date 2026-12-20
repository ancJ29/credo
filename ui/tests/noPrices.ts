import type { DeliveryRequest, Order, OrderDoc, OrderLine } from '@credo/shared';

/** A line as a company with no price writes it: neither a price nor an amount. */
const bareLine = (line: OrderLine): OrderLine => {
  const { price: _price, amount: _amount, ...rest } = line;
  return rest;
};

/** An order as a company that typed no price keeps it: its lines, its delivered parts and nothing of money. */
function bareOrder(order: Order): Order {
  const { total: _total, payments: _payments, ...rest } = order;
  return {
    ...rest,
    lines: order.lines.map(bareLine),
    ...(order.delivered
      ? {
          delivered: order.delivered.map((part) => ({ ...part, lines: part.lines.map(bareLine) })),
        }
      : {}),
  };
}

/** A delivery as such a company keeps it. */
export function bareRequest(request: DeliveryRequest): DeliveryRequest {
  const { total: _total, ...rest } = request;
  return { ...rest, lines: request.lines.map(bareLine) };
}

/** An order's document as such a company keeps it. */
export const bareDoc = (doc: OrderDoc): OrderDoc => ({ ...doc, record: bareOrder(doc.record) });
