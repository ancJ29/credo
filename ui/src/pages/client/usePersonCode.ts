import { type EmployeeDoc, notNamed } from '@credo/shared';
import { useEffect } from 'react';
import { useCodeBox } from '../../parts/useCodeBox';

/** The name of whoever else holds a code, from the staff copy, or null where none does. Somebody not named yet has their code for a name: the plain words say it better. */
export const codeHolder = (
  people: readonly EmployeeDoc[],
  id: string,
  code: string,
): string | null => {
  const holder = people.find(
    (one) => one.employee.id !== id && one.employee.code === code,
  )?.employee;
  return holder && !notNamed(holder) ? holder.name : null;
};

/**
 * The person's code as the page handles it: the box beside the name (a refusal is said there, and the box takes the
 * focus), the code's place among the changes the save bar names (after the name), a colleague's new code read from the
 * person itself (it is no field of the draft), and the profile opened where a refusal met from another tab is said.
 */
export function usePersonCode({
  drawn,
  current,
  tried,
  taken,
  holderOf,
  moved,
  onTab,
}: {
  /** The person as the form was drawn. */
  drawn: EmployeeDoc;
  /** The person as the copy holds them now. */
  current: EmployeeDoc['employee'];
  tried: boolean;
  /** The save just made was refused as a code another person holds. */
  taken: boolean;
  holderOf: (code: string) => string | null;
  /** The draft's keys that moved, in the bar's order, without the code. */
  moved: string[];
  onTab: (tab: string) => void;
}) {
  const codeBox = useCodeBox({
    first: drawn.employee.code,
    kind: 'person',
    tried,
    taken,
    holderOf,
  });
  // The code, a box of its own, comes after the name in the bar.
  const afterName = moved.indexOf('name') + 1;
  const changed = codeBox.differs
    ? [...moved.slice(0, afterName), 'code', ...moved.slice(afterName)]
    : moved;
  const newCode: [string, string][] =
    current.code === drawn.employee.code ? [] : [['code', current.code]];
  // A refusal of the code met from another tab opens the profile, where the box says it and takes the focus.
  useEffect(() => {
    if (taken) onTab('profile');
    // only a new refusal moves the tab
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taken]);
  return { codeBox, changed, newCode };
}
