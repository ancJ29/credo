import {
  type Customer,
  type CustomField,
  orderDayOf,
  type OrderDoc,
  type Product,
} from '@credo/shared';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { newId } from '../ids';
import { plainNumberOf, quantityOf } from '../number';
import { boxesOf, followOrder, type Moved } from '../orderFollow';
import { mergeExtra, ownStored, type OwnTexts, ownTextsOf } from '../ownTexts';
import type { PageProps } from '../page';
import { rewritten } from '../pickGrid';
import type { OpenGrid, TypedBoxes, TypedDraft, TypedForm, TypedKey } from '../typedOrders';
import {
  buyerOf,
  choiceOf,
  type CopyStart,
  type FormBoxes,
  keptLines,
  type Lines,
  linesOf,
  noteOf,
  walkInOf,
} from './orderFormState';

/** A device that does not answer within this draws the form, or sends the save, without what it holds. */
const WAIT_MS = 1000;
const within = <T>(work: Promise<T>) =>
  Promise.race([
    work,
    new Promise<undefined>((done) => window.setTimeout(() => done(undefined), WAIT_MS)),
  ]);

/** The address's parameter naming the form a new order is typed in. */
const TYPED = 'typed';

/** One visit of the new order's page: the form the address named as it opened, and the id a form of its own
 * would take. Our own write of that id into the address keeps the visit; any other change of the address's form
 * starts another. `n` keys what is drawn. */
export function useVisit() {
  const [params] = useSearchParams();
  const asked = params.get(TYPED);
  const [visit, setVisit] = useState(() => ({ n: 0, asked, at: asked, fresh: newId() }));
  if (asked !== visit.asked) {
    setVisit(
      asked === visit.fresh || (asked !== null && asked === visit.at)
        ? { ...visit, asked }
        : { n: visit.n + 1, asked, at: asked, fresh: newId() },
    );
  }
  return visit;
}

/** What a new order's form is given where the device keeps what is typed. */
export type TypedHandle = {
  /** What came back, which the form starts from. */
  found: TypedForm | undefined;
  /** What the boxes hold now: written where it `changed` and `differs` from the start, removed where it no longer does. */
  keep: (draft: TypedDraft, changed: boolean, differs: boolean) => void;
  /** The order's id of a press, kept before the call; none lets the id go. */
  pressed: (orderId: string | undefined) => Promise<void>;
  /** The order is saved. */
  done: () => void;
  /** "Hủy": off the device, and offered back on the orders' list. */
  cancel: () => void;
  /** Names the form in the address's own entry; the address's words with the name, to go on with. */
  name: () => URLSearchParams;
};

/** A new order's form on the device: `ready` once what the address named has been read, `id` the id the form is
 * kept and filed under. An id not among this person's is an empty form under an id of its own, so that it never
 * meets an order saved from it before. */
export function useTypedNew(page: PageProps, asked: string | null, fresh: string) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [store] = useState(() => page.typed);
  const [read, setRead] = useState<{ id: string; found: TypedForm | undefined } | null>(() =>
    asked !== null && store ? null : { id: fresh, found: undefined },
  );
  const orderId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (asked === null || !store) return;
    void within(store.read({ form: 'new', id: asked })).then((found) => {
      // An id already pressed stays through every change after it.
      orderId.current = found?.orderId;
      setRead({ id: found ? asked : fresh, found });
    });
  }, [asked, fresh, store]);
  const latest = useRef<TypedDraft | null>(null);
  const over = useRef(false);
  const id = read?.id ?? fresh;
  const key: TypedKey = { form: 'new', id };
  const found = read?.found;
  const write = () => {
    if (!page.typed || over.current || !latest.current) return Promise.resolve();
    return page.typed.write(key, {
      ...latest.current,
      ...(orderId.current === undefined ? {} : { orderId: orderId.current }),
    });
  };
  /** The address names the form from its first change, so that a reload finds it, and from the first stage left, so
   * that a way back finds this visit. Written only where it does not, and never by an answer that comes later: it
   * would call the page back. */
  const name = () => {
    const next = new URLSearchParams(params);
    if (over.current || params.get(TYPED) === id) return next;
    next.set(TYPED, id);
    setParams(next, { replace: true });
    return next;
  };
  const handle: TypedHandle | undefined = store && {
    found,
    keep: (draft, changed, differs) => {
      latest.current = draft;
      if (!changed || over.current) return;
      if (differs) {
        void write();
        name();
      } else {
        // back at the start: nothing of it is to be kept
        void page.typed?.remove(key);
      }
    },
    pressed: async (pressedId) => {
      orderId.current = pressedId;
      if (pressedId === undefined) return void write();
      name();
      await within(write());
    },
    name,
    done: () => {
      over.current = true;
      void page.typed?.remove(key);
    },
    cancel: () => {
      over.current = true;
      // the form hands over its boxes at its first draw, before anything can press "Hủy"
      void page.typed?.discard(key, latest.current!);
      void navigate('/orders', { state: { dropped: id } });
    },
  };
  return { ready: read !== null, id, found, handle };
}

/** An edit of one saved order on the device: what is kept (`kept`), whether it `came` back as the page opened, and
 * `ready` once the device has answered or been waited for. `may` is whoever may edit orders: nobody else reads it. */
export function useTypedEdit(page: PageProps, id: string, may: boolean) {
  const [store] = useState(() => page.typed);
  const [read, setRead] = useState<{
    id: string;
    kept: TypedForm | undefined;
    came: boolean;
  } | null>(null);
  useEffect(() => {
    if (!store || !may) return;
    void within(store.read({ form: 'order', id })).then((found) =>
      setRead({ id, kept: found, came: found !== undefined }),
    );
  }, [store, may, id]);
  const here = may && read?.id === id ? read : null;
  const drop = () => {
    void page.typed?.remove({ form: 'order', id });
    setRead({ id, kept: undefined, came: false });
  };
  return {
    ready: !store || !may || here !== null,
    kept: here?.kept,
    came: here?.came === true,
    drop,
    /** What the open form holds now: written where it `differs` from the order, else let go. */
    keep: store
      ? (draft: TypedDraft, differs: boolean) => {
          if (!differs) return drop();
          void page.typed?.write({ form: 'order', id }, draft);
          setRead((was) => ({ id, came: was?.came === true, kept: { ...draft, at: Date.now() } }));
        }
      : undefined,
  };
}

/** The boxes of a saved order as an edit is kept from them: every own field as its box would show it. */
function typedBoxesOf(doc: OrderDoc, fields: readonly CustomField[], language: string): TypedBoxes {
  const { extra: _stored, ...boxes } = boxesOf(doc);
  return { ...boxes, own: ownTextsOf(language, fields, doc.record.extra) };
}

/** An open edit kept at every change: `drawn` is the version the boxes stand on, none while no form is open. */
export function useKeepEdit({
  keep,
  drawn,
  boxes,
  own,
  addRow,
  grid,
  fields,
  differs,
}: {
  keep: ((draft: TypedDraft, differs: boolean) => void) | undefined;
  drawn: OrderDoc | null;
  boxes: FormBoxes;
  /** The own fields typed, the changed ones alone. */
  own: OwnTexts;
  addRow: TypedForm['addRow'];
  /** The grid open on a product's line. */
  grid?: OpenGrid | undefined;
  fields: readonly CustomField[];
  differs: boolean;
}) {
  const { i18n } = useTranslation();
  const { customerId, walkInOn, buyer, note, orderedOn, deliverOn } = boxes;
  // a quantity that reads as no number is kept as none, its box empty on the way back
  const lines = boxes.lines.map((line) =>
    Number.isNaN(line.quantity) ? { ...line, quantity: 0 } : line,
  );
  const typed = { customerId, walkInOn, buyer, lines, note, orderedOn, deliverOn, own };
  const text = drawn && JSON.stringify([typed, addRow, differs, grid]);
  const last = useRef(text);
  useEffect(() => {
    const was = last.current;
    last.current = text;
    if (!drawn || text === null || was === null || was === text) return;
    keep?.(
      {
        boxes: typed,
        addRow,
        urgent: false,
        ...(grid ? { grid } : {}),
        language: i18n.language,
        from: { v: drawn.v, boxes: typedBoxesOf(drawn, fields, i18n.language) },
      },
      differs,
    );
  });
}

/** A kept edit put over the order as it is now (`followOrder`, from the version it was typed on): the boxes it comes
 * back with, and what changed meanwhile. */
export function restoredEdit(
  found: TypedForm,
  doc: OrderDoc,
  fields: readonly CustomField[],
  language: string,
): { boxes: FormBoxes; changes: Moved[] } {
  const from = found.from!;
  const values = (texts: OwnTexts, typedIn: string) =>
    mergeExtra({}, ownStored(typedIn, fields, texts) as Parameters<typeof mergeExtra>[1]) as Record<
      string,
      unknown
    >;
  const formBoxes = ({ own, orderedOn, ...boxes }: TypedBoxes): FormBoxes => ({
    ...boxes,
    orderedOn: orderedOn ?? from.boxes.orderedOn ?? '',
    extra: values({ ...from.boxes.own, ...own }, found.language),
  });
  const now = boxesOf(doc);
  return followOrder(
    formBoxes(from.boxes),
    { ...now, extra: values(ownTextsOf(language, fields, doc.record.extra), language) },
    formBoxes(found.boxes),
  );
}

/** Whether a kept edit changed nothing but the lines and the note, which is all a confirmed order takes. */
export const linesAndNoteAlone = ({ boxes, from }: TypedForm) => {
  const rest = ({ customerId, walkInOn, buyer, orderedOn, deliverOn }: TypedBoxes) =>
    JSON.stringify([customerId, walkInOn, buyer, orderedOn, deliverOn]);
  return (
    !from ||
    (rest(boxes) === rest(from.boxes) &&
      Object.entries(boxes.own).every(([key, value]) => from.boxes.own[key] === value))
  );
};

/** The add row as it comes back: none where its product's line is picked and its grid is closed, since the quantity
 * box never adds to a picked line. */
export const restoredAddRow = (
  addRow: TypedForm['addRow'],
  lines: Lines,
  grid: OpenGrid | undefined,
) =>
  grid?.productId !== addRow.productId &&
  lines.some((line) => line.productId === addRow.productId && line.cells)
    ? undefined
    : addRow;

/** What a new order's form starts from: what came back from the device, else the copy's original, else the
 * draft's own, else nothing. A customer or a product the lists no longer hold is left out, and said. */
export function useFormStart({
  doc,
  found,
  copy,
  customers,
  products,
  fields,
  productFields,
  judged,
  tomorrow,
}: {
  doc: OrderDoc | null;
  found: TypedForm | undefined;
  copy: CopyStart | undefined;
  customers: Customer[];
  products: Product[];
  fields: readonly CustomField[];
  /** The products' own fields: a kept or copied line's cells come back only where the save would take them. */
  productFields: readonly CustomField[];
  /** The products' fields were read: ones that could not be say nothing against a cell. */
  judged: boolean;
  /** The planned day a new order or a copy opens with, where the company's setting asks for it; '' for none. */
  tomorrow: string;
}) {
  const { i18n } = useTranslation();
  // Read once: the form is the person's from then on.
  const [start] = useState(() => {
    // a saved order keeps the customer and the lines it holds, listed or not
    const listed = (id: string) =>
      customers.some((one) => one.id === id) || (!!doc && id === choiceOf(doc.record.customer));
    const sold = (id: string) =>
      products.some((one) => one.id === id) ||
      !!doc?.record.lines.some((line) => line.productId === id);
    const restored = doc && found?.from ? restoredEdit(found, doc, fields, i18n.language) : null;
    const boxes = restored
      ? {
          ...restored.boxes,
          // a box left empty on a correction, the order now a draft whose form has no box a line: the line keeps
          // the order's own quantity, and one the order does not hold counts as one, as the add row's empty box does
          lines: restored.boxes.lines.map((line) =>
            line.quantity > 0
              ? line
              : {
                  ...line,
                  quantity:
                    linesOf(doc).find((one) => one.productId === line.productId)?.quantity ?? 1,
                },
          ),
          own: found!.boxes.own,
        }
      : found?.boxes;
    const source = boxes ?? copy;
    const customerId = source?.customerId ?? '';
    const walkInOn = boxes ? boxes.walkInOn : copy ? copy.walkIn !== undefined : false;
    const held = source?.lines.filter((line) => sold(line.productId)) ?? linesOf(doc);
    const lines = judged ? keptLines(held, productFields, doc) : held;
    const grid =
      found?.grid && sold(found.grid.productId)
        ? {
            productId: found.grid.productId,
            texts: rewritten(found.grid.texts, found.language, i18n.language),
          }
        : undefined;
    const addRow = found && restoredAddRow(found.addRow, lines, grid);
    const typed = quantityOf(addRow?.quantityText ?? '', found?.language ?? i18n.language);
    return {
      customerId: source ? (listed(customerId) ? customerId : '') : choiceOf(doc?.record.customer),
      walkInOn: source ? walkInOn : walkInOf(doc?.record.customer),
      buyer: boxes?.buyer ?? copy?.walkIn ?? buyerOf(doc?.record.customer),
      lines,
      note: boxes?.note ?? noteOf(doc),
      /** The order's own day as chosen; none while nobody chose one. */
      orderedPick: boxes ? boxes.orderedOn : doc ? orderDayOf(doc.record) : null,
      // what was kept or saved stands, an emptied day too
      deliverOn: boxes?.deliverOn ?? (doc ? (doc.record.deliverOn ?? '') : tomorrow),
      /** The day the app filled by itself: not typed work. */
      filledDay: tomorrow,
      urgent: found?.urgent ?? false,
      own: found && { texts: found.boxes.own, language: found.language },
      grid,
      productId: addRow && sold(addRow.productId) ? addRow.productId : '',
      productText:
        addRow && (addRow.productId === '' || sold(addRow.productId)) ? addRow.productText : '',
      // Written the way the language shown writes it.
      quantityText:
        typed.kind === 'quantity'
          ? plainNumberOf(typed.value, i18n.language)
          : (addRow?.quantityText ?? ''),
      from: copy?.from ?? found?.copy,
      /** What changed while a kept edit was away. */
      changes: restored?.changes ?? [],
      /** The lines left out. */
      left: (source?.lines.length ?? lines.length) - lines.length,
      customerGone:
        !source || walkInOn || customerId === '' || listed(customerId)
          ? null
          : boxes
            ? ('typed' as const)
            : ('copy' as const),
    };
  });
  return start;
}

/** Whether nothing is typed; a planned day left as the app filled it (`filledDay`) is not typed. */
const isBlank = ({ boxes, addRow, urgent }: Omit<TypedDraft, 'language'>, filledDay: string) =>
  boxes.customerId === '' &&
  !boxes.walkInOn &&
  [boxes.buyer.name, boxes.buyer.phone, boxes.buyer.address, boxes.buyer.mapUrl].every(
    (text) => text === '',
  ) &&
  boxes.lines.length === 0 &&
  boxes.note === '' &&
  boxes.orderedOn === null &&
  (boxes.deliverOn === '' || boxes.deliverOn === filledDay) &&
  Object.keys(boxes.own).length === 0 &&
  Object.values(addRow).every((text) => text === '') &&
  !urgent;

/** Keeps a new order's boxes on the device at every change; true where they differ from the start. */
export function useKeepTyped(
  typed: TypedHandle | undefined,
  boxes: FormBoxes,
  addRow: TypedForm['addRow'],
  more: {
    /** The order's day as chosen, none while untouched. */
    orderedPick: string | null;
    /** The planned day the form filled by itself, '' for none. */
    filledDay: string;
    own: OwnTexts;
    urgent: boolean;
    copy: CopyStart['from'] | undefined;
    grid?: OpenGrid | undefined;
  },
): boolean {
  const { i18n } = useTranslation();
  const { customerId, walkInOn, buyer, lines, note, deliverOn } = boxes;
  const { orderedPick: orderedOn, filledDay, own, urgent, copy, grid } = more;
  const draft: TypedDraft = {
    boxes: { customerId, walkInOn, buyer, lines, note, orderedOn, deliverOn, own },
    addRow,
    urgent,
    language: i18n.language,
    ...(copy ? { copy } : {}),
    ...(grid ? { grid } : {}),
  };
  const text = JSON.stringify({ boxes: draft.boxes, addRow, urgent, grid });
  const [first] = useState(text);
  const last = useRef(first);
  const differs = typed?.found ? copy !== undefined || !isBlank(draft, filledDay) : text !== first;
  useEffect(() => {
    const changed = text !== last.current;
    last.current = text;
    typed?.keep(draft, changed, differs);
  });
  return differs;
}
