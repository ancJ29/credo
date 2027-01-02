import {
  countSteps,
  DEFAULT_LINE,
  type FlowColour,
  type FlowIcon,
  flowOfLine,
  type Language,
  type Line,
  type Look,
  sameValue,
} from '@credo/shared';
import type { TFunction } from 'i18next';
import { DICTIONARIES } from './i18n';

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

/** The company's own words for the count's button in the language read, none where it typed none. */
const ownCountWord = (line: Line, language: Language) => line.countAct?.[language].trim();

/** The words of the count's button, as the order's page and everything that names it says them. */
export const countWord = (line: Line, language: Language, t: TFunction): string =>
  ownCountWord(line, language) || t('orders.count');

/** The words of the press that counts again, by the company's own word where it typed one. */
export const countAgainWord = (line: Line, language: Language, t: TFunction): string => {
  const word = ownCountWord(line, language);
  return word ? t('orders.countAgainOwn', { word }) : t('orders.countAgain');
};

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

/** Credo's own words for the button of a step, said where the company named none. `name`: the step's, which a move to a step of the shop's own says. */
export function credoButton({ kind, key }: StepRow, t: TFunction, name: string): string {
  if (kind === 'request') {
    if (key === 'waiting') return t('orders.confirm');
    if (key === 'delivered') return t('flow.button.request.deliver');
    if (key === 'cancelled') return t('flow.button.order.cancel');
  }
  if (key === 'draft') return t('flow.button.order.reopen');
  if (key === 'confirmed') return t('orders.confirmAlone');
  return t('orders.nextTo', { status: name });
}

/** What a sheet changed of a step: only what was typed or picked. `act: null` takes the company's words off the
 * button. `orderWord` is the order's own name at a delivery step, `null` taken off; `records` whether the shop
 * records that the goods left. */
export type StepChange = {
  word?: Words;
  act?: Words | null;
  colour?: FlowColour;
  /** The step's icon; `null`: none. */
  icon?: FlowIcon | null;
  /** The colour and icon of an order delivered in part, beside its name. */
  partedColour?: FlowColour;
  partedIcon?: FlowIcon | null;
  orderWord?: Words | null;
  records?: boolean;
  /** At "the goods left": whether the driver takes the goods before reporting. */
  first?: boolean;
  /** How the step is gone by ("Cách đi"): beside the path, the one step orders are given from, where what is not
   * delivered goes back. */
  aside?: boolean;
  giveFrom?: boolean;
  rest?: boolean;
  /** Goods are counted at this step. */
  count?: boolean;
  /** The company's own words for the count's button; `null`: credo's. */
  countAct?: Words | null;
  /** At "delivered": the name of an order delivered in part; `null`: none. */
  parted?: Words | null;
};

const changed = (
  look: Look,
  { word, act, colour, icon }: Pick<StepChange, 'word' | 'act' | 'colour' | 'icon'>,
): Look => {
  const { act: was, icon: had, ...rest } = look;
  const said = act === undefined ? was : (act ?? undefined);
  const drawn = icon === undefined ? had : (icon ?? undefined);
  return {
    ...rest,
    ...(drawn === undefined ? {} : { icon: drawn }),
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
  const { orderWord, records, first, aside, giveFrom, rest, count, countAct, ...others } = change;
  const { parted, partedColour, partedIcon, ...typed } = others;
  // the step "the goods left" taken off says nothing else of itself; the give's sheet has the switch too, and stays
  if (records === false && row.key === 'left') return notRecorded(line);
  const changedLine = waysChanged(stepChanged(line, row, typed, wordOf), row, {
    aside,
    giveFrom,
    rest,
    count,
    countAct,
    parted,
    partedColour,
    partedIcon,
  });
  const named =
    orderWord === undefined ? changedLine : ordered(changedLine, row, orderWord, wordOf);
  if (records === false) return notRecorded(named);
  // switched on over somebody who just did so, their step stays
  const saved =
    records === true && !named.left
      ? { ...named, left: structuredClone(DEFAULT_LINE.left) }
      : named;
  return first === undefined ? saved : takenFirst(saved, first);
}

/** The line with whether its driver takes the goods first: said of the step "the goods left", so of no line without it. */
function takenFirst(line: Line, first: boolean): Line {
  // only that step's sheet says it, so the line has the step
  const { first: _was, ...left } = line.left!;
  return { ...line, left: first ? { ...left, first: true } : left };
}

/** The line with what a step's sheet says of how it is gone by. A step made a side step is no longer the one orders
 * are given from, which a side step cannot be. */
function waysChanged(
  line: Line,
  row: StepRow,
  {
    aside,
    giveFrom,
    rest,
    count,
    countAct,
    parted,
    partedColour,
    partedIcon,
  }: Pick<
    StepChange,
    | 'aside'
    | 'giveFrom'
    | 'rest'
    | 'count'
    | 'countAct'
    | 'parted'
    | 'partedColour'
    | 'partedIcon'
  >,
): Line {
  let next = line;
  if (aside !== undefined) {
    next = {
      ...next,
      steps: next.steps.map((step) => {
        if (step.key !== row.key) return step;
        const { aside: _was, ...rest } = step;
        return aside ? { ...rest, aside: true as const } : rest;
      }),
    };
    if (aside && next.giveFrom === row.key) next = without(next, 'giveFrom');
  }
  if (giveFrom !== undefined) {
    next = giveFrom ? { ...next, giveFrom: row.key } : without(next, 'giveFrom');
  }
  if (rest !== undefined) next = rest ? { ...next, rest: row.key } : without(next, 'rest');
  if (count !== undefined) next = count ? { ...next, count: row.key } : without(next, 'count');
  if (countAct !== undefined) {
    next = countAct ? { ...next, countAct } : without(next, 'countAct');
  }
  if (parted !== undefined) {
    next = parted ? { ...next, parted: { ...next.parted, word: parted } } : without(next, 'parted');
  }
  // the colour and icon of a name in part: of no line without one
  if (next.parted && (partedColour !== undefined || partedIcon !== undefined)) {
    const { word, ...look } = next.parted;
    next = {
      ...next,
      parted: { word, ...drawnAs(changed({ ...look, word }, { colour: partedColour, icon: partedIcon })) },
    };
  }
  return stillCounted(next);
}

/** A look's colour and icon, as a name in part stores them beside its word. */
const drawnAs = ({ colour, icon }: Look) => ({
  ...(colour === undefined ? {} : { colour }),
  ...(icon === undefined ? {} : { icon }),
});

/** The line with its count only where its steps still make one: a step moved, removed or made a side step takes the
 * tick with it where the line would be refused, and the count's words go with the tick. */
const stillCounted = (line: Line): Line => {
  if (line.count !== undefined && countSteps(line.steps, line.count)) return line;
  return without(without(line, 'count'), 'countAct');
};

/** The line without one of the things it may say nothing of. */
function without(line: Line, key: 'giveFrom' | 'rest' | 'parted' | 'count' | 'countAct'): Line {
  const next = { ...line };
  delete next[key];
  return next;
}

/** Credo's own name of an order's end, in both languages. */
export const stateWords = (state: 'fulfilled' | 'cancelled'): Words => ({
  vi: DICTIONARIES.vi.orders.state[state],
  en: DICTIONARIES.en.orders.state[state],
});

/** A line that records no leaving: goods that left there leave as the customer has them, in the same save. */
function notRecorded({ left: _left, stock, ...line }: Line): Line {
  return {
    ...line,
    ...(stock ? { stock: stock.out === 'left' ? { ...stock, out: 'delivered' } : stock } : {}),
  };
}

/** The line with the order's own name at a delivery step set, or taken off: the order then keeps its step at
 * the give and at the goods' leaving, and reads credo's word at its end and its cancel. */
function ordered(
  line: Line,
  row: StepRow,
  word: Words | null,
  wordOf: (kind: StepRow['kind'], key: string) => Words,
): Line {
  const key = row.key as NoteKey;
  const part = PART[key];
  const held: { note?: Look; order?: Look } = line[part] ?? {};
  const note = held.note ?? { word: wordOf('request', key) };
  const { order: was, ...rest } = held;
  if (word !== null) {
    const { act: _act, ...look } = note;
    return { ...line, [part]: { ...rest, order: { ...(was ?? look), word } } };
  }
  if (key === 'delivered' || key === 'cancelled') {
    // its button's words stay, under the state's own name
    return {
      ...line,
      [part]: was?.act
        ? { ...rest, order: { word: stateWords(ORDER_AT[key]), act: was.act } }
        : rest,
    };
  }
  // the give's words stay on its button
  const act = was?.act && !note.act ? { note: { ...note, act: was.act } } : {};
  return { ...line, [part]: { ...rest, ...act } };
}

function stepChanged(
  line: Line,
  row: StepRow,
  change: Pick<StepChange, 'word' | 'act' | 'colour' | 'icon'>,
  wordOf: (kind: StepRow['kind'], key: string) => Words,
): Line {
  if (Object.keys(change).length === 0) return line;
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
  const order: Pick<StepChange, 'word' | 'act' | 'colour' | 'icon'> = {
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

/** A key for a step of the shop's own, which nobody reads: none of those `taken` (the line's, those it has had
 * while the page is open, those a list of who may press still names). */
export function newStepKey(taken: ReadonlySet<string>, make: () => string): string {
  let key = `step-${make()}`;
  while (taken.has(key)) key = `step-${make()}`;
  return key;
}

/** The line with a step of the shop's own after its last; before the step orders are given from, where no step of the
 * path follows that one, so that a new step never stands past the give. */
export const withNewStep = (line: Line, step: Line['steps'][number]): Line => {
  const from = line.steps.findIndex(({ key }) => key === line.giveFrom);
  const last = from >= 0 && line.steps.slice(from + 1).every(({ aside }) => aside);
  return stillCounted({
    ...line,
    steps: line.steps.toSpliced(last ? from : line.steps.length, 0, step),
  });
};

/** The line with a step of its own one place up (`-1`) or down (`1`). */
export function movedStep(line: Line, key: string, by: -1 | 1): Line {
  const steps = [...line.steps];
  const at = steps.findIndex((step) => step.key === key);
  const [step] = steps.splice(at, 1);
  steps.splice(at + by, 0, step);
  return stillCounted({ ...line, steps });
}

/** The line without a step of its own; orders are given from no step and what is left goes to none, where it was
 * this one. Where goods were held from it (a removal the page offers only while the
 * company keeps no stock), they are then held from the confirm. */
export const withoutStep = (line: Line, key: string): Line => {
  let next: Line = {
    ...line,
    steps: line.steps.filter((step) => step.key !== key),
    ...(line.stock?.hold === key ? { stock: { ...line.stock, hold: 'confirmed' } } : {}),
  };
  if (next.giveFrom === key) next = without(next, 'giveFrom');
  if (next.rest === key) next = without(next, 'rest');
  return stillCounted(next);
};
