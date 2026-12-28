import { describe, expect, it } from 'vitest';
import { flowKey, run, statusOf } from './flow';
import {
  checkFlow,
  type FlowConfig,
  type FlowRecord,
  type GoodsWord,
  statusStages,
} from './flow-config';
import { type GoodsChange, goodsAt } from './flow-goods';
import { FLOW_KINDS } from './kinds';
import {
  type AskedLine,
  deliveredOf,
  isWhole,
  type Order,
  type OrderLine,
  partOf,
  partOfLink,
  restOf,
  splitRest,
  withoutRest,
  withPart,
} from './orders';
import type { PickCell } from './picks';
import { type Stock, stockAfter } from './stock';

/** A small seeded generator, so a counterexample is the same every run. */
function generator(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    chance: (p: number) => next() < p,
    pick: <T>(of: T[]) => of[Math.floor(next() * of.length)],
  };
}
type Random = ReturnType<typeof generator>;

const word = (key: string) => ({ vi: key, en: key });

/** A random config over the two kinds that passes the check: statuses inside the stages where work goes
 * on, the rules the table allows (a rule into the stage the order stands in gets the moves it needs). */
function configOf(random: Random): FlowConfig {
  const stages = { order: ['draft', 'confirmed'], request: ['waiting'] };
  const statuses = {
    order: [] as FlowConfig['kinds'][string]['statuses'],
    request: [] as FlowConfig['kinds'][string]['statuses'],
  };
  const moves: Record<string, [string, string][]> = { order: [], request: [] };
  const keysIn = (kind: 'order' | 'request', stage: string) => [
    stage,
    ...statuses[kind].filter((one) => one.stage === stage).map(({ key }) => key),
  ];
  for (const kind of ['order', 'request'] as const) {
    for (const stage of stages[kind]) {
      for (let at = 0; at < (random.chance(0.6) ? random.pick([1, 2]) : 0); at += 1) {
        const key = `${stage}-${at}`;
        statuses[kind].push({ key, stage, word: word(key) });
        moves[kind].push([stage, key]);
      }
      for (const from of keysIn(kind, stage)) {
        for (const to of keysIn(kind, stage)) {
          if (
            from !== to &&
            random.chance(0.5) &&
            !moves[kind].some(([f, t]) => f === from && t === to)
          ) {
            moves[kind].push([from, to]);
          }
        }
      }
    }
  }
  const orderKeys = [...keysIn('order', 'confirmed')];
  const rules: FlowConfig['rules'] = [
    {
      key: 'r-delivered',
      when: { kind: 'request', status: 'delivered' },
      then: { link: 'order', status: 'fulfilled' },
    },
  ];
  const into = (target: string) => {
    for (const from of orderKeys) {
      if (from !== target && !moves.order.some(([f, t]) => f === from && t === target))
        moves.order.push([from, target]);
    }
  };
  for (const from of ['cancelled', ...keysIn('request', 'waiting')]) {
    if (random.chance(0.6)) {
      const target = random.pick(orderKeys);
      into(target);
      rules.push({
        key: `r-${from}`,
        when: { kind: 'request', status: from },
        then: { link: 'order', status: target },
      });
    }
  }
  if (random.chance(0.5)) {
    // the other way: an order under way puts its delivery under way
    const target = random.pick(keysIn('request', 'waiting'));
    for (const from of keysIn('request', 'waiting')) {
      if (from !== target && !moves.request.some(([f, t]) => f === from && t === target))
        moves.request.push([from, target]);
    }
    rules.push({
      key: 'r-push',
      when: { kind: 'order', status: random.pick(orderKeys) },
      then: { link: 'request', status: target },
    });
  }
  // a table for the goods: a word at each status of the stage that holds them, the finished one out
  const goods: Record<string, GoodsWord> | undefined = random.chance(0.7)
    ? {
        ...Object.fromEntries(
          orderKeys.map((key): [string, GoodsWord] => [
            key,
            random.pick<GoodsWord>(['free', 'held', 'out']),
          ]),
        ),
        fulfilled: 'out',
      }
    : undefined;
  const config = {
    kinds: {
      order: { statuses: statuses.order, moves: moves.order, ...(goods ? { goods } : {}) },
      request: { statuses: statuses.request, moves: moves.request },
    },
    rules,
  };
  // a push the other rules answer is a loop: the check says so, and the push goes
  const checked = checkFlow(FLOW_KINDS, config);
  return 'problem' in checked && checked.problem === 'loop'
    ? { ...config, rules: rules.filter(({ key }) => key !== 'r-push') }
    : config;
}

const PRODUCTS = ['P1', 'P2', 'P3'];
const COUNT = 100_000;
/** A draft of one to three lines, each of its own product and a quantity in thousandths. */
const draftOf = (id: string, random: Random): FlowRecord => ({
  id,
  state: 'draft',
  request: null,
  lines: PRODUCTS.filter(() => random.chance(0.6))
    .concat(random.pick(PRODUCTS))
    .filter((product, at, all) => all.indexOf(product) === at)
    .map((productId) => ({ productId, quantity: random.pick([1, 2, 3, 0.5, 0.125, 7.25]) })),
});

type World = Map<string, { kind: string; record: FlowRecord }>;
const DAY = '2026-12-01';

/** The buttons, stood in by the test: each press a person may make now, with the record as the button leaves it. */
function presses(world: World, config: FlowConfig, random: Random, serial: { n: number }) {
  const all = [...world.values()];
  const orders = all.filter(({ kind }) => kind === 'order').map(({ record }) => record);
  const deliveries = all.filter(({ kind }) => kind === 'request').map(({ record }) => record);
  const made = (order: FlowRecord, confirming: boolean) => {
    serial.n += 1;
    const id = `D${serial.n}`;
    // a delivery carries the whole rest of its order, or now and then half of a line of it (a part)
    const rest = restOf(order as unknown as Order);
    const lines = random.chance(0.3)
      ? [{ ...rest[0], quantity: Math.floor(thousandths(rest[0].quantity) / 2) / 1000 }].filter(
          (one) => one.quantity > 0,
        )
      : rest;
    // the status the order stands at as it is given, and the part where it is less than the rest
    const from = confirming ? 'confirmed' : statusOf(FLOW_KINDS, config, 'order', order);
    const whole = lines.length === 0 || lines === rest;
    return {
      link: {
        id,
        day: DAY,
        ...(from === 'confirmed' ? {} : { from }),
        ...(whole
          ? {}
          : { part: lines.map(({ productId, quantity }) => ({ productId, quantity })) }),
      },
      made: [
        {
          kind: 'request',
          record: {
            id,
            number: `GH-${String(serial.n).padStart(5, '0')}`,
            state: 'waiting',
            order: { id: order.id },
            day: DAY,
            lines: lines.length > 0 ? lines : rest,
          },
        },
      ],
    };
  };
  const options: (() => Parameters<typeof run>[3][number])[] = [];
  for (const order of orders) {
    const link = order.request as { id: string } | null;
    const delivered = link && world.get(flowKey('request', link.id))?.record.state === 'delivered';
    if (order.state === 'draft' || (order.state === 'confirmed' && link === null)) {
      options.push(() => {
        const { link: made_, made: records } = made(order, order.state === 'draft');
        // a give takes the goods as they stand: it clears what was asked back
        const { returning: _returning, ...rest } = order;
        return {
          kind: 'order',
          id: order.id,
          button: order.state === 'draft' ? 'confirm' : 'send',
          next: { ...rest, request: made_ },
          made: records,
        };
      });
    }
    if ((order.state === 'draft' || order.state === 'confirmed') && !delivered) {
      options.push(() => ({
        kind: 'order',
        id: order.id,
        button: 'cancel',
        next: { ...order, request: null },
      }));
    }
    // goods asked back are received back
    if (order.returning === true) {
      options.push(() => ({
        kind: 'order',
        id: order.id,
        touch: (({ returning: _returning, ...rest }) => rest)(order),
      }));
    }
    const from = statusOf(FLOW_KINDS, config, 'order', order);
    // goods changed: the order goes back to its stage's own status, to be packed again
    if (order.state === 'confirmed' && from !== 'confirmed') {
      options.push(() => ({
        kind: 'order',
        id: order.id,
        touch: order,
        to: { status: 'confirmed', rule: 'repack-on-correct' },
      }));
    }
    for (const [f, to] of config.kinds.order.moves) {
      if (f === from) options.push(() => ({ kind: 'order', id: order.id, move: to }));
    }
  }
  for (const delivery of deliveries.filter(({ state }) => state === 'waiting')) {
    options.push(() => ({ kind: 'request', id: delivery.id, button: 'deliver', next: delivery }));
    options.push(() => ({ kind: 'request', id: delivery.id, button: 'cancel', next: delivery }));
    const from = statusOf(FLOW_KINDS, config, 'request', delivery);
    for (const [f, to] of config.kinds.request.moves) {
      if (f === from) options.push(() => ({ kind: 'request', id: delivery.id, move: to }));
    }
  }
  return options.length === 0 ? undefined : random.pick(options)();
}

/** What holds today, after every press. */
function problemsOf(world: World, config: FlowConfig): string[] {
  const found: string[] = [];
  const get = (kind: string, id: string) => world.get(flowKey(kind, id))?.record;
  for (const { kind, record } of world.values()) {
    const own = statusOf(FLOW_KINDS, config, kind, record);
    // a status a changed config no longer holds is stale, and settles at the record's next press
    const held =
      record.status === undefined
        ? undefined
        : statusStages(FLOW_KINDS, config, kind).get(record.status);
    if (held !== undefined && record.status !== own)
      found.push(`${kind}/${record.id} holds a status that is not its stage's`);
    if (kind === 'order') {
      const link = record.request as { id: string } | null;
      const delivery = link && get('request', link.id);
      if (record.state === 'fulfilled' && delivery?.state !== 'delivered')
        found.push(`${record.id} fulfilled without a delivered delivery`);
      if (delivery?.state === 'delivered' && record.state !== 'fulfilled')
        found.push(`${record.id} not fulfilled though delivered`);
      if (
        link &&
        !['waiting', 'delivered'].includes(delivery?.state ?? '') &&
        record.state !== 'cancelled'
      )
        found.push(`${record.id} names a delivery that is gone`);
      if (record.state === 'cancelled' && delivery?.state === 'waiting')
        found.push(`${record.id} cancelled with a waiting delivery`);
      // an order is fulfilled exactly when its parts add up
      const parts = [...world.values()].filter(
        (one) =>
          one.kind === 'request' &&
          one.record.state === 'delivered' &&
          (one.record.order as { id: string }).id === record.id,
      );
      const whole = isWhole({
        lines: record.lines,
        delivered: parts.map((one) => ({ lines: one.record.lines })),
      } as unknown as Order);
      if (whole !== (record.state === 'fulfilled'))
        found.push(`${record.id} ${record.state} though its parts ${whole ? 'add up' : 'do not'}`);
    } else if (record.state !== 'cancelled') {
      const order = get('order', (record.order as { id: string }).id);
      const named = (order?.request as { id: string } | null)?.id === record.id;
      // a part delivered is kept by its order, whatever became of the order
      const part =
        record.state === 'delivered' &&
        ((order as unknown as Order | undefined)?.delivered ?? []).some(
          ({ id }) => id === record.id,
        );
      if (part) continue;
      if (!named || !['confirmed', 'fulfilled'].includes(order?.state ?? ''))
        found.push(`${record.id} is not its order's`);
    }
  }
  return found;
}

type Figures = Record<string, { hand: number; held: number }>;
const thousandths = (quantity: number) => Math.round(quantity * 1000);

/** Where an order's goods are, as its own fields say it: what is on its way or whole at its word, what is held back at the
 * word of its rest, what left for good out. */
function placesOf(record: FlowRecord) {
  const order = record as unknown as Order;
  const { onTheWay, heldBack } = splitRest(order);
  return [
    { lines: onTheWay, word: record.goods },
    { lines: heldBack, word: record.restGoods },
    {
      lines: ((record.goodsOut ?? []) as { item: string; quantity: number }[]).map(
        ({ item, quantity }) => ({ productId: item, quantity }),
      ),
      word: 'out',
    },
  ];
}

/** The two figures worked out from the orders alone: the counts, less what is out, and what is held. */
function figuresOf(world: World): Figures {
  const found: Figures = Object.fromEntries(PRODUCTS.map((one) => [one, { hand: COUNT, held: 0 }]));
  for (const { kind, record } of world.values()) {
    if (kind !== 'order') continue;
    for (const { lines, word } of placesOf(record)) {
      for (const { productId, quantity } of lines) {
        if (word === 'out') found[productId].hand -= thousandths(quantity);
        if (word === 'held') found[productId].held += thousandths(quantity);
      }
    }
  }
  return found;
}

/** What holds of the goods after every press: no draft or cancelled order has a word, no finished one holds,
 * every order a press wrote has the word its status gives (or, with no table, keeps one that is out), and
 * each difference names an order that is there. */
function goodsProblems(
  world: World,
  config: FlowConfig,
  written: FlowRecord[],
  changes: GoodsChange[],
) {
  const found: string[] = [];
  for (const { kind, record } of world.values()) {
    if (kind !== 'order') continue;
    // goods asked back are out, whole, and stay out whatever the status says
    if (record.returning !== undefined && record.returning !== true)
      found.push(`${record.id} returns, but not as true`);
    if (record.returning === true && (record.goods !== 'out' || record.restGoods !== undefined))
      found.push(`${record.id} is returning with its goods not all out`);
    if (
      ['draft', 'cancelled'].includes(record.state) &&
      record.goods !== undefined &&
      record.returning !== true
    )
      found.push(`${record.id} is ${record.state} and has a word`);
    if (
      record.state === 'fulfilled' &&
      record.returning !== true &&
      (record.goods === 'held' || record.restGoods !== undefined)
    )
      found.push(`${record.id} is done and holds`);
    if (record.state !== 'confirmed' && record.restGoods !== undefined)
      found.push(`${record.id} is ${record.state} and holds a rest`);
    if (record.goods !== undefined && !['held', 'out'].includes(record.goods as string))
      found.push(`${record.id} has a word that is none`);
  }
  for (const record of written) {
    const status = statusOf(FLOW_KINDS, config, 'order', record);
    const word = config.kinds.order.goods
      ? goodsAt(FLOW_KINDS, config, 'order', status)
      : record.goods === 'out'
        ? 'out'
        : 'free';
    if (record.returning === true) continue;
    if ((record.goods ?? 'free') !== word)
      found.push(`${record.id} holds ${String(record.goods)}, not ${word}`);
    // a company that keeps stock counts every part delivered as out, and a record that holds a rest has a word for it
    if (config.kinds.order.goods) {
      const out = deliveredOf(record as unknown as Order);
      const counted = (record.goodsOut ?? []) as { item: string; quantity: number }[];
      if (
        JSON.stringify(counted.map((one) => [one.item, one.quantity])) !==
        JSON.stringify(out.map((one) => [one.productId, one.quantity]))
      )
        found.push(
          `${record.id} counts ${JSON.stringify(counted)} out, not ${JSON.stringify(out)}`,
        );
    }
  }
  for (const { kind, id, items } of changes) {
    if (kind !== 'order' || !world.has(flowKey(kind, id)))
      found.push(`a change names ${kind}/${id}`);
    if (items.length === 0) found.push(`a change of ${id} says nothing`);
  }
  return found;
}

describe('the flow engine under random configs and presses', () => {
  it("own-statuses#14 and own-stock#S12: keeps what holds today and of the goods after every press, over configs and tables that change between presses, and refuses no person's press for a rule", () => {
    const random = generator(20261216);
    let pressed = 0;
    for (let at = 0; at < 300; at += 1) {
      let config = configOf(random);
      const checked = checkFlow(FLOW_KINDS, config);
      expect('flow' in checked, JSON.stringify(checked)).toBe(true);
      const world: World = new Map(
        [1, 2, 3, 4].map((n) => [
          flowKey('order', `O${n}`),
          { kind: 'order', record: draftOf(`O${n}`, random) },
        ]),
      );
      const serial = { n: 0 };
      // the figures as the changes fold them, from the counts
      const folded: Figures = Object.fromEntries(
        PRODUCTS.map((one) => [one, { hand: COUNT, held: 0 }]),
      );
      // the product records as `stockAfter` keeps them, with the orders' holds
      let records: Stock[] = [];
      for (let step = 0; step < 40; step += 1) {
        // the company changes its settings between presses, the table too
        if (random.chance(0.1)) config = configOf(random);
        const press = presses(world, config, random, serial);
        if (!press) {
          // everything is finished: a new order is drafted
          serial.n += 1;
          world.set(flowKey('order', `O${serial.n + 10}`), {
            kind: 'order',
            record: draftOf(`O${serial.n + 10}`, random),
          });
          pressed += 1;
          continue;
        }
        const before = new Map(world);
        const result = run(FLOW_KINDS, config, world, [press]);
        expect(result, JSON.stringify({ config, press })).toHaveProperty('writes');
        if ('refused' in result) throw new Error('refused');
        for (const { kind, record } of result.writes)
          world.set(flowKey(kind, record.id), { kind, record });
        pressed += 1;
        const label = JSON.stringify({ config, press });
        expect(problemsOf(world, config), label).toEqual([]);
        for (const { items } of result.goods) {
          for (const { item, hand, held } of items) {
            folded[item] = { hand: folded[item].hand + hand, held: folded[item].held + held };
          }
        }
        const after = stockAfter(
          records,
          result.goods.flatMap(({ id, items: made }) =>
            made.map(({ item, hand, held }) => ({
              product: item,
              hand,
              held,
              order: { id, number: id },
            })),
          ),
        ).stock;
        records = [...records.filter(({ id }) => !after.some((one) => one.id === id)), ...after];
        // each product's held is the sum of its holds; each hold is a holding order's own part
        for (const { id: product, held, holds = [] } of records) {
          expect(held, label).toBe(holds.reduce((sum, one) => sum + one.held, 0));
          for (const one of holds) {
            const order = world.get(flowKey('order', one.id))!.record;
            expect(
              placesOf(order)
                .filter(({ word }) => word === 'held')
                .flatMap(({ lines }) => lines)
                .filter((line) => line.productId === product)
                .reduce((sum, line) => sum + thousandths(line.quantity), 0),
              label,
            ).toBe(one.held);
          }
        }
        const written = result.writes
          .filter(({ kind }) => kind === 'order')
          .map(({ record }) => record);
        // goods are asked back only where all that is left was out: no part on its way, no rest held at a word
        for (const record of written) {
          const was = before.get(flowKey('order', record.id))?.record;
          if (record.returning === true && was?.returning !== true) {
            expect(was?.goods, label).toBe('out');
            expect(was?.restGoods, label).toBeUndefined();
            expect((was as unknown as Order).request?.part, label).toBeUndefined();
          }
        }
        expect(goodsProblems(world, config, written, result.goods), label).toEqual([]);
        // held is never below zero and equals the orders that hold; hand is the counts less the orders that are out
        expect(folded, label).toEqual(figuresOf(world));
        for (const { held, hand } of Object.values(folded)) {
          expect(held, label).toBeGreaterThanOrEqual(0);
          expect(hand, label).toBeLessThanOrEqual(COUNT);
        }
        // the same press twice takes nothing twice: asked again of the world it left, it is refused or changes no figure
        const again = run(FLOW_KINDS, config, world, [press]);
        if ('writes' in again) {
          expect(
            again.goods.flatMap(({ items }) => items),
            label,
          ).toEqual([]);
        }
      }
    }
    expect(pressed).toBe(300 * 40);
  }, 30_000);
});

describe('an order of picked lines delivered in random parts', () => {
  const PRODUCTS_PICKED = ['A', 'B', 'C'];
  const figure = (random: Random) => random.pick([0.5, 1, 2, 2.5, 5, 10]);
  const figuresBy = (cells: readonly PickCell[]) => {
    const found = new Map<string, number>();
    for (const { of, quantity } of cells) {
      const key = `${of['size']} ${of['colour']}`;
      found.set(key, (found.get(key) ?? 0) + Math.round(quantity * 1000));
    }
    return Object.fromEntries([...found].sort());
  };
  const sumOf = (cells: readonly PickCell[]) =>
    cells.reduce((sum, cell) => sum + Math.round(cell.quantity * 1000), 0) / 1000;
  const lineOf = (productId: string, random: Random): OrderLine => {
    const cells = ['M', 'L', 'XL']
      .flatMap((size) => ['black', 'white'].map((colour) => ({ of: { size, colour } })))
      .filter(() => random.chance(0.5))
      .map(({ of }) => ({ of, quantity: figure(random) }));
    // a line with nothing picked stands beside the picked ones
    const quantity = cells.length > 0 ? sumOf(cells) : figure(random);
    return {
      productId,
      code: productId,
      name: productId,
      unit: 'cái',
      price: 1000,
      quantity,
      amount: quantity * 1000,
      ...(cells.length > 0 ? { picks: { fields: [], cells } } : {}),
    };
  };
  /** A part asked of the rest: some lines, some of their cells, each some of what is left. */
  const askedOf = (rest: readonly OrderLine[], random: Random): AskedLine[] =>
    rest.flatMap(({ productId, quantity, picks }) => {
      if (random.chance(0.3)) return [];
      if (random.chance(0.3)) return [{ productId, quantity }];
      if (!picks) return [{ productId, quantity: Math.min(quantity, figure(random)) }];
      const cells = picks.cells
        .filter(() => random.chance(0.6))
        .map((cell) => ({ ...cell, quantity: Math.min(cell.quantity, figure(random)) }));
      return cells.length > 0 ? [{ productId, quantity: sumOf(cells), cells }] : [];
    });

  it('adds the cells of the parts and of the rest up to the line’s, none under zero, the product’s sum as before, and cancelling the rest keeps the cells delivered', () => {
    const random = generator(20261228);
    let parts = 0;
    let picked = 0;
    for (let at = 0; at < 300; at += 1) {
      const lines = PRODUCTS_PICKED.map((id) => lineOf(id, random));
      let order = { state: 'confirmed', lines, request: null } as unknown as Order;
      for (let step = 0; step < 6 && !isWhole(order); step += 1) {
        const rest = restOf(order);
        const asked = random.chance(0.1) ? undefined : askedOf(rest, random);
        const given = partOf(order, asked);
        if (asked?.length === 0) {
          expect(given).toBeNull();
          continue;
        }
        const label = JSON.stringify({ order, asked });
        expect(given, label).not.toBeNull();
        // an order given whole keeps the link it always had
        if (asked === undefined) expect(partOfLink(order, given!)).toEqual({});
        // one more than a cell's rest is refused
        const over = asked?.find((one) => one.cells);
        if (over?.cells) {
          const [first, ...others] = over.cells;
          const left = rest
            .find((line) => line.productId === over.productId)!
            .picks!.cells.find((cell) => JSON.stringify(cell.of) === JSON.stringify(first.of))!;
          const cells = [{ ...first, quantity: left.quantity + 1 }, ...others];
          expect(partOf(order, [{ ...over, quantity: sumOf(cells), cells }]), label).toBeNull();
        }
        order = withPart(order, {
          id: `D${step}`,
          number: `${step}`,
          day: '2026-12-28',
          lines: given!,
        });
        parts += 1;
        for (const line of order.lines) {
          const taken = order.delivered!.flatMap((part) =>
            part.lines.filter((one) => one.productId === line.productId),
          );
          const left = restOf(order).find((one) => one.productId === line.productId);
          const all = [...taken, ...(left ? [left] : [])];
          expect(
            all.reduce((sum, one) => sum + Math.round(one.quantity * 1000), 0),
            label,
          ).toBe(Math.round(line.quantity * 1000));
          if (!line.picks) continue;
          picked += 1;
          for (const one of all) expect(sumOf(one.picks!.cells), label).toBe(one.quantity);
          expect(figuresBy(all.flatMap((one) => one.picks!.cells)), label).toEqual(
            figuresBy(line.picks.cells),
          );
        }
        if (isWhole(order)) continue;
        for (const line of withoutRest(order).lines) {
          const delivered = order.delivered!.flatMap((part) =>
            part.lines.filter((one) => one.productId === line.productId),
          );
          expect(figuresBy(line.picks?.cells ?? []), label).toEqual(
            figuresBy(delivered.flatMap((one) => one.picks?.cells ?? [])),
          );
        }
        // stock is by product: what was delivered of each is the sum of its parts
        for (const { productId, quantity } of deliveredOf(order)) {
          const left = restOf(order).find((one) => one.productId === productId)?.quantity ?? 0;
          const line = order.lines.find((one) => one.productId === productId)!;
          expect(Math.round((quantity + left) * 1000)).toBe(Math.round(line.quantity * 1000));
        }
      }
    }
    expect(parts).toBeGreaterThan(600);
    expect(picked).toBeGreaterThan(1000);
  });
});
