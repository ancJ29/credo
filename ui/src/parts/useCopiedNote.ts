import { useState } from 'react';
import { type FormBoxes, otherBuyer } from './orderFormState';
import type { useFormStart } from './useTypedOrder';

/** The note's box. A copy's note is out of it while another buyer is chosen, until somebody types in the box: from
 * then on it is theirs. `copy` is what the device keeps of the copy. */
export function useCopiedNote(
  start: Pick<ReturnType<typeof useFormStart>, 'from' | 'note' | 'carried'>,
  buyer: Pick<FormBoxes, 'walkInOn' | 'customerId' | 'buyer'>,
  /** The company takes a walk-in with no name. */
  mayUnnamed = false,
) {
  const [carried, setCarried] = useState(start.carried);
  // a kept copy's box was empty while another buyer was chosen: the note it holds back is the carried one
  const [typed, setTyped] = useState(start.carried?.text ?? start.note);
  const { from } = start;
  return {
    note: carried && otherBuyer(carried, buyer, mayUnnamed) ? '' : typed,
    setNote: (note: string) => {
      setCarried(undefined);
      setTyped(note);
    },
    copy: from && {
      id: from.id,
      number: from.number,
      ...(carried ? { note: carried } : {}),
    },
  };
}
