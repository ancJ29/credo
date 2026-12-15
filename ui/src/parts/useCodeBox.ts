import { employeeCodeIsValid, normaliseEmployeeCode } from '@credo/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** The words that say a code is no code and that another record holds it, for each kind of record. */
const WORDS = {
  customers: { invalid: 'lists.customers.codeInvalid', taken: 'lists.customers.codeTaken' },
  products: { invalid: 'lists.products.codeInvalid', taken: 'lists.products.codeTaken' },
  person: { invalid: 'person.codeInvalid', taken: 'person.codeTaken' },
} as const;

/**
 * The code of a customer, a product or a person as a box of its form, changed as the name is: what was typed, whether it differs
 * from the one the form was drawn with (by its capital form, so "kh-001" is no change), the words under the box and its
 * focus. A code that is no code is said after a try; one the server said another record holds is said at the box with
 * whose it is (`holderOf`, from the list's copy, else the plain refusal) for as long as the code typed is the one that was
 * refused, and the box takes the focus each time it is said, so that a screen reader says it. What was typed stays.
 */
export function useCodeBox({
  first,
  kind,
  tried,
  taken,
  holderOf,
}: {
  /** The code the form was drawn with. */
  first: string;
  kind: keyof typeof WORDS;
  /** The form was submitted once: a code that is no code is said from then on. */
  tried: boolean;
  /** The save just made was refused as a code another record holds. */
  taken: boolean;
  /** The name of whoever holds a code, from the list's copy, or null where it lacks them. */
  holderOf: (code: string) => string | null;
}) {
  const { t } = useTranslation();
  // The code the form was drawn with, kept as every other box of a form keeps what it was drawn from:
  // a record that moves under the open form changes none of what the form counts as changed.
  const [kept] = useState(first);
  const [code, setCode] = useState(first);
  const [sent, setSent] = useState<string | null>(null);
  const [box, setBox] = useState<HTMLInputElement | null>(null);
  const normal = normaliseEmployeeCode(code);
  const valid = employeeCodeIsValid(code);
  useEffect(() => {
    if (taken) box?.focus();
  }, [taken, box]);
  const holder = holderOf(normal);
  const error =
    taken && sent === normal
      ? holder === null
        ? t(WORDS[kind].taken)
        : t('person.codeTakenBy', { code: normal, name: holder })
      : tried && !valid
        ? t(WORDS[kind].invalid)
        : undefined;
  return {
    /** The box's `ref`. */
    setBox,
    code,
    setCode,
    valid,
    /** The code as the record keeps it, in capitals, to send. */
    normal,
    /** Whether the box differs from the code the form was drawn with. */
    differs: normal !== kept,
    error,
    /** The code is being sent: a refusal that comes back is about this one. */
    send: () => setSent(normal),
  };
}
