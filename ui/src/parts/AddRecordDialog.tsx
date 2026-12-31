import {
  ADDRESS_MAX,
  addCustomerRequestSchema,
  addProductRequestSchema,
  can,
  type CustomerDoc,
  extraIsValid,
  nameSchema,
  normalisePhone,
  type Pin,
  pointOf,
  PRICE_MAX,
  phoneIsValid,
  phoneKept,
  phoneTyped,
  priceSchema,
  type ProductDoc,
  unitSchema,
} from '@credo/shared';
import { NumberInput, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { ActionButton } from '../components/atoms/ActionButton';
import { NAME_MARK, NamedIn } from '../components/atoms/PersonName';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
import { TickList } from '../components/atoms/TickList';
import { FormMessage } from '../components/molecules/FormMessage';
import { useQueryClient } from '@tanstack/react-query';
import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { oneLineBox } from '../oneLineBox';
import { useNavigate } from 'react-router';
import type { Api } from '../api';
import { Fold } from '../components/atoms/Fold';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { Dialog } from '../components/organisms/Dialog';
import { putDoc, useCopy } from '../copies';
import { failedWords } from '../failedWords';
import { newId } from '../ids';
import { useListFields } from '../listFields';
import { type ListKind, textIn } from '../listSheet';
import { marksOf } from '../number';
import { mergeExtra, type OwnTexts, ownStored, refusedFields } from '../ownTexts';
import type { PageProps } from '../page';
import { beforeState } from '../useBefore';
import { PHONE_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { useSave } from '../useSave';
import { linkAlone, MapBox, mapUrlTyped } from './MapBox';
import { PinPlace } from './PinPlace';
import { pinAlone, type PinOn, pinOn } from '../pin';
import { OwnFieldInput } from './ownFields';

/** Every box of either kind's add, as the window holds them. */
const EMPTY = {
  name: '',
  code: '',
  note: '',
  phone: '',
  address: '',
  mapUrl: '',
  unit: '',
  stocked: true,
};
type Form = typeof EMPTY;

/** The one delivery address the window takes besides the main one, where the company has a usual place: the id it keeps
 * in the book, and whether it is ticked as the usual one. */
type Second = {
  id: string;
  address: string;
  mapUrl: string;
  pin?: Pin | undefined;
  usual: boolean;
};

/** What a text typed in the order's box starts: a phone number starts the phone box, anything else the name. */
function customerStart(typed: string): Form {
  const text = typed.trim();
  const phone = /^[+()\-.\d\s]+$/.test(text) && phoneIsValid(normalisePhone(text));
  return phone ? { ...EMPTY, phone: phoneTyped(text) } : { ...EMPTY, name: text };
}

/** What a kind's own boxes need of the window. */
type KindBoxes = {
  form: Form;
  change: (next: Partial<Form>) => void;
  /** A press was tried: a box that is wrong says so. */
  tried: boolean;
  wrong: Wrong;
  price: number | string;
  onPrice: (price: number | string) => void;
  /** Whether the company requires a price: the price box is marked required then. */
  pricesRequired: boolean;
  /** Whether the company manages inventory: a product's stock tick is offered only then (a product added without it keeps the tick's default, unseen). */
  stockKept: boolean;
  /** What a customer's address is pinned with, none where no press is drawn; the pin, and the map's window opening. */
  pinOn: PinOn | undefined;
  pin: Pin | undefined;
  onPin: (pin: Pin | undefined) => void;
  onPinWindow: (open: boolean) => void;
  /** The customer who already holds the phone typed, none for whoever may not see customers. */
  same: CustomerDoc | undefined;
  /** Chooses them for the order the window stands over; none over the list. */
  onSame: ((doc: CustomerDoc) => void) | undefined;
  /** Whether the company has a usual delivery address: only then is a second address taken. */
  usualPlaces: boolean;
  second: Second | null;
  onSecond: Dispatch<SetStateAction<Second | null>>;
};

type Wrong = {
  name: boolean;
  phone?: boolean;
  map?: boolean;
  pin?: boolean;
  unit?: boolean;
  price?: boolean;
};

/** What the window reads of a kind's boxes: which are wrong, the kind's own part of the `extra`, and the call that adds. */
type Reading = {
  wrong: Wrong;
  extra: Record<string, string | number | undefined>;
  add: (
    api: Api,
    given: { id: string; code: string; extra: Record<string, unknown> },
  ) => ReturnType<Api['addCustomer']> | ReturnType<Api['addProduct']>;
};

const codeOf = (code: string) => (code ? { code } : {});

function ProductBoxes({ form, change, tried, wrong, price, onPrice, pricesRequired }: KindBoxes) {
  const { t, i18n } = useTranslation();
  const { group, decimal } = marksOf(i18n.language);
  return (
    <>
      <NumberInput
        label={t('lists.columns.price')}
        withAsterisk={pricesRequired}
        aria-required={pricesRequired}
        hideControls
        inputMode="numeric"
        // Nothing is cut or clamped by the box: what is typed or pasted stays as it is,
        // and the shared schema refuses a minus, a decimal or a size out of range.
        allowDecimal
        allowNegative
        clampBehavior="none"
        min={1}
        max={PRICE_MAX}
        thousandSeparator={group}
        decimalSeparator={decimal}
        allowedDecimalSeparators={[decimal]}
        value={price}
        error={tried && wrong.price ? t('lists.products.priceInvalid') : undefined}
        onChange={onPrice}
      />
      <TextInput
        label={t('lists.columns.unit')}
        withAsterisk
        aria-required
        value={form.unit}
        error={tried && wrong.unit ? t('lists.products.unitNeeded') : undefined}
        onChange={(event) => change({ unit: event.currentTarget.value })}
      />
    </>
  );
}

function CustomerBoxes({
  form,
  change,
  tried,
  pinOn,
  pin,
  onPin,
  onPinWindow,
  same,
  onSame,
  usualPlaces,
  second,
  onSecond,
}: KindBoxes) {
  const { t } = useTranslation();
  return (
    <>
      <PhoneInput
        label={t('lists.columns.phone')}
        value={form.phone}
        onChange={(phone) => change({ phone })}
        showError={tried}
      />
      {same && (
        <FormMessage
          kind="warning"
          act={
            onSame && (
              <ActionButton meaning="other" onClick={() => onSame(same)}>
                {t('contact.chooseSame')}
              </ActionButton>
            )
          }
        >
          {/* over an order the name is words: a link would leave the window and what it holds */}
          <Text size="sm">
            <NamedIn
              sentence={t('contact.samePhone', { name: NAME_MARK })}
              name={same.record.name}
              to={onSame ? undefined : `/customers/${same.record.id}`}
            />
          </Text>
        </FormMessage>
      )}
      <Textarea
        label={t('lists.columns.address')}
        error={tried && pinOn && pinAlone(form.address, pin) ? t('pin.needsAddress') : undefined}
        {...oneLineBox(form.address, (address) => change({ address }))}
      />
      <PinPlace
        on={pinOn}
        address={form.address}
        pin={pin}
        onPin={onPin}
        onAddress={(address) => change({ address })}
        onWindow={onPinWindow}
      />
      <MapBox
        value={form.mapUrl}
        onChange={(mapUrl) => change({ mapUrl })}
        tried={tried}
        alone={linkAlone(form.address, form.mapUrl)}
        pins={{ on: pinOn, address: form.address, pin, onPin }}
      />
      {usualPlaces &&
        (second === null ? (
          <ActionButton
            meaning="other"
            onClick={() => onSecond({ id: newId(), address: '', mapUrl: '', usual: true })}
          >
            {t('places.add')}
          </ActionButton>
        ) : (
          <Stack gap="xs">
            <Textarea
              label={t('places.address')}
              maxLength={ADDRESS_MAX}
              error={
                tried && pinOn && pinAlone(second.address, second.pin)
                  ? t('pin.needsAddress')
                  : undefined
              }
              {...oneLineBox(second.address, (address) => onSecond({ ...second, address }))}
            />
            <PinPlace
              on={pinOn}
              address={second.address}
              pin={second.pin}
              onPin={(next) => onSecond({ ...second, pin: next })}
              onAddress={(address) => onSecond((was) => was && { ...was, address })}
              onWindow={onPinWindow}
            />
            <MapBox
              value={second.mapUrl}
              onChange={(mapUrl) => onSecond({ ...second, mapUrl })}
              tried={tried}
              alone={linkAlone(second.address, second.mapUrl)}
              pins={{
                on: pinOn,
                address: second.address,
                pin: second.pin,
                // over the box as it stands now: an address typed in the same moment is kept
                onPin: (next) => onSecond((was) => was && { ...was, pin: next }),
              }}
            />
            <TickList
              items={[{ key: second.id, label: t('places.usual'), ticked: second.usual }]}
              onChange={(_, usual) => onSecond({ ...second, usual })}
            />
            <ActionButton meaning="quiet" onClick={() => onSecond(null)}>
              {t('places.remove')}
            </ActionButton>
          </Stack>
        ))}
    </>
  );
}

/** What each kind's add differs by, one entry each: the code's schema, how the boxes start, what they read as, the boxes after the name and, in the fold, the boxes after the code. A kind added to `LISTS` without an entry is a type error. */
const KINDS: Record<
  ListKind,
  {
    code: typeof addCustomerRequestSchema.shape.code;
    start: (typed: string, unit: string) => Form;
    read: (
      form: Form,
      price: number | string,
      pricesRequired: boolean,
      pin: Pin | undefined,
    ) => Reading;
    Boxes: (boxes: KindBoxes) => React.JSX.Element;
    Folded: (boxes: KindBoxes) => React.JSX.Element | null;
  }
> = {
  customers: {
    code: addCustomerRequestSchema.shape.code,
    start: customerStart,
    read: (form, _price, _required, pin) => ({
      wrong: {
        name: !form.name.trim(),
        phone: form.phone !== '' && !phoneIsValid(form.phone),
        map: !mapUrlTyped(form.mapUrl) || linkAlone(form.address, form.mapUrl),
        pin: pinAlone(form.address, pin),
      },
      extra: {
        phone: phoneKept(form.phone, '').trim() || undefined,
        address: form.address.trim() || undefined,
        mapUrl: (form.address.trim() && form.mapUrl.trim()) || undefined,
        ...(pin && pointOf(pin)),
        note: form.note.trim() || undefined,
      },
      add: (api, { id, code, extra }) =>
        api.addCustomer({ id, ...codeOf(code), name: form.name.trim(), extra }),
    }),
    Boxes: CustomerBoxes,
    Folded: () => null,
  },
  products: {
    code: addProductRequestSchema.shape.code,
    start: (typed, unit) => ({ ...EMPTY, name: typed.trim(), unit }),
    read: (form, price, pricesRequired) => {
      // A price left empty is none where the company does not require one: never a 0.
      const none = price === '' && !pricesRequired;
      return {
        wrong: {
          name: !nameSchema.safeParse(form.name).success,
          unit: !unitSchema.safeParse(form.unit).success,
          price: !none && !priceSchema.safeParse(price).success,
        },
        extra: { note: form.note.trim() || undefined },
        add: (api, { id, code, extra }) =>
          api.addProduct({
            id,
            ...codeOf(code),
            name: nameSchema.parse(form.name),
            unit: unitSchema.parse(form.unit),
            ...(none ? {} : { price: priceSchema.parse(price) }),
            stocked: form.stocked,
            extra,
          }),
      };
    },
    Boxes: ProductBoxes,
    Folded: ({ form, change, stockKept }) =>
      stockKept ? <ProductStock form={form} change={change} /> : null,
  },
};

function ProductStock({ form, change }: Pick<KindBoxes, 'form' | 'change'>) {
  const { t } = useTranslation();
  return (
    <SettingSwitch
      label={t('lists.columns.stocked')}
      checked={form.stocked}
      onChange={(stocked) => change({ stocked })}
    />
  );
}

type Props = {
  page: PageProps;
  onClose: () => void;
  /** What the order's box held when the window was opened: a phone number starts a customer's phone box, anything else the name. */
  start?: string;
} & (
  | {
      kind: 'customers';
      /** The customer the order is for now: the one added, or one already held and chosen for their phone (`already`
       * false). `already`: the customer was saved by an earlier press of this window, with other content than this press sent. */
      onAdded?: (doc: CustomerDoc, already: boolean) => void;
    }
  | {
      kind: 'products';
      /** The unit the box starts with: none, the words' first unit. */
      unit?: string;
      /** `already`: the product was saved by an earlier press of this window, with other content than this press sent. */
      onAdded?: (doc: ProductDoc, already: boolean) => void;
    }
);

/**
 * Adding a customer or a product, in a dialog over its list or over an order, as `AddPersonDialog` adds a person; the boxes are the kind's entry and the add is written once. Whoever may add gives a name, which a product's price and unit join (the unit filled with `unit`, the last one used, else the words' first unit); folded under “More information” are the code (left empty, the server makes it; held to `codeSchema` where typed), a product's stock switch (on at first, as an import reads a blank stock cell), the company's own fields and a note. A code the list already holds is said at its box, the fold opened, every box kept as typed. A failed or forbidden add is the dialog's own line. Added, the record goes into the list's copy and is handed to `onAdded`, or, with none, its page opens (one saved by an earlier press says so there).
 */
export function AddRecordDialog({ page, kind, start = '', onClose, ...rest }: Props) {
  const { api } = page;
  const { t, i18n } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const navigate = useNavigate();
  const client = useQueryClient();
  const entry = KINDS[kind];
  const { busy, outcome, detail, run } = useSave<null>(page);
  const firstUnit = t('lists.products.firstUnit');
  const startUnit = ('unit' in rest ? rest.unit : undefined) ?? firstUnit;
  const [form, setForm] = useState(() => entry.start(start, startUnit));
  /** The add's own id, made as the window opens: the same one is sent at every press, so an add whose answer was lost, pressed again, is one record. */
  const [id] = useState(newId);
  const [price, setPrice] = useState<number | string>('');
  const [pin, setPin] = useState<Pin>();
  /** The map's window stands over this one, which is held meanwhile. */
  const [pinning, setPinning] = useState(false);
  const [tried, setTried] = useState(false);
  /** The company's own fields of the list, which the window shows as they arrive. */
  const { fields } = useListFields(kind, page);
  const [own, setOwn] = useState<OwnTexts>({});
  const [second, setSecond] = useState<Second | null>(null);
  const usualPlaces = page.usualPlaces === true;
  /** The customers are read for their phones, by whoever may see them. */
  const seesCustomers = kind === 'customers' && can(page.user, 'customers.canView');
  const customers = useCopy('customers', page, { every: true, enabled: seesCustomers });
  const typedPhone = normalisePhone(form.phone);
  const same =
    seesCustomers && phoneIsValid(typedPhone)
      ? customers.data?.records.find(
          ({ record }) =>
            // not the one this window saved already, its answer lost
            record.id !== id && normalisePhone(textIn(record.extra['phone'])) === typedPhone,
        )
      : undefined;
  /** The bag the add would send is past the most `extra` may hold. */
  const [tooLong, setTooLong] = useState(false);
  // A value refused after a try is said at its field until it fits.
  const refusedOwn = tried ? refusedFields(i18n.language, fields, own) : [];
  /** The code typed is one the list already holds. */
  const [taken, setTaken] = useState(false);
  const codeBox = useRef<HTMLInputElement>(null);
  const change = (next: Partial<Form>) => {
    setForm((was) => ({ ...was, ...next }));
    if (next.code !== undefined) setTaken(false);
  };
  // A taken code is read at its box, which takes the focus so that a screen reader says it.
  useEffect(() => {
    if (taken) codeBox.current?.focus();
  }, [taken]);
  // The rules live in the shared schemas, the BFF's authority too: the form only asks them.
  const pricesRequired = page.pricesRequired !== false;
  const reading = entry.read(form, price, pricesRequired, pin);
  // An empty code is the next number, which the BFF makes.
  const codeValue = entry.code.safeParse(form.code.trim() || undefined);
  const codeError = taken
    ? t(`lists.${kind}.codeTaken`)
    : tried && !codeValue.success
      ? t(`lists.${kind}.codeInvalid`)
      : undefined;

  // The fold of the code and the note opens at a problem with the code and stays open, whatever is typed after.
  const [moreOpen, setMoreOpen] = useState(false);
  if ((codeError !== undefined || refusedOwn.length > 0) && !moreOpen) setMoreOpen(true);

  async function submit() {
    setTried(true);
    setTaken(false);
    setTooLong(false);
    if (
      Object.values(reading.wrong).some(Boolean) ||
      (second !== null &&
        (!mapUrlTyped(second.mapUrl) ||
          linkAlone(second.address, second.mapUrl) ||
          pinAlone(second.address, second.pin))) ||
      !codeValue.success ||
      refusedFields(i18n.language, fields, own).length > 0
    ) {
      return;
    }
    const kept = ownStored(i18n.language, fields, own) as Record<string, string | number | null>;
    const extra: Record<string, unknown> = mergeExtra({}, { ...reading.extra, ...kept });
    // The second address as the customer's page stores its book; an empty one is dropped.
    const address = second?.address.trim();
    if (second && address) {
      const mapUrl = second.mapUrl.trim();
      extra['addresses'] = [
        {
          id: second.id,
          address,
          ...(mapUrl ? { mapUrl } : {}),
          ...(second.pin && pointOf(second.pin)),
        },
      ];
      if (second.usual) extra['usualPlace'] = second.id;
    }
    // Thirty long texts pass the bag's bound: said here, where the add would only say it failed.
    if (!extraIsValid(extra)) {
      setMoreOpen(true);
      return setTooLong(true);
    }
    const done = await run(() => reading.add(api, { id, code: form.code.trim(), extra }));
    if (done?.kind === 'taken') setTaken(true);
    else if (done) {
      // The list's copy takes the record in, so the list shows it at once; one saved by an earlier press is taken as it is.
      const already = done.kind === 'already';
      const doc = already ? done.current : done.doc;
      putDoc(client, kind, doc, already ? null : done.copy);
      if (rest.onAdded) (rest.onAdded as (doc: unknown, already: boolean) => void)(doc, already);
      else {
        void navigate(`/${kind}/${doc.record.id}`, already ? beforeState('saved') : undefined);
      }
    }
  }

  const boxes: KindBoxes = {
    form,
    change,
    tried,
    wrong: reading.wrong,
    price,
    onPrice: setPrice,
    pricesRequired,
    stockKept: page.stockKept !== false,
    pinOn: pinOn(page),
    pin,
    onPin: setPin,
    onPinWindow: setPinning,
    same,
    onSame:
      kind === 'customers' && rest.onAdded
        ? (doc) => (rest.onAdded as (doc: CustomerDoc, already: boolean) => void)(doc, false)
        : undefined,
    usualPlaces,
    second,
    onSecond: setSecond,
  };
  return (
    <Dialog
      opened
      onClose={onClose}
      hold={pinning}
      title={t(`lists.${kind}.newTitle`)}
      problem={
        tooLong
          ? t('lists.tooLong')
          : outcome === null
            ? undefined
            : outcome.kind === 'forbidden'
              ? t(`lists.${kind}.createForbidden`)
              : failedWords(t, t(`lists.${kind}.createFailed`), detail)
      }
      acts={{
        main: { label: t(`lists.${kind}.create`), onClick: () => void submit(), busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Stack>
        <TextInput
          label={t('lists.columns.name')}
          withAsterisk
          aria-required
          value={form.name}
          error={tried && reading.wrong.name ? t(`lists.${kind}.nameNeeded`) : undefined}
          onChange={(event) => change({ name: event.currentTarget.value })}
        />
        <entry.Boxes {...boxes} />
        <Fold title={t('lists.more')} reveal={moreOpen} last={phone}>
          <Stack>
            <TextInput
              ref={codeBox}
              label={t('lists.columns.code')}
              autoCapitalize="characters"
              autoComplete="off"
              value={form.code}
              error={codeError}
              onChange={(event) => change({ code: event.currentTarget.value })}
            />
            <entry.Folded {...boxes} />
            {fields.map((field) => (
              <OwnFieldInput
                key={field.key}
                field={field}
                value={own[field.key] ?? ''}
                refused={refusedOwn.includes(field.key)}
                readOnly={false}
                onChange={(value) => setOwn({ ...own, [field.key]: value })}
              />
            ))}
            <Textarea
              label={t(`lists.${kind}.note`)}
              value={form.note}
              onChange={(event) => change({ note: event.currentTarget.value })}
            />
          </Stack>
        </Fold>
      </Stack>
    </Dialog>
  );
}
