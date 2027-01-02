import {
  type Customer,
  type Language,
  type CustomField,
  orderDayOf,
  type OrderDoc,
  type Product,
} from '@credo/shared';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  NavigationType,
  useLocation,
  useNavigate,
  useNavigationType,
  useSearchParams,
} from 'react-router';
import { firstEntry } from '../historyPlace';
import { newId } from '../ids';
import { plainNumberOf, quantityOf } from '../number';
import type { OwnTexts } from '../ownTexts';
import type { PageProps } from '../page';
import { rewritten } from '../pickGrid';
import type { OpenGrid, TypedDraft, TypedForm, TypedKey } from '../typedOrders';
import {
  buyerOf,
  choiceOf,
  type CopyStart,
  type FormBoxes,
  keptLines,
  linesOf,
  messageOf,
  noteOf,
  walkInOf,
} from './orderFormState';
import { adopted, takesPicks } from './useLinePicks';
import { restoredAddRow, restoredEdit, typedBoxesOf } from './keptEdit';
import { boxesEmpty, typedOf } from './orderBoxes';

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

/** Whether the address names a form whose order is saved, which is never drawn again: a way back walks on past
 * each of its entries to where the person came from, any other way in leads to the orders' list. `opened` is said
 * as the saved order's page is asked for: a way back made before that page is drawn lands on the form still on the
 * screen, which then walks on the same way. */
export function useSpentForm(page: PageProps, asked: string | null) {
  const [spent] = useState(() => asked !== null && page.typed?.wasSaved(asked) === true);
  const navigate = useNavigate();
  const how = useNavigationType();
  const { key } = useLocation();
  /** The entry already left, so that it is left once. */
  const left = useRef<string | null>(null);
  const gone = useRef(false);
  useEffect(() => {
    if (!(spent || (gone.current && how === NavigationType.Pop)) || left.current === key) return;
    left.current = key;
    if (how === NavigationType.Pop && !firstEntry(key)) void navigate(-1);
    else void navigate('/orders', { replace: true });
  }, [spent, how, key, navigate]);
  const opened = () => {
    gone.current = true;
  };
  return { spent, opened };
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
      void page.typed?.finish(key);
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
  // a quantity that reads as no number is kept as none, its box empty on the way back
  const lines = boxes.lines.map((line) =>
    Number.isNaN(line.quantity) ? { ...line, quantity: 0 } : line,
  );
  const typed = typedOf({ ...boxes, lines }, boxes.orderedOn, own);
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
          lines: restored.boxes.lines.map((line) => {
            if (line.quantity > 0) return line;
            const saved = linesOf(doc).find((one) => one.productId === line.productId);
            // a line picked by size and colour stays at none: its quantity without its cells is of no size
            if (saved?.cells) return line;
            // a card with nothing chosen holds none; a box left empty counts as one
            const none = takesPicks(line.productId, products, productFields) ? 0 : 1;
            return { ...line, quantity: saved?.quantity ?? none };
          }),
          own: found!.boxes.own,
        }
      : found?.boxes;
    const source = boxes ?? copy;
    const customerId = source?.customerId ?? '';
    const walkInOn = boxes ? boxes.walkInOn : copy ? copy.walkIn !== undefined : false;
    const held = source?.lines.filter((line) => sold(line.productId)) ?? linesOf(doc);
    const stored = judged ? keptLines(held, productFields, doc) : held;
    const open =
      found?.grid && sold(found.grid.productId)
        ? {
            productId: found.grid.productId,
            texts: rewritten(found.grid.texts, found.language, i18n.language),
          }
        : undefined;
    const table = {
      products,
      fields: productFields,
      drawn: doc,
      language: i18n.language as Language,
    };
    const { lines, grid } = judged ? adopted(stored, open, table) : { lines: stored, grid: open };
    const addRow = found && restoredAddRow(found.addRow, lines, grid);
    const typed = quantityOf(addRow?.quantityText ?? '', found?.language ?? i18n.language);
    return {
      customerId: source ? (listed(customerId) ? customerId : '') : choiceOf(doc?.record.customer),
      walkInOn: source ? walkInOn : walkInOf(doc?.record.customer),
      buyer: boxes?.buyer ?? copy?.walkIn ?? buyerOf(doc?.record.customer),
      lines,
      note: boxes?.note ?? copy?.note?.text ?? noteOf(doc),
      /** A copy's note nobody has typed over, from the original or as kept. */
      carried: copy?.note ?? found?.copy?.note,
      // a form kept before these were stored holds neither: empty
      message: (boxes ?? copy ?? messageOf(doc)).message ?? '',
      photos: (boxes ?? messageOf(doc)).photos ?? [],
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
      /** Said on the copy's first visit alone: the original is not read again. */
      photosLeft: copy?.photosLeft === true,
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
  boxesEmpty(boxes, filledDay) && Object.values(addRow).every((text) => text === '') && !urgent;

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
    copy: TypedForm['copy'];
    grid?: OpenGrid | undefined;
  },
): boolean {
  const { i18n } = useTranslation();
  const { orderedPick: orderedOn, filledDay, own, urgent, copy, grid } = more;
  const draft: TypedDraft = {
    boxes: typedOf(boxes, orderedOn, own),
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
