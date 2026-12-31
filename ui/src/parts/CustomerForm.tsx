import {
  type CustomerDoc,
  type CustomField,
  ADDRESS_MAX,
  ADDRESSES_MAX,
  customerPlaces,
  extraIsValid,
  fromPhoto,
  type Language,
  normalisePhone,
  phoneIsValid,
  phoneKept,
  phoneShown,
  nameSchema,
  type Pin,
  pointOf,
  usualPlaceOf,
} from '@credo/shared';
import { Stack, Text, Textarea, TextInput } from '@mantine/core';
import { MapLink } from '../components/atoms/MapLink';
import { ActionButton } from '../components/atoms/ActionButton';
import { TickList } from '../components/atoms/TickList';
import { newId } from '../ids';
import { linkAlone, MapBox, mapUrlTyped } from './MapBox';
import { ownMapOf } from './OrderParts';
import { PhotoPlaceLine } from './PhotoPlaceLine';
import { PinPlace } from './PinPlace';
import { heldPin, pinAlone, type PinOn, pinOf, savedPoint } from '../pin';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { DetailField } from '../components/molecules/DetailField';
import { PhoneText } from '../components/molecules/PhoneText';
import { IconAddressBook, IconInfoCircle, IconMapPin, IconNote } from '@tabler/icons-react';
import { type ReactNode, type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { oneLineBox } from '../oneLineBox';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { textIn } from '../listSheet';
import { callOf } from '../staffNames';
import { usePhone } from '../usePhone';
import { useCodeBox } from './useCodeBox';
import { DetailColumns, FieldPair } from './DetailCards';

import { FormMessage } from '../components/molecules/FormMessage';
import { mergeExtra, ownStored, ownTextsOf, refusedFields } from '../ownTexts';
import { NothingYet } from './NothingYet';
import { OwnFieldsCard } from './ownFields';
import { SaveBar } from '../components/organisms/SaveBar';
import { SectionCard } from '../components/organisms/SectionCard';

/**
 * The customer's page body, drawn as the staff's profile is: read first, boxes only while `editing`.
 * The sections are the basic facts (the name, then the code, a box beside the name), the contact, the
 * address and the note; the page's cards put the basic facts, the contact and the address in the main column and the
 * note and `danger` (the danger zone, not drawn while editing) at the side, below 992 in one column in that
 * order, and a phone's are one ruled list, its basic section left out while reading (the page's card says both). Read, the
 * address and the note are the text under their titles, a section with nothing the words "Chưa có thông tin" at every width. The save bar stands at the foot while a box differs from what the form was drawn from, counting the changes, and its
 * undo is `onUndo`. A refusal stays under its box after a try.
 */
export function CustomerForm({
  doc,
  fields: given,
  editing,
  saving,
  danger,
  onUndo,
  onSave,
  taken = false,
  holderOf = () => null,
  pinOn,
  usualPlaces = false,
}: {
  doc: CustomerDoc;
  /** The company's own fields of its customers, as they stood when the form was drawn. */
  fields: readonly CustomField[];
  /** Whether the details are boxes: only for one who may change them. */
  editing: boolean;
  saving: boolean;
  /** The danger zone, last of the side (and of a phone's list); none while editing or for one who may not delete. */
  danger?: ReactNode;
  /** The save bar's undo: the page reads again, what was typed is dropped. */
  onUndo: () => void;
  onSave: (values: { code: string; name: string; extra: Record<string, unknown> }) => void;
  /** The save just made was refused as a code another customer holds. */
  taken?: boolean;
  /** The name of whoever holds a code, from the list's copy, or null where it lacks them. */
  holderOf?: (code: string) => string | null;
  /** What an address is pinned with (`pinOn`); none draws no press. */
  pinOn?: PinOn | undefined;
  /** Whether one of the other addresses may be ticked as the usual one for deliveries (`keepsUsualPlaces`). */
  usualPlaces?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const phoneWidth = usePhone();
  const { record: customer } = doc;
  // The values the form was drawn from: the bar counts the boxes that differ from these, not from a newer copy of the record.
  const [first] = useState(() => [
    customer.name,
    normalisePhone(textIn(customer.extra['phone'])),
    textIn(customer.extra['address']),
    textIn(customer.extra['note']),
  ]);
  const [name, setName] = useState(first[0]);
  const [phone, setPhone] = useState(first[1]);
  const [address, setAddress] = useState(first[2]);
  const [note, setNote] = useState(first[3]);
  const [mapUrl, setMapUrl] = useState(() => textIn(customer.extra['mapUrl']));
  /** The other delivery addresses, as the form holds them: texts, each with the id it keeps. */
  type Book = { id: string; address: string; mapUrl: string; pin?: Pin | undefined }[];
  const [firstBook] = useState<Book>(() =>
    customerPlaces(customer).flatMap((place) =>
      place.id === undefined
        ? []
        : [{ id: place.id, address: place.address, mapUrl: place.mapUrl ?? '', pin: pinOf(place) }],
    ),
  );
  const [book, setBook] = useState(firstBook);
  /** The id of the usual delivery address among the others, none where none is chosen or the stored id finds none. */
  const [firstUsual] = useState(() => usualPlaceOf(customer)?.id);
  const [usual, setUsual] = useState(firstUsual);
  const [pin, setPin] = useState(() => pinOf(customer.extra));
  // What each address holds as its words stand (`heldPin`): all that is drawn and saved reads these, never the state.
  const mainPin = heldPin(customer.extra, pin, address);
  const pinAt = (place: Book[number]) => heldPin(customer.extra, place.pin, place.address);
  const changeBook = (id: string, next: Partial<Book[number]>) =>
    setBook((was) => was.map((place) => (place.id === id ? { ...place, ...next } : place)));
  // The fields the form was drawn with: a field that arrives while it is open waits for the next draw.
  const [fields] = useState(given);
  const [firstOwn] = useState(() => ownTextsOf(i18n.language, fields, customer.extra));
  const [own, setOwn] = useState(firstOwn);
  const [tried, setTried] = useState(false);
  const codeBox = useCodeBox({ first: customer.code, kind: 'customers', tried, taken, holderOf });
  /** The presses refused because the bag the save would send is past the most `extra` may hold. */
  const [tooLong, setTooLong] = useState(0);
  // A link typed beside no address would be dropped: it holds the save.
  const urlAlone = linkAlone(address, mapUrl, textIn(customer.extra['mapUrl']));
  const placeAlone = (place: Book[number]) =>
    linkAlone(place.address, place.mapUrl, firstBook.find(({ id }) => id === place.id)?.mapUrl);
  // A place chosen beside no address holds the save too.
  const pinLeft = pinOn !== undefined && pinAlone(address, mainPin);
  const placeLeft = (place: Book[number]) =>
    pinOn !== undefined && pinAlone(place.address, pinAt(place));
  // A value refused after a try is said at its field until it fits.
  // The rule lives in the shared schema, the BFF's authority too: empty or over its limit.
  const nameValue = nameSchema.safeParse(name);
  const refusedOwn = tried ? refusedFields(i18n.language, fields, own, firstOwn) : [];
  const changed = (
    [
      [name !== first[0], t('lists.columns.name')],
      [codeBox.differs, t('lists.columns.code')],
      [phone !== first[1], t('lists.columns.phone')],
      [
        address !== first[2] ||
          mapUrl !== textIn(customer.extra['mapUrl']) ||
          JSON.stringify(savedPoint(pinOn, mainPin, address)) !==
            JSON.stringify(savedPoint(pinOn, pinOf(customer.extra), first[2])),
        t('lists.columns.address'),
      ],
      [
        JSON.stringify(book) !== JSON.stringify(firstBook) || usual !== firstUsual,
        t('places.others'),
      ],
      [note !== first[3], t('lists.customers.note')],
    ] as const
  )
    .flatMap(([differs, label]) => (differs ? [label] : []))
    .concat(
      fields
        .filter((field) => own[field.key] !== firstOwn[field.key])
        .map((field) => field.label[language]),
    );

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    setTried(true);
    setTooLong(0);
    if (
      !nameValue.success ||
      !codeBox.valid ||
      (phone !== '' && !phoneIsValid(phone)) ||
      !mapUrlTyped(mapUrl) ||
      book.some((place) => !mapUrlTyped(place.mapUrl) || placeAlone(place) || placeLeft(place)) ||
      urlAlone ||
      pinLeft ||
      refusedFields(i18n.language, fields, own, firstOwn).length > 0
    ) {
      return;
    }
    // The form starts from the stored bag: a key it does not show survives, and an emptied field
    // removes its own.
    const extra = mergeExtra(customer.extra, {
      phone: phoneKept(phone, textIn(customer.extra['phone'])).trim() || undefined,
      address: address.trim() || undefined,
      // A link beside no address is dropped: a link is never kept beside another address.
      mapUrl: (address.trim() && mapUrl.trim()) || undefined,
      lat: savedPoint(pinOn, mainPin, address)?.lat,
      lng: savedPoint(pinOn, mainPin, address)?.lng,
      note: note.trim() || undefined,
      ...ownStored(i18n.language, fields, own, { was: firstOwn, extra: customer.extra }),
    });
    const kept = book.flatMap((place) => {
      const { id, address: text, mapUrl: url } = place;
      return text.trim()
        ? [
            {
              id,
              address: text.trim(),
              ...(url.trim() ? { mapUrl: url.trim() } : {}),
              ...savedPoint(pinOn, pinAt(place), text),
            },
          ]
        : [];
    });
    const withBook: Record<string, unknown> = Object.fromEntries(
      Object.entries(extra).filter(([key]) => key !== 'addresses' && key !== 'usualPlace'),
    );
    if (kept.length > 0) withBook['addresses'] = kept;
    // An address taken away or emptied takes the choice with it.
    if (kept.some(({ id }) => id === usual)) withBook['usualPlace'] = usual;
    // Thirty long texts pass the bag's bound: said here, where a save would only say it failed.
    if (!extraIsValid(withBook)) return setTooLong(tooLong + 1);
    codeBox.send();
    onSave({ code: codeBox.normal, name: name.trim(), extra: withBook });
  };

  /** The way to the map of an address as it is read, where it has a point or a link. */
  const linkTo = (address: string, mapUrl: string, pin: Pin | undefined) => {
    const href = ownMapOf({ address, mapUrl, ...(pin && pointOf(pin)) });
    return href !== '' && <MapLink url={href} />;
  };

  /** Where an address's point is one a delivery photo gave, said under it; a pin the pencil moved says nothing. */
  const photoLine = (address: string, pin: Pin | undefined) =>
    fromPhoto(customer.extra, savedPoint(pinOn, pin, address)) && <PhotoPlaceLine />;

  /** An address's way to the map with the photo's line hugging it; alone, it stands as it is. */
  const overLine = (link: ReactNode, line: ReactNode) =>
    line ? (
      <Stack gap={0}>
        {link}
        {line}
      </Stack>
    ) : (
      link
    );

  const [noteFirst = '', ...noteRest] = note.trim().split('\n');
  const noteLine = noteRest.length > 0 && noteFirst !== '' ? `${noteFirst}…` : noteFirst;
  // Read at any width, a section with nothing says "Chưa có thông tin" (the head already says the name and the code).
  const lean = !editing;
  const text = (value: string) => (
    <Text {...(phoneWidth ? TYPE.fieldValuePhone : { size: 'sm' })}>{value}</Text>
  );

  const basic = (
    <SectionCard
      fold="basic"
      failed={(tried && !nameValue.success) || codeBox.error !== undefined}
      icon={<IconInfoCircle size={ICON_SIZES.inline} />}
      title={t('lists.customers.basic')}
    >
      <FieldPair>
        {editing ? (
          <TextInput
            label={t('lists.columns.name')}
            required
            value={name}
            error={tried && !nameValue.success ? t('lists.customers.nameNeeded') : undefined}
            onChange={(event) => setName(event.currentTarget.value)}
          />
        ) : (
          <DetailField label={t('lists.columns.name')} value={customer.name} />
        )}
        {editing ? (
          <TextInput
            ref={(node) => codeBox.setBox(node)}
            label={t('lists.columns.code')}
            required
            autoCapitalize="characters"
            autoComplete="off"
            value={codeBox.code}
            error={codeBox.error}
            onChange={(event) => codeBox.setCode(event.currentTarget.value)}
          />
        ) : (
          <DetailField label={t('lists.columns.code')} value={customer.code} />
        )}
      </FieldPair>
    </SectionCard>
  );
  const contacts = (
    <SectionCard
      fold="contacts"
      failed={tried && phone !== '' && !phoneIsValid(phone)}
      icon={<IconAddressBook size={ICON_SIZES.inline} />}
      title={t('lists.customers.contacts')}
      line={phoneShown(phone)}
      call={callOf(phone, t)}
    >
      {editing ? (
        <PhoneInput
          label={t('lists.columns.phone')}
          value={phone}
          onChange={setPhone}
          showError={tried}
        />
      ) : phone === '' ? (
        <NothingYet />
      ) : (
        <DetailField label={t('lists.columns.phone')}>
          <PhoneText phone={phone} />
        </DetailField>
      )}
    </SectionCard>
  );
  const where = (
    <SectionCard
      fold="address"
      failed={
        tried &&
        (!mapUrlTyped(mapUrl) ||
          urlAlone ||
          pinLeft ||
          book.some((place) => !mapUrlTyped(place.mapUrl) || placeAlone(place) || placeLeft(place)))
      }
      icon={<IconMapPin size={ICON_SIZES.inline} />}
      title={t('lists.customers.address')}
      line={address}
    >
      {editing ? (
        <Stack gap="sm">
          <Textarea
            aria-label={t('lists.columns.address')}
            maxLength={ADDRESS_MAX}
            error={tried && pinLeft ? t('pin.needsAddress') : undefined}
            {...oneLineBox(address, setAddress)}
          />
          <PinPlace
            on={pinOn}
            address={address}
            pin={mainPin}
            onPin={setPin}
            onAddress={setAddress}
            saved={pinOf(customer.extra)}
            under={photoLine(address, mainPin)}
          />
          <MapBox
            value={mapUrl}
            onChange={setMapUrl}
            tried={tried}
            alone={urlAlone}
            pins={{ on: pinOn, address, pin: mainPin, onPin: setPin }}
          />
          {book.map((place) => (
            <Stack key={place.id} gap="xs">
              <Textarea
                label={t('places.address')}
                maxLength={ADDRESS_MAX}
                error={tried && placeLeft(place) ? t('pin.needsAddress') : undefined}
                {...oneLineBox(place.address, (text) => changeBook(place.id, { address: text }))}
              />
              <PinPlace
                on={pinOn}
                address={place.address}
                pin={pinAt(place)}
                onPin={(next) => changeBook(place.id, { pin: next })}
                onAddress={(address) => changeBook(place.id, { address })}
                saved={firstBook.find(({ id }) => id === place.id)?.pin}
                under={photoLine(place.address, pinAt(place))}
              />
              <MapBox
                value={place.mapUrl}
                onChange={(value) => changeBook(place.id, { mapUrl: value })}
                tried={tried}
                alone={placeAlone(place)}
                pins={{
                  on: pinOn,
                  address: place.address,
                  pin: pinAt(place),
                  onPin: (next) => changeBook(place.id, { pin: next }),
                }}
              />
              {usualPlaces && (
                <TickList
                  items={[{ key: place.id, label: t('places.usual'), ticked: usual === place.id }]}
                  onChange={(id, ticked) => setUsual(ticked ? id : undefined)}
                />
              )}
              <ActionButton
                meaning="quiet"
                onClick={() => setBook(book.filter(({ id }) => id !== place.id))}
              >
                {t('places.remove')}
              </ActionButton>
            </Stack>
          ))}
          {book.length < ADDRESSES_MAX && (
            <ActionButton
              meaning="other"
              onClick={() => setBook([...book, { id: newId(), address: '', mapUrl: '' }])}
            >
              {t('places.add')}
            </ActionButton>
          )}
        </Stack>
      ) : (
        // the section's title says it is the address: its text stands under it with no label of its own
        <Stack gap="sm">
          {address === '' && book.length === 0 && <NothingYet />}
          {address !== '' && (
            <>
              {text(address)}
              {overLine(linkTo(address, mapUrl, mainPin), photoLine(address, mainPin))}
            </>
          )}
          {book.map((place) => (
            <Stack key={place.id} gap={0}>
              {text(place.address)}
              {usualPlaces && place.id === usual && (
                <Text {...TYPE.caption}>{t('places.usual')}</Text>
              )}
              {linkTo(place.address, place.mapUrl, pinAt(place))}
              {photoLine(place.address, pinAt(place))}
            </Stack>
          ))}
        </Stack>
      )}
    </SectionCard>
  );
  const notes = (
    <SectionCard
      fold="note"
      icon={<IconNote size={ICON_SIZES.inline} />}
      title={t('lists.customers.note')}
      line={noteLine}
    >
      {editing ? (
        <Textarea
          aria-label={t('lists.customers.note')}
          rows={4}
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
      ) : note === '' ? (
        <NothingYet />
      ) : (
        text(note)
      )}
    </SectionCard>
  );

  const ownCard = fields.length > 0 && (
    <OwnFieldsCard
      title={t('person.ownFields')}
      fields={fields}
      values={own}
      editing={editing}
      lean={lean}
      refused={refusedOwn}
      newer={() => undefined}
      onChange={setOwn}
    />
  );

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="lg">
        {tooLong > 0 && (
          <FormMessage reveal={tooLong} kind="error">
            {t('lists.tooLong')}
          </FormMessage>
        )}
        {phoneWidth ? (
          // One ruled list: the rows hold no gap between them.
          <Stack gap={0}>
            {editing && basic}
            {contacts}
            {where}
            {notes}
            {ownCard}
            {danger}
          </Stack>
        ) : (
          <DetailColumns
            main={
              <Stack gap="lg">
                {editing && basic}
                {contacts}
                {where}
              </Stack>
            }
            side={
              <Stack gap="lg">
                {notes}
                {ownCard}
                {danger}
              </Stack>
            }
          />
        )}
        {editing && changed.length > 0 && (
          <SaveBar
            fields={changed}
            // the other places are one entry however many were changed: no number then
            count={JSON.stringify(book) === JSON.stringify(firstBook) && usual === firstUsual}
            problem={null}
            busy={saving}
            onUndo={onUndo}
          />
        )}
      </Stack>
    </form>
  );
}
