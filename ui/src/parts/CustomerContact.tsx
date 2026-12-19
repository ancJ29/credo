import {
  ATTEMPTS,
  can,
  type Customer,
  customerIdOf,
  type CustomerDoc,
  filledFrom,
  isWalkIn,
  normalisePhone,
  type OrderCustomer,
  phoneIsValid,
  phoneShown,
} from '@credo/shared';
import { Stack, TextInput } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { ActionButton } from '../components/atoms/ActionButton';
import { Dialog } from '../components/organisms/Dialog';
import { putDoc, useCopy } from '../copies';
import { textIn } from '../listSheet';
import { mergeExtra } from '../ownTexts';
import type { PageProps } from '../page';
import { useSave } from '../useSave';
import { usePhone } from '../usePhone';
import { customerCodeNow, useCodesNow } from '../codeNow';
import { CustomerBlock } from './OrderParts';

type Place = 'phone' | 'address';
const PLACES: readonly Place[] = ['phone', 'address'];

/** What a place holds in a customer, as a box holds it: a phone's digits alone. */
const valueOf = (customer: Pick<Customer, 'extra'>, place: Place) =>
  place === 'phone'
    ? normalisePhone(textIn(customer.extra['phone']))
    : textIn(customer.extra['address']).trim();

/** Whether the person may fill and add a customer's contact on the screen: the right to see customers and to change them. */
const mayFill = (user: PageProps['user']) =>
  can(user, 'customers.canView') && can(user, 'customers.canEdit');

/**
 * A customer's contact added where a delivery is read, in a window (a full screen on a phone): a box for each
 * place the delivery's copy lacks, holding what the customer's record says now and nothing else. It goes to the
 * customer's record alone, over the version read. A record that moved comes with the refusal: where the other
 * person changed something else, ours is saved over theirs and both stand (a few tries); where they saved the same
 * value it is done; where they saved another value in a box we typed in, the window stays with what was typed
 * and says what they saved, and saving again replaces it.
 */
function CustomerContact({
  page,
  copy,
  doc,
  onClose,
}: {
  page: PageProps;
  /** The customer as the delivery kept them: the places it lacks are the boxes. */
  copy: Customer;
  /** The customer's record as read now. */
  doc: CustomerDoc;
  onClose: () => void;
}) {
  const { api } = page;
  const { t } = useTranslation();
  const client = useQueryClient();
  const { busy, outcome, run } = useSave<null>(page);
  const places = PLACES.filter((place) => valueOf(copy, place) === '');
  // What the record held when the window opened: a box differs from it, or is as it was.
  const [first] = useState(() => ({
    phone: valueOf(doc.record, 'phone'),
    address: valueOf(doc.record, 'address'),
  }));
  const [typed, setTyped] = useState({ ...first });
  const [tried, setTried] = useState(false);
  /** What another person saved in a box we typed in, as said to us: saving again knowingly replaces it. */
  const [theirs, setTheirs] = useState<Partial<Record<Place, string>>>({});
  /** Every try met a newer record. */
  const [outrun, setOutrun] = useState(false);
  /** The newest record read: a second save goes over its version. */
  const latest = useRef(doc);
  const phoneValid = typed.phone === '' || phoneIsValid(typed.phone);
  const mine = places.filter((place) => typed[place].trim() !== first[place]);
  const said = places.find((place) => theirs[place] !== undefined);

  async function submit() {
    setTried(true);
    if (mine.length === 0 || (places.includes('phone') && !phoneValid)) return;
    setOutrun(false);
    let base = latest.current;
    let left = mine;
    for (let attempt = 0; attempt < ATTEMPTS && left.length > 0; attempt++) {
      const extra = mergeExtra(
        base.record.extra,
        Object.fromEntries(left.map((place) => [place, typed[place].trim() || undefined])),
      );
      const sent = await run(async () => {
        const result = await api.saveCustomer(base.record.id, {
          version: base.v,
          name: base.record.name,
          extra,
        });
        return result.kind === 'conflict'
          ? { kind: 'moved' as const, theirs: result.current }
          : result;
      });
      if (sent === null) return;
      if (sent.kind === 'saved') {
        putDoc(client, 'customers', sent.doc, sent.copy);
        onClose();
        return;
      }
      base = sent.theirs;
      latest.current = base;
      putDoc(client, 'customers', base);
      const collided: Partial<Record<Place, string>> = {};
      left = left.filter((place) => {
        const now = valueOf(base.record, place);
        if (now === typed[place].trim()) return false;
        if (now === first[place] || now === theirs[place]) return true;
        collided[place] = now;
        return true;
      });
      if (Object.keys(collided).length > 0) {
        setTheirs({ ...theirs, ...collided });
        return;
      }
    }
    if (left.length === 0) onClose();
    else setOutrun(true);
  }

  const problem =
    said !== undefined
      ? t('contact.theirs', {
          value: said === 'phone' ? phoneShown(theirs.phone!) : theirs.address!,
        })
      : outrun || outcome?.kind === 'failed'
        ? t('lists.customers.saveFailed')
        : outcome?.kind === 'forbidden'
          ? t('lists.customers.saveForbidden')
          : undefined;

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('contact.title', { name: copy.name })}
      subject={t('contact.kept')}
      problem={problem}
      acts={{
        main: {
          label: t('parts.save'),
          onClick: () => void submit(),
          busy,
          disabled: mine.length === 0,
        },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Stack>
        {places.includes('phone') && (
          <PhoneInput
            label={t('lists.columns.phone')}
            value={typed.phone}
            onChange={(phone) => setTyped({ ...typed, phone })}
            showError={tried}
          />
        )}
        {places.includes('address') && (
          <TextInput
            label={t('lists.columns.address')}
            value={typed.address}
            onChange={(event) => setTyped({ ...typed, address: event.currentTarget.value })}
          />
        )}
      </Stack>
    </Dialog>
  );
}

/**
 * The customer of a delivery or an order as it is read: the copy it kept (its code as it is today), its empty phone and address filled
 * on the screen from the customer's record as the list holds it now (a place the copy holds is never changed).
 * For one without the right to see and change customers it is the copy alone, the code too where they may not even see the list, and no call is made for it. Given `act`
 * (the driver's own waiting delivery), the act stands under it while the copy lacks a phone or an address: "Add
 * a phone number and address" (or the one missing) and, once both are known, "Edit"; a customer deleted since
 * has none.
 */
export function ContactBlock({
  page,
  customer,
  act,
  fill = true,
}: {
  page: PageProps;
  customer: OrderCustomer;
  act?: boolean;
  /** False where the copy is final (a delivered request's): its phone and address are never filled from the list (its code is still read from it). */
  fill?: boolean;
}) {
  const code = customerCodeNow(useCodesNow(page, ['customers']), customer);
  if (!fill || !mayFill(page.user)) return <CustomerBlock customer={customer} code={code} />;
  return <FilledBlock page={page} customer={customer} code={code} act={act} />;
}

function FilledBlock({
  page,
  customer,
  code,
  act,
}: {
  page: PageProps;
  customer: OrderCustomer;
  code: string;
  act?: boolean;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const [open, setOpen] = useState(false);
  const copy = useCopy('customers', page, { every: true });
  const doc = copy.data?.records.find(({ record }) => record.id === customerIdOf(customer)) ?? null;
  const shown = filledFrom(customer, doc?.record);
  const lacks = PLACES.filter((place) => valueOf(shown, place) === '');
  const copyLacks = PLACES.some((place) => valueOf(customer, place) === '');
  const words =
    lacks.length === 2
      ? t('contact.addBoth')
      : lacks[0] === 'phone'
        ? t('contact.addPhone')
        : lacks[0] === 'address'
          ? t('contact.addAddress')
          : t('person.edit');
  return (
    <Stack gap="sm">
      <CustomerBlock customer={shown} code={code} />
      {act && doc !== null && copyLacks && (
        <ActionButton meaning="other" wide={phone} onClick={() => setOpen(true)}>
          {words}
        </ActionButton>
      )}
      {open && doc !== null && !isWalkIn(customer) && (
        <CustomerContact page={page} copy={customer} doc={doc} onClose={() => setOpen(false)} />
      )}
    </Stack>
  );
}

/** The customer as the screen holds them (the copy, its empty places filled from the list for whoever may see and change customers), given to `children`: for a part of the page that is not the block itself, such as the call. For anyone else it is the copy and nothing is read. */
export function FilledCustomer({
  page,
  customer,
  children,
}: {
  page: PageProps;
  customer: OrderCustomer;
  children: (filled: OrderCustomer) => ReactNode;
}) {
  if (!mayFill(page.user)) return <>{children(customer)}</>;
  return <Filled page={page} customer={customer} children={children} />;
}

function Filled({
  page,
  customer,
  children,
}: {
  page: PageProps;
  customer: OrderCustomer;
  children: (filled: OrderCustomer) => ReactNode;
}) {
  const copy = useCopy('customers', page, { every: true });
  const doc = copy.data?.records.find(({ record }) => record.id === customerIdOf(customer));
  return <>{children(filledFrom(customer, doc?.record))}</>;
}
