import { newFiledId, type StockLine, type StockReply } from '@credo/shared';
import { Stack } from '@mantine/core';
import { type CountAnswer, ProductStock, type ReceiveAnswer } from '../parts/ProductStock';

const ULID = '01ARYZ6S41TSV4RRFFQ69G5FAV';
const PRODUCT = '01BX5ZZKBKACTAV9WEVGEMMVRY';
const AT = Date.UTC(2026, 11, 16, 9, 0, 0);
const BY = { id: '01CCCCCCCCCCCCCCCCCCCCCCCC', code: 'EMP-0002', name: 'Lê Thị Lan' };
/** The count a state never presses: bound, so that no body of its own waits for a call. */
const NEVER = Promise.resolve.bind(Promise, 'counted') as () => Promise<CountAnswer>;
/** The goods received a state never presses, bound the same way. */
const NEVER_IN = Promise.resolve.bind(Promise, 'received') as () => Promise<ReceiveAnswer>;

const line = (over: Partial<StockLine>): StockLine => ({
  id: newFiledId('stockMoves', '2026-12-16', ULID),
  cause: { kind: 'count' },
  by: BY,
  at: AT,
  from: null,
  to: null,
  hand: 0,
  held: 0,
  handNow: 0,
  heldNow: 0,
  ...over,
});
const reply = (over: Partial<StockReply>): StockReply => ({
  id: PRODUCT,
  kept: true,
  version: ULID,
  hand: 0,
  held: 0,
  moves: [],
  holds: [],
  ...over,
});
const COUNTED = line({ hand: 10_000, handNow: 10_000 });
const HELD = line({
  id: newFiledId('stockMoves', '2026-12-16', '01BX5ZZKBKACTAV9WEVGEMMVRZ'),
  cause: { kind: 'order', id: newFiledId('orders', '2026-12-16', ULID), number: 'DH-261216-012' },
  at: AT + 60_000,
  from: 'free',
  to: 'held',
  held: 3_000,
  heldNow: 3_000,
  handNow: 10_000,
});
const ORDER = newFiledId('orders', '2026-12-16', ULID);
const HOLDS = [{ id: ORDER, number: 'DH-261216-012', held: 3_000 }, { held: 1_000 }];
const SHORT = reply({
  hand: -2_000,
  held: 5_000,
  moves: [line({ hand: -12_000, handNow: -2_000 })],
});

const box = (node: React.ReactNode) => <Stack p="md">{node}</Stack>;

/** A product's figures in their states: none yet, two figures with their lines, the orders that hold the goods (one named, one not, and what was held before), below zero, the count open (over goods held too), a line with no order named, the count met a figure that moved, the count not saved, a failed read, and the figures on a phone. */
export const ProductStockStates = [
  {
    name: 'None yet',
    node: box(
      <ProductStock reply={reply({})} unit="bao" canCount onCount={NEVER} onReceive={NEVER_IN} />,
    ),
  },
  {
    name: 'Two figures and what moved them',
    node: box(
      <ProductStock
        reply={reply({ hand: 10_000, held: 3_000, moves: [HELD, COUNTED] })}
        unit="bao"
        canCount
        onCount={NEVER}
        onReceive={NEVER_IN}
      />,
    ),
  },
  {
    name: 'Held for orders',
    node: box(
      <ProductStock
        reply={reply({ hand: 10_000, held: 5_000, holds: HOLDS, moves: [HELD, COUNTED] })}
        unit="bao"
        canCount
        onCount={NEVER}
        onReceive={NEVER_IN}
      />,
    ),
  },
  {
    name: 'Below zero',
    node: box(
      <ProductStock reply={SHORT} unit="bao" canCount onCount={NEVER} onReceive={NEVER_IN} />,
    ),
  },
  {
    name: 'One who may not count',
    node: box(
      <ProductStock
        reply={reply({ hand: 10_000, moves: [COUNTED] })}
        unit="bao"
        canCount={false}
        onCount={NEVER}
        onReceive={NEVER_IN}
      />,
    ),
  },
  {
    name: 'The count open',
    node: box(
      <ProductStock
        reply={reply({ hand: 10_000, moves: [COUNTED] })}
        unit="bao"
        canCount
        onCount={NEVER}
        onReceive={NEVER_IN}
        opened
        typed="12"
      />,
    ),
  },
  {
    name: 'The count open over goods held for orders',
    node: box(
      <ProductStock
        reply={reply({ hand: 10_000, held: 3_000, moves: [HELD, COUNTED] })}
        unit="bao"
        canCount
        onCount={NEVER}
        onReceive={NEVER_IN}
        opened
        typed="10"
      />,
    ),
  },
  {
    name: 'A line whose order is not named',
    node: box(
      <ProductStock
        reply={reply({
          hand: 10_000,
          held: 3_000,
          moves: [{ ...HELD, cause: { kind: 'order' } }, COUNTED],
        })}
        unit="bao"
        canCount={false}
        onCount={NEVER}
        onReceive={NEVER_IN}
      />,
    ),
  },
  {
    name: 'Goods received open',
    node: box(
      <ProductStock
        reply={reply({ hand: 10_000, moves: [COUNTED] })}
        unit="bao"
        canCount
        onCount={NEVER}
        onReceive={NEVER_IN}
        receiving
        typed="5"
      />,
    ),
  },
  {
    name: 'Goods received, in the history',
    node: box(
      <ProductStock
        reply={reply({
          hand: 15_000,
          moves: [line({ cause: { kind: 'received' }, hand: 5_000, handNow: 15_000 }), COUNTED],
        })}
        unit="bao"
        canCount
        onCount={NEVER}
        onReceive={NEVER_IN}
      />,
    ),
  },
  {
    name: 'The figure moved meanwhile',
    node: box(
      <ProductStock
        reply={reply({ hand: 7_500, moves: [COUNTED] })}
        unit="bao"
        canCount
        onCount={NEVER}
        onReceive={NEVER_IN}
        opened
        typed="12"
        said="moved"
      />,
    ),
  },
  {
    name: 'The count not saved',
    node: box(
      <ProductStock
        reply={reply({ hand: 10_000, moves: [COUNTED] })}
        unit="bao"
        canCount
        onCount={NEVER}
        onReceive={NEVER_IN}
        opened
        typed="12"
        said="failed"
      />,
    ),
  },
  {
    name: 'Being read',
    node: box(
      <ProductStock reply={null} unit="bao" canCount onCount={NEVER} onReceive={NEVER_IN} />,
    ),
  },
  {
    name: 'The read failed',
    node: box(
      <ProductStock reply="failed" unit="bao" canCount onCount={NEVER} onReceive={NEVER_IN} />,
    ),
  },
  {
    name: 'Two figures, on a phone',
    node: box(
      <ProductStock
        reply={reply({
          hand: 10_000,
          held: 3_000,
          holds: HOLDS.slice(0, 1),
          moves: [HELD, COUNTED],
        })}
        unit="bao"
        canCount
        onCount={NEVER}
        onReceive={NEVER_IN}
      />,
    ),
    phone: true as const,
    tall: true as const,
  },
];
