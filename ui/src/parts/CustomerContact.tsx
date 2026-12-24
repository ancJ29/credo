import {
  ADDRESSES_MAX,
  ATTEMPTS,
  can,
  type Customer,
  customerIdOf,
  customerPlaces,
  type CustomerDoc,
  filledFrom,
  isWalkIn,
  normalisePhone,
  type OrderCustomer,
  phoneIsValid,
  phoneShown,
  samePlace,
} from '@credo/shared';
import { Stack, Text, TextInput } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useRef, useState } from 'react';
import { IconPencil } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import type { MenuAct } from '../components/atoms/ActionMenu';
import { ICON_SIZES } from '../design-system/tokens';
import { MapLink } from '../components/atoms/MapLink';
import { PersonName } from '../components/atoms/PersonName';
import { FormMessage } from '../components/molecules/FormMessage';
import { failedWords } from '../failedWords';
import { newId } from '../ids';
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
import { customerPathFor } from './personPaths';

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
        ? failedWords(
            t,
            t('lists.customers.saveFailed'),
            outcome?.kind === 'failed' ? outcome.detail : null,
          )
        : outcome?.kind === 'forbidden'
          ? t('lists.customers.saveForbidden')
          : undefined;

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('contact.title', { name: copy.name })}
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
 * The customer of a delivery or an order as it is read: the copy it kept (its code as it is today), its empty phone and address
 * filled on the screen from the customer's record as the list holds it now (a place the copy holds is never changed).
 * For one without the right to see and change customers it is the copy alone, the code too where they may not even see the list, and no call is made for it.
 */
export function ContactBlock({
  page,
  customer,
  fill = true,
  labelled,
  headed,
}: {
  page: PageProps;
  customer: OrderCustomer;
  /** The block as labelled rows (see `CustomerBlock`'s `labelled`). */
  labelled?: boolean;
  /** What the page's head already says (see `CustomerBlock`'s `headed`). */
  headed?: { phone: string; address: string } | undefined;
  /** False where the copy is final (a delivered request's): its phone and address are never filled from the list (its code is still read from it). */
  fill?: boolean;
}) {
  const code = customerCodeNow(useCodesNow(page, ['customers']), customer);
  if (!fill || !mayFill(page.user)) {
    return (
      <CustomerBlock
        customer={customer}
        code={code}
        to={customerPathFor(page.user, customer)}
        labelled={labelled}
        headed={headed}
      />
    );
  }
  return (
    <FilledBlock page={page} customer={customer} code={code} labelled={labelled} headed={headed} />
  );
}

function FilledBlock({
  page,
  customer,
  code,
  labelled,
  headed,
}: {
  page: PageProps;
  customer: OrderCustomer;
  code: string;
  labelled?: boolean | undefined;
  headed?: { phone: string; address: string } | undefined;
}) {
  const copy = useCopy('customers', page, { every: true });
  const doc = copy.data?.records.find(({ record }) => record.id === customerIdOf(customer)) ?? null;
  return (
    <CustomerBlock
      customer={filledFrom(customer, doc?.record)}
      code={code}
      to={customerPathFor(page.user, customer)}
      labelled={labelled}
      headed={headed}
    />
  );
}

/**
 * The correction of a driver's own waiting delivery, as one act of the page's "⋯" menu and the window it opens: while the copy
 * lacks a phone or an address, "Add a phone number and address" (or the one missing) and, once the list holds both, "Edit"; none
 * for a customer deleted since, a walk-in, or one the person may not see and change. `act` is null where there is none.
 */
export function useContactFix(
  page: PageProps,
  customer: OrderCustomer | undefined,
  waiting: boolean,
): { act: MenuAct | null; dialog: ReactNode } {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const lacks = (one: Pick<Customer, 'extra'>) =>
    PLACES.filter((place) => valueOf(one, place) === '');
  const asked =
    waiting && customer !== undefined && mayFill(page.user) && lacks(customer).length > 0;
  const copy = useCopy('customers', page, { every: true, enabled: asked });
  const doc =
    copy.data?.records.find(({ record }) => record.id === customerIdOf(customer!)) ?? null;
  if (!asked || doc === null || isWalkIn(customer)) return { act: null, dialog: null };
  const missing = lacks(filledFrom(customer, doc.record));
  const label =
    missing.length === 2
      ? t('contact.addBoth')
      : missing[0] === 'phone'
        ? t('contact.addPhone')
        : missing[0] === 'address'
          ? t('contact.addAddress')
          : t('person.edit');
  return {
    act: { label, icon: <IconPencil size={ICON_SIZES.field} />, onClick: () => setOpen(true) },
    dialog: open && (
      <CustomerContact page={page} copy={customer} doc={doc} onClose={() => setOpen(false)} />
    ),
  };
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

/**
 * A delivery's address kept for its customer, from the office's delivery page: "Save the address for the customer" under the
 * customer's block, drawn only for a customer who is a record the person may change, where the delivery's address is not empty
 * and none of the customer's addresses is the same place. Confirmed, the address and its map link become the customer's
 * main address (where there is none) or join their book; a full book (the main one and `ADDRESSES_MAX` others) draws the act
 * disabled with its reason. A customer saved by someone else first is read again and the act judged again.
 */
export function KeepPlace({ page, customer }: { page: PageProps; customer: OrderCustomer }) {
  if (isWalkIn(customer) || !mayFill(page.user)) return null;
  return <Keep page={page} customer={customer} />;
}

function Keep({ page, customer }: { page: PageProps; customer: Customer }) {
  const { api } = page;
  const { t } = useTranslation();
  const phone = usePhone();
  const client = useQueryClient();
  const copy = useCopy('customers', page, { every: true });
  const { busy, outcome, run } = useSave<null>(page);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [moved, setMoved] = useState(false);
  const doc = copy.data?.records.find(({ record }) => record.id === customer.id) ?? null;
  const address = textIn(customer.extra['address']).trim();
  const mapUrl = textIn(customer.extra['mapUrl']).trim();
  const places = doc === null ? [] : customerPlaces(doc.record);
  const hasMain = doc !== null && textIn(doc.record.extra['address']).trim() !== '';
  const book = places.slice(hasMain ? 1 : 0);
  const full = hasMain && book.length >= ADDRESSES_MAX;
  const offered =
    doc !== null && address !== '' && !places.some((place) => samePlace(place, { address }));

  async function keep(target: NonNullable<typeof doc>) {
    setMoved(false);
    const extra = hasMain
      ? {
          ...target.record.extra,
          addresses: [...book, { id: newId(), address, ...(mapUrl ? { mapUrl } : {}) }],
        }
      : mergeExtra(target.record.extra, { address, mapUrl: mapUrl || undefined });
    const sent = await run(async () => {
      const result = await api.saveCustomer(target.record.id, {
        version: target.v,
        name: target.record.name,
        extra,
      });
      return result.kind === 'conflict'
        ? { kind: 'moved' as const, theirs: result.current }
        : result;
    });
    if (sent === null) return;
    if (sent.kind === 'moved') {
      putDoc(client, 'customers', sent.theirs);
      setMoved(true);
      setOpen(false);
      return;
    }
    putDoc(client, 'customers', sent.doc, sent.copy);
    setSaved(true);
    setOpen(false);
  }

  const problem =
    outcome?.kind === 'failed'
      ? failedWords(t, t('lists.customers.saveFailed'), outcome.detail)
      : outcome?.kind === 'forbidden'
        ? t('lists.customers.saveForbidden')
        : undefined;

  return (
    <Stack gap="sm">
      {saved && (
        <FormMessage kind="success">{t('contact.keepDone', { name: customer.name })}</FormMessage>
      )}
      {moved && (
        <FormMessage kind="error">{t('contact.keepMoved', { name: customer.name })}</FormMessage>
      )}
      {offered && (
        <>
          <ActionButton
            meaning="other"
            wide={phone}
            disabled={full}
            onClick={() => {
              setSaved(false);
              setOpen(true);
            }}
          >
            {t('contact.keep')}
          </ActionButton>
          {full && (
            <Text size="sm">
              {t('contact.keepFull', { max: ADDRESSES_MAX })}{' '}
              <PersonName name={customer.name} to={`/customers/${customer.id}`} />
            </Text>
          )}
        </>
      )}
      {open && offered && doc !== null && (
        <Dialog
          opened
          sheet
          onClose={() => setOpen(false)}
          title={t('contact.keepTitle', { name: customer.name })}
          problem={problem}
          acts={{
            main: { label: t('contact.keepSave'), onClick: () => void keep(doc), busy },
            others: [{ label: t('parts.cancel'), onClick: () => setOpen(false) }],
          }}
        >
          <Stack gap="xs">
            <Text>{address}</Text>
            {mapUrl !== '' && <MapLink url={mapUrl} />}
          </Stack>
        </Dialog>
      )}
    </Stack>
  );
}
