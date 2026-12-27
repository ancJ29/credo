import { type Customer, orderDayOf, type OrderDoc, type Product } from '@credo/shared';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { newId } from '../ids';
import { plainNumberOf, quantityOf } from '../number';
import type { OwnTexts } from '../ownTexts';
import type { PageProps } from '../page';
import type { TypedDraft, TypedForm, TypedKey } from '../typedOrders';
import {
  buyerOf,
  choiceOf,
  type CopyStart,
  type FormBoxes,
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
  const held = useRef(false);
  const over = useRef(false);
  const id = read?.id ?? fresh;
  const key: TypedKey = { form: 'new', id };
  const found = read?.found;
  const write = () => {
    if (!page.typed || over.current || !latest.current) return Promise.resolve();
    held.current = true;
    return page.typed.write(key, {
      ...latest.current,
      ...(orderId.current === undefined ? {} : { orderId: orderId.current }),
    });
  };
  /** The address names the form from its first change, so that a reload finds it. Written only where it does not,
   * and never by an answer that comes later: it would call the page back. */
  const name = () => {
    if (over.current || params.get(TYPED) === id) return;
    const next = new URLSearchParams(params);
    next.set(TYPED, id);
    setParams(next, { replace: true });
  };
  const handle: TypedHandle | undefined = store && {
    found,
    keep: (draft, changed, differs) => {
      latest.current = draft;
      if (!changed || over.current) return;
      if (differs) {
        void write();
        name();
      } else if (held.current || found) {
        held.current = false;
        void page.typed?.remove(key);
      }
    },
    pressed: async (pressedId) => {
      orderId.current = pressedId;
      if (pressedId === undefined) return void write();
      name();
      await within(write());
    },
    done: () => {
      over.current = true;
      void page.typed?.remove(key);
    },
    cancel: () => {
      over.current = true;
      if (latest.current) void page.typed?.discard(key, latest.current);
      void navigate('/orders', { state: { dropped: id } });
    },
  };
  return { ready: read !== null, id, found, handle };
}

/** What a new order's form starts from: what came back from the device, else the copy's original, else the
 * draft's own, else nothing. A customer or a product the lists no longer hold is left out, and said. */
export function useFormStart({
  doc,
  found,
  copy,
  customers,
  products,
}: {
  doc: OrderDoc | null;
  found: TypedForm | undefined;
  copy: CopyStart | undefined;
  customers: Customer[];
  products: Product[];
}) {
  const { i18n } = useTranslation();
  // Read once: the form is the person's from then on.
  const [start] = useState(() => {
    const listed = (id: string) => customers.some((one) => one.id === id);
    const sold = (id: string) => products.some((one) => one.id === id);
    const boxes = found?.boxes;
    const source = boxes ?? copy;
    const customerId = source?.customerId ?? '';
    const walkInOn = boxes ? boxes.walkInOn : copy ? copy.walkIn !== undefined : false;
    const lines = source?.lines.filter((line) => sold(line.productId)) ?? linesOf(doc);
    const addRow = found?.addRow;
    const typed = quantityOf(addRow?.quantityText ?? '', found?.language ?? i18n.language);
    return {
      customerId: source ? (listed(customerId) ? customerId : '') : choiceOf(doc?.record.customer),
      walkInOn: source ? walkInOn : walkInOf(doc?.record.customer),
      buyer: boxes?.buyer ?? copy?.walkIn ?? buyerOf(doc?.record.customer),
      lines,
      note: boxes?.note ?? noteOf(doc),
      /** The order's own day as chosen; none while nobody chose one. */
      orderedPick: boxes ? boxes.orderedOn : doc ? orderDayOf(doc.record) : null,
      deliverOn: boxes?.deliverOn ?? doc?.record.deliverOn ?? '',
      urgent: found?.urgent ?? false,
      own: found && { texts: found.boxes.own, language: found.language },
      productId: addRow && sold(addRow.productId) ? addRow.productId : '',
      productText:
        addRow && (addRow.productId === '' || sold(addRow.productId)) ? addRow.productText : '',
      // Written the way the language shown writes it.
      quantityText:
        typed.kind === 'quantity'
          ? plainNumberOf(typed.value, i18n.language)
          : (addRow?.quantityText ?? ''),
      from: copy?.from ?? found?.copy,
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

/** Whether nothing is typed. */
const isBlank = ({ boxes, addRow, urgent }: Omit<TypedDraft, 'language'>) =>
  boxes.customerId === '' &&
  !boxes.walkInOn &&
  Object.values(boxes.buyer).every((text) => text === '') &&
  boxes.lines.length === 0 &&
  boxes.note === '' &&
  boxes.orderedOn === null &&
  boxes.deliverOn === '' &&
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
    own: OwnTexts;
    urgent: boolean;
    copy: CopyStart['from'] | undefined;
  },
): boolean {
  const { i18n } = useTranslation();
  const { customerId, walkInOn, buyer, lines, note, deliverOn } = boxes;
  const { orderedPick: orderedOn, own, urgent, copy } = more;
  const draft: TypedDraft = {
    boxes: { customerId, walkInOn, buyer, lines, note, orderedOn, deliverOn, own },
    addRow,
    urgent,
    language: i18n.language,
    ...(copy ? { copy } : {}),
  };
  const text = JSON.stringify({ boxes: draft.boxes, addRow, urgent });
  const [first] = useState(text);
  const last = useRef(first);
  const differs = typed?.found ? copy !== undefined || !isBlank(draft) : text !== first;
  useEffect(() => {
    const changed = text !== last.current;
    last.current = text;
    typed?.keep(draft, changed, differs);
  });
  return differs;
}
