import { useState } from 'react';
import type { CarriedNote } from '../typedOrders';
import { type FormBoxes, otherBuyer } from './orderFormState';
import type { useFormStart } from './useTypedOrder';

/** The order copied and the note's box. A copy's note is out of the box while another buyer is chosen, and, where the
 * company holds it back (`held`), until it is asked for; once somebody types in the box it is theirs. `copy` is what
 * the device keeps of the copy. */
export function useCopiedNote(
  start: Pick<ReturnType<typeof useFormStart>, 'from' | 'note' | 'carried'>,
  buyer: Pick<FormBoxes, 'walkInOn' | 'customerId' | 'buyer'>,
  /** The company takes a walk-in with no name. */
  mayUnnamed = false,
  held = false,
) {
  const [from, setFrom] = useState(start.from);
  const [carried, setCarried] = useState(start.carried);
  // a kept copy's box was empty while the note was held back: the note is the carried one
  const [typed, setTyped] = useState(start.carried?.text ?? start.note);
  const other = carried !== undefined && otherBuyer(carried, buyer, mayUnnamed);
  return {
    from,
    note: carried && (held || other) ? '' : typed,
    setNote: (note: string) => {
      setCarried(undefined);
      setTyped(note);
    },
    /** The old order's note, held back and not asked for yet. */
    old: held && carried && !other ? carried.text : undefined,
    useOld: () => setCarried(undefined),
    /** The form now copies this order: its note is held back, unless one is typed already. */
    take: (order: { id: string; number: string }, note: CarriedNote | undefined) => {
      setFrom(order);
      if (!carried && typed !== '') return;
      setCarried(note);
      setTyped(note?.text ?? '');
    },
    /** The form copies no order any more: a note never asked for goes with it. */
    drop: () => {
      setFrom(undefined);
      if (!carried) return;
      setCarried(undefined);
      setTyped('');
    },
    copy: from && {
      id: from.id,
      number: from.number,
      ...(carried ? { note: carried } : {}),
    },
  };
}
