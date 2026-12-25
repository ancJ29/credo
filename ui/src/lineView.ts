import { type FlowColour, flowOfLine, type Line, type Look, sameValue } from '@credo/shared';

/** A step as the company's page draws it: the kind whose path holds it and its key there, and for a delivery's step the order's status that goes with it, where the order takes one. */
export type StepRow = {
  kind: 'order' | 'request';
  key: string;
  order?: string | undefined;
};

/** The one line's parts that hold a delivery step's two looks, by the note's key. */
const PART = {
  waiting: 'given',
  left: 'left',
  delivered: 'delivered',
  cancelled: 'cancelled',
} as const;
type NoteKey = keyof typeof PART;

/** The order's status a delivery step goes with, by the note's key. */
const ORDER_AT = {
  waiting: 'given',
  left: 'left',
  delivered: 'fulfilled',
  cancelled: 'cancelled',
} as const;

/** A company's line as its page draws it: the order's steps, then the delivery's, the cancel last. */
export function lineRows(line: Line): { order: StepRow[]; request: StepRow[] } {
  const ordered = new Set(flowOfLine(line).kinds['order'].statuses.map(({ key }) => key));
  const delivery = (key: NoteKey): StepRow => {
    const order = ORDER_AT[key];
    // the order's end and its cancel are always there; "given" and "left" only where the line makes them
    const takes = order === 'fulfilled' || order === 'cancelled' || ordered.has(order);
    return { kind: 'request', key, order: takes ? order : undefined };
  };
  return {
    order: ['draft', 'confirmed', ...line.steps.map(({ key }) => key)].map((key) => ({
      kind: 'order',
      key,
    })),
    request: [
      delivery('waiting'),
      ...(line.left ? [delivery('left')] : []),
      delivery('delivered'),
      delivery('cancelled'),
    ],
  };
}

/** Where the goods' two moments stand on the line: the step they are held from, and the delivery step at which they leave. */
export function goodsMark(line: Line, { kind, key }: StepRow): 'held' | 'out' | undefined {
  if (!line.stock) return undefined;
  if (kind === 'order') return line.stock.hold === key ? 'held' : undefined;
  return line.stock.out === key ? 'out' : undefined;
}

export type Words = Look['word'];

/** The words the company gave the button of a step, none where its button says credo's words. A delivery's cancel is the order's own "Hủy"; the give's is the order's where it reads one. */
export function actOfRow(line: Line, { kind, key }: StepRow): Words | undefined {
  if (kind === 'order') {
    return key === 'draft' || key === 'confirmed'
      ? line[key]?.act
      : line.steps.find((one) => one.key === key)?.act;
  }
  if (key === 'cancelled') return line.cancelled?.order?.act;
  if (key === 'waiting') return line.given?.order?.act ?? line.given?.note?.act;
  return line[PART[key as NoteKey]]?.note?.act;
}

/** What a sheet changed of a step: only what was typed or picked. `act: null` takes the company's words off the button. */
export type StepChange = { word?: Words; act?: Words | null; colour?: FlowColour };

const changed = (look: Look, { word, act, colour }: StepChange): Look => {
  const { act: was, ...rest } = look;
  const said = act === undefined ? was : (act ?? undefined);
  return {
    ...rest,
    ...(said === undefined ? {} : { act: said }),
    ...(word === undefined ? {} : { word }),
    ...(colour === undefined ? {} : { colour }),
  };
};

/**
 * The line with one step changed. A step the line says nothing of gets its look, its word being the one the page
 * showed (`wordOf`). A delivery step whose order reads the same name is one step: the order's name and colour go
 * with the note's. The stored keys are untouched, so who presses and where the goods move stay.
 */
export function withStep(
  line: Line,
  row: StepRow,
  change: StepChange,
  wordOf: (kind: StepRow['kind'], key: string) => Words,
): Line {
  if (row.kind === 'order') {
    if (row.key === 'draft' || row.key === 'confirmed') {
      const look = line[row.key] ?? { word: wordOf('order', row.key) };
      return { ...line, [row.key]: changed(look, change) };
    }
    return {
      ...line,
      steps: line.steps.map((step) =>
        step.key === row.key ? { ...changed(step, change), key: step.key } : step,
      ),
    };
  }
  const key = row.key as NoteKey;
  const part = PART[key];
  const held: { note?: Look; order?: Look } = line[part] ?? {};
  const note = held.note ?? { word: wordOf('request', key) };
  const { act, ...named } = change;
  // the cancel's button is the order's; every other delivery button is the note's
  const own = key === 'cancelled' ? named : change;
  const same =
    row.order !== undefined && sameValue(wordOf('order', row.order), wordOf('request', key));
  // the order's button follows where it says the same words, and at the give, where it is the one said
  const theirs =
    key === 'cancelled' ||
    (key === 'waiting' && held.order?.act !== undefined) ||
    (held.order?.act !== undefined && sameValue(held.order.act, held.note?.act));
  const order: StepChange = {
    ...(same ? named : {}),
    ...(theirs && act !== undefined ? { act } : {}),
  };
  const next = {
    ...held,
    ...(Object.keys(own).length > 0 ? { note: changed(note, own) } : {}),
    ...(row.order !== undefined && Object.keys(order).length > 0
      ? { order: changed(held.order ?? { word: wordOf('order', row.order) }, order) }
      : {}),
  };
  return { ...line, [part]: next };
}
