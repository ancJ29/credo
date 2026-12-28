import {
  addDays,
  can,
  customerIdOf,
  customerPlaces,
  ADDRESS_MAX,
  NOTE_MAX,
  type OrderCustomer,
  type OrderLine,
  type Pin,
  pinnedAt,
  pointOf,
  samePlace,
  SEND_AHEAD_DAYS,
  SEND_BEHIND_DAYS,
  sendableOn,
  usualPlaceOf,
  addQuantities,
  type AskedLine,
  type Language,
  type PickCell,
  type Picks,
  picksShown,
} from '@credo/shared';
import { QuantitySays } from './QuantityBox';
import { PickGrid } from './PickGrid';
import { figuresOf, pickGrid, textsOf } from '../pickGrid';
import { Box, Group, Input, Portal, Radio, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { IconCalendar, IconMapPin, IconPencil, IconUser } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { oneLineBox } from '../oneLineBox';
import { ActionButton } from '../components/atoms/ActionButton';
import { MapLink } from '../components/atoms/MapLink';
import { ChoiceCard } from '../components/molecules/ChoiceCard';
import { FormMessage } from '../components/molecules/FormMessage';
import { useCopy } from '../copies';
import { ICON_SIZES, SEND_WINDOW, TYPE } from '../design-system/tokens';
import pickClasses from '../components/atoms/pickLines.module.css';
import { type Give, giveOf } from '../givePart';
import { textIn } from '../listSheet';
import { numberOf, quantityOf } from '../number';
import type { PageProps } from '../page';
import { useDrivers } from '../sees';
import { codeOrNotNamed } from '../staffNames';
import { useCodesNow } from '../codeNow';
import { DayBox } from './DayBox';
import { linkAlone, MapBox, mapUrlTyped } from './MapBox';
import { ownMapOf } from './OrderParts';
import { PinPlace } from './PinPlace';
import { type PinOn, pinOn } from '../pin';
import classes from './OrderParts.module.css';
import { RecordPicker } from './RecordPicker';
import { useListFields } from '../listFields';
import { RecordOwn, useOwnBoxes } from './RecordOwn';

/** The part of an order a give carries, by product and quantity, a picked line's by its cells; none is the whole rest. */
export type SendLines = AskedLine[];

/** One combination of a line's cells in words, as the grid's box is named: the block's value first. */
const cellName = (picks: Picks, of: Record<string, string>, language: Language) =>
  picks.fields
    .toReversed()
    .flatMap(({ key, names }) => {
      const value = of[key];
      return value === undefined ? [] : [names?.[value]?.[language] ?? value];
    })
    .join(', ');

/** A picked line's fields, the first letter small, as its press is named. */
const namesOf = (picks: Picks, language: Language) =>
  picks.fields
    .map(
      ({ label }) =>
        label[language].charAt(0).toLocaleLowerCase(language) + label[language].slice(1),
    )
    .join(', ');

/** The address a delivery goes to, where it is not the order's own. */
export type SendPlace = { address: string; mapUrl?: string; lat?: number; lng?: number };

/** Whether the send window opens on the order's planned day: it lies in the window's first and last day (as `useSendBoxes` draws them). */
const opensOn = (today: string, minDay: string, planned: string) => {
  const least = addDays(today, -SEND_BEHIND_DAYS);
  return planned >= (minDay > least ? minDay : least) && planned <= addDays(today, SEND_AHEAD_DAYS);
};

/** What a person has chosen for a step that sends, kept by the page and not by the card or the dialog that asks it: the page draws one or the other by its width, and a change of width must not throw a choice away. The driver (`null` while nobody has touched the box, `''` a choice let go by hand, else the id chosen) and the day picked (none until picked: the day today unless the order's is later); `reset` forgets both, for a new version of the order. The window that adds a person (`adding`, with the words typed) is the page's too, for the same reason: it is drawn once, over the card or the dialog, and a turn of the window across 768 loses nothing typed in it. A person added is chosen at once (`add`), unless the window she was added in has closed; `added` says who and whether an earlier press had saved her, until the next choice. */
export function useSendChoice(page: PageProps, minDay: string, planned?: string) {
  const [driverId, setDriverId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ typed: string; window: number } | null>(null);
  const [added, setAdded] = useState<{ id: string; name: string; already: boolean } | null>(null);
  /** What each line's box of the give holds as typed, by product; a line not typed is its whole rest. */
  const [typed, setTyped] = useState<Record<string, string>>({});
  /** The cells picked for this delivery of each picked line, by product; one not picked is all that is left of it. */
  const [given, setGiven] = useState<Record<string, PickCell[]>>({});
  /** The grid open over the give's window, of one picked line, with its boxes' texts. */
  const [picking, setPicking] = useState<{
    productId: string;
    texts: Record<string, string>;
    /** What was left of the line as its grid opened: a size that leaves the order meanwhile keeps its box. */
    opened: Picks;
  } | null>(null);
  /** The address the delivery goes to: `null` while nobody has pressed one, '' the order's own, `p<id>` one of the customer's by its id (`p` the main one, which has none), `other` the one typed below with its map link. */
  const [placeKey, setPlaceKey] = useState<string | null>(null);
  const [placeText, setPlaceText] = useState('');
  const [placeMap, setPlaceMap] = useState('');
  const [placePin, setPlacePin] = useState<Pin>();
  /** The map's window is open over the give's, which is held meanwhile. */
  const [pinning, setPinning] = useState(false);
  /** The memo for the delivery's driver, as typed. */
  const [driverNote, setDriverNote] = useState('');
  /** The boxes of the delivery note's own values. */
  const own = useOwnBoxes(useListFields('deliveries', page).fields, {});
  /** The window open now (its number), none once it is closed: an add's answer that comes after its window closed only fills the list. */
  const openWindow = useRef<number | null>(null);
  const windows = useRef(0);
  const today = page.today();
  return {
    driverId,
    /** The day picked; a day cleared is '', which is before any order's day. */
    day:
      picked ??
      (planned !== undefined && opensOn(today, minDay, planned)
        ? planned
        : today < minDay
          ? minDay
          : today),
    onDriver: (id: string) => {
      setDriverId(id);
      setAdded(null);
    },
    onDay: setPicked,
    typed,
    onQuantity: (productId: string, text: string) =>
      setTyped((now) => ({ ...now, [productId]: text })),
    given,
    onGiven: (productId: string, cells: PickCell[]) =>
      setGiven((now) => ({ ...now, [productId]: cells })),
    picking,
    onPicking: setPicking,
    placeKey,
    placeText,
    placeMap,
    onPlaceKey: setPlaceKey,
    onPlaceText: setPlaceText,
    onPlaceMap: setPlaceMap,
    placePin,
    onPlacePin: setPlacePin,
    pinning,
    onPinning: setPinning,
    driverNote,
    onDriverNote: setDriverNote,
    own,
    adding,
    /** Opens the window that adds a person, over the order, its name box starting with `typed`. */
    openAdding: (typed: string) => {
      windows.current += 1;
      openWindow.current = windows.current;
      setAdding({ typed, window: windows.current });
    },
    /** Closes the window `window`: one that is no longer the one open closes nothing (an answer that lands late must not close a newer window). */
    closeAdding: (window: number) => {
      if (openWindow.current !== window) return;
      openWindow.current = null;
      setAdding(null);
    },
    added,
    /** The person the window `window` added: chosen, if that window is still open. */
    add: (window: number, id: string, name: string, already: boolean) => {
      if (openWindow.current !== window) return;
      setDriverId(id);
      setAdded({ id, name, already });
    },
    reset: () => {
      // A person added in the window still open is chosen again on the newer order.
      const keep = openWindow.current !== null ? added : null;
      setDriverId(keep ? keep.id : null);
      setAdded(keep);
      setPicked(null);
      setTyped({});
      setGiven({});
      setPicking(null);
      setPlaceKey(null);
      setPlaceText('');
      setPlaceMap('');
      setPlacePin(undefined);
      setDriverNote('');
      own.reset();
    },
  };
}
export type SendChoice = ReturnType<typeof useSendChoice>;

/** What a step that sends asks, read once: the people allowed to deliver, the one picked and the day (the page's `choice`), never before the order's. The driver is worked out at each draw: the one chosen; else, with the box untouched and exactly one person who can deliver, that one (`held`); and none where the one chosen can no longer deliver. Nothing is written to the choice, so a name typed over stays let go. `ready` says the step may go: a driver, a day, and not `disabled`. */
export function useSendBoxes(
  page: PageProps,
  minDay: string,
  disabled: boolean,
  choice: SendChoice,
  /** What of the order is left to deliver, for the give's boxes of a part; none draws none. */
  rest?: readonly OrderLine[],
  /** The order's customer or buyer: with it the boxes offer the delivery's address (the order's own, the customer's others, one typed). */
  customer?: OrderCustomer,
) {
  const loaded = useDrivers(page);
  const customerId = customer ? customerIdOf(customer) : null;
  const customers = useCopy('customers', page, {
    every: true,
    // whoever may give is offered the customer's saved addresses: a list of records is read by everybody of its company, and
    // the right to see customers is the right to their page
    enabled: customerId !== null,
  });
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  const codes = useCodesNow(page, ['products']);
  const read = rest && giveOf(rest, choice.typed, language, choice.given);
  // each line is named by its product's code as it is today, as its order names it
  const give = read && {
    ...read,
    boxes: read.boxes.map((box) => ({
      ...box,
      code: codes('products', { id: box.productId, code: box.code }),
    })),
  };
  const productFields = useListFields('products', page).fields;
  /** The grid of a picked line's give: what is left of it, and nothing the product has beyond that. */
  const gridOf = (productId: string, opened?: Picks) => {
    const box = give?.boxes.find((one) => one.productId === productId);
    if (!box?.picked) return undefined;
    const { of, cells } = box.picked;
    const all = [...of.cells, ...(opened?.cells ?? [])];
    // a picked line holds a cell at least (`picksSchema`), so there is a grid to draw
    const grid = pickGrid({}, productFields, language, opened ?? of, all, true)!;
    return { box, grid, cells };
  };
  const open = choice.picking && gridOf(choice.picking.productId, choice.picking.opened);
  const { day, onDriver, onDay, adding, added } = choice;
  const { drivers } = loaded;
  const only = drivers.length === 1 ? drivers[0].id : null;
  const untouched = choice.driverId === null;
  const driverId = untouched
    ? (only ?? '')
    : drivers.some((one) => one.id === choice.driverId)
      ? choice.driverId!
      : '';
  // A delivery is for the order's day or later, at most `SEND_AHEAD_DAYS` after the day it is made (today) and `SEND_BEHIND_DAYS` before it:
  // one function judges it on the server (`sendableOn`), and the box takes no day outside it.
  const today = page.today();
  const least = addDays(today, -SEND_BEHIND_DAYS);
  const first = minDay > least ? minDay : least;
  const last = addDays(today, SEND_AHEAD_DAYS);
  const ownAddress = customer ? textIn(customer.extra['address']) : '';
  const ownMap = customer ? textIn(customer.extra['mapUrl']) : '';
  const record =
    customerId === null
      ? undefined
      : customers.data?.records.find(({ record: one }) => one.id === customerId)?.record;
  const others = (record ? customerPlaces(record) : []).filter(
    (one) => !samePlace(one, { address: ownAddress }),
  );
  // The customer's usual address, as their record holds it now: it leads the list, chosen until a person presses another. One that is the order's own place is that entry, listed once.
  const usual = page.usualPlaces && record ? usualPlaceOf(record)?.id : undefined;
  // An order written before its address was pinned takes the point the customer's record holds now for that address,
  // so that the delivery is put in order too; the address is then sent as the delivery's own.
  const pinnedSince =
    page.shop && customer && !pointOf(customer.extra)
      ? customerPlaces(record ?? { extra: {} })
          .filter((one) => samePlace(one, { address: ownAddress }))
          .map(pointOf)
          .find((point) => point !== undefined)
      : undefined;
  // The addresses known, each once: the usual one, the order's own (key ''), then the customer's others; the one typed is `other`.
  const isUsual = (one: object) => usual !== undefined && 'id' in one && one.id === usual;
  const options = customer
    ? [
        ...(ownAddress === ''
          ? []
          : [
              {
                key: '',
                label: ownAddress,
                mapUrl: ownMap,
                point: undefined,
                href: ownMapOf({ ...customer.extra, ...pinnedSince }),
              },
            ]),
        ...others.map((one) => ({
          // by its id, never its place in the list, which a colleague's removal moves
          key: `p${one.id ?? ''}`,
          id: one.id,
          label: one.address,
          mapUrl: one.mapUrl ?? '',
          point: pointOf(one),
          href: ownMapOf(one),
        })),
      ].sort((a, b) => Number(isUsual(b)) - Number(isUsual(a)))
    : [];
  // With none known the boxes are there at once; else the first known is chosen until another choice is made.
  // An address chosen and gone since leaves none chosen: no other one is taken in its stead.
  const lost =
    choice.placeKey !== null &&
    choice.placeKey !== 'other' &&
    !options.some((one) => one.key === choice.placeKey);
  const key = options.length === 0 ? 'other' : lost ? 'gone' : (choice.placeKey ?? options[0].key);
  const typedPlace = choice.placeText.trim();
  // Typed text may be empty only where no address is known (the delivery then has none).
  const typedOk =
    (typedPlace === '' ? options.length === 0 && !lost : typedPlace.length <= ADDRESS_MAX) &&
    mapUrlTyped(choice.placeMap) &&
    !linkAlone(typedPlace, choice.placeMap);
  const chosen = options.find((one) => one.key === key && key.startsWith('p'));
  const place =
    key === 'other'
      ? typedPlace === ''
        ? undefined
        : {
            address: typedPlace,
            ...(choice.placeMap.trim() ? { mapUrl: choice.placeMap.trim() } : {}),
            ...pinnedAt(choice.placePin, typedPlace),
          }
      : chosen
        ? {
            address: chosen.label,
            ...(chosen.mapUrl ? { mapUrl: chosen.mapUrl } : {}),
            ...chosen.point,
          }
        : key === '' && pinnedSince
          ? { address: ownAddress, ...(ownMap ? { mapUrl: ownMap } : {}), ...pinnedSince }
          : undefined;
  // Where the usual address is asked, the give waits for the customer's record while it is first read; one that could not be read holds nothing.
  const placeRead = !(page.usualPlaces && customerId !== null && customers.status === 'loading');
  return {
    loaded,
    drivers: loaded.drivers,
    places:
      customer === undefined
        ? undefined
        : {
            options,
            key,
            text: choice.placeText,
            map: choice.placeMap,
            onKey: choice.onPlaceKey,
            onText: choice.onPlaceText,
            onMap: choice.onPlaceMap,
            pinOn: pinOn(page),
            pin: choice.placePin,
            onPin: choice.onPlacePin,
            onPinWindow: choice.onPinning,
          },
    place,
    driverNote: choice.driverNote,
    onDriverNote: choice.onDriverNote,
    own: choice.own,
    /** The memo as the send says it: trimmed, none where nothing is written. */
    memo: choice.driverNote.trim() || undefined,
    driverId,
    held: untouched && only !== null,
    day,
    minDay: first,
    maxDay: last,
    onDriver,
    onDay,
    /** The row that adds a person: the owner's alone. */
    add: page.user.root ? { onAdd: choice.openAdding, open: adding !== null } : undefined,
    added,
    seesStaff: can(page.user, 'staff.canView'),
    /** The give's boxes of a part, and what they say to send. */
    give,
    onQuantity: choice.onQuantity,
    onPick: (productId: string) => {
      const found = gridOf(productId)!;
      choice.onPicking({
        productId,
        texts: textsOf(found.grid, found.cells, language),
        opened: found.box.picked!.of,
      });
    },
    /** The grid open over the window, or none. */
    picker: open
      ? {
          productId: open.box.productId,
          grid: open.grid,
          title: open.box.name,
          code: open.box.code,
          unit: open.box.unit,
          texts: choice.picking!.texts,
          most: figuresOf(open.grid, open.box.picked!.of.cells),
          picks: page.quantityPicks,
          onTexts: (texts: Record<string, string>) =>
            choice.onPicking({ ...choice.picking!, texts }),
          onDone: ({ cells }: { cells: PickCell[] }) => {
            choice.onGiven(open.box.productId, cells);
            choice.onPicking(null);
          },
          onCancel: () => choice.onPicking(null),
        }
      : undefined,
    // The one judge the server uses: the box's bounds above only keep a person inside it.
    ready:
      driverId !== '' &&
      sendableOn(minDay, today, day) &&
      !disabled &&
      (give?.ready ?? true) &&
      placeRead &&
      key !== 'gone' &&
      (key !== 'other' || typedOk),
  };
}

/** Where a delivery goes: none known, the box and the map link's box at once (left empty, no address); one known, a card with it and its map link and a press to type another (and one back); several, a list of cards to choose from (the first, the order's own, chosen until another is), whose last types a new one, its boxes right under the list. */
function PlaceBoxes({
  places,
}: {
  places: {
    options: readonly { key: string; label: string; mapUrl: string; href: string }[];
    key: string;
    text: string;
    map: string;
    onKey: (key: string) => void;
    onText: (text: string) => void;
    onMap: (url: string) => void;
  } & PlacePin;
}) {
  const { t } = useTranslation();
  const { options } = places;
  const typing = places.key === 'other';
  const chosen = options.find((one) => one.key === places.key);
  // The choice's values are never empty: the order's own address (key '') is `own`.
  const valueOf = (key: string) => (key === '' ? 'own' : key);
  const boxes = (
    <Stack gap="sm" w="100%">
      <Textarea
        aria-label={t('orders.placeText')}
        placeholder={t('orders.placeTyped')}
        autoComplete="off"
        maxLength={ADDRESS_MAX}
        {...oneLineBox(places.text, places.onText)}
      />
      <PinPlace
        on={places.pinOn}
        address={places.text}
        pin={places.pin}
        onPin={(next) => places.onPin?.(next)}
        onWindow={places.onPinWindow}
      />
      <MapBox
        value={places.map}
        onChange={places.onMap}
        tried
        alone={linkAlone(places.text, places.map)}
        shown={{ label: t('orders.placeLink'), placeholder: t('orders.placeLinkHint') }}
        pins={{
          on: places.pinOn,
          address: places.text,
          pin: places.pin,
          onPin: (next) => places.onPin?.(next),
        }}
      />
    </Stack>
  );
  if (options.length === 0)
    return (
      <Stack gap="xs" w="100%">
        <Input.Label>{t('orders.place')}</Input.Label>
        {boxes}
      </Stack>
    );
  // the one left is not shown as chosen where the one chosen is gone: it is a card to press
  if (options.length === 1 && places.key !== 'gone')
    return (
      <Stack gap="xs" w="100%" align="flex-start">
        <Input.Label>{t('orders.place')}</Input.Label>
        {typing ? (
          <>
            {boxes}
            <ActionButton
              meaning="quiet"
              icon={<IconMapPin size={ICON_SIZES.inline} />}
              onClick={() => places.onKey(options[0].key)}
            >
              {t('orders.placeBack')}
            </ActionButton>
          </>
        ) : (
          <>
            <Group
              gap="sm"
              wrap="nowrap"
              align="flex-start"
              w="100%"
              p="sm"
              className={classes.address}
            >
              <IconMapPin size={ICON_SIZES.inline} aria-hidden className={classes.pin} />
              <Stack gap={0} className={classes.words}>
                <Text {...SEND_WINDOW.address} className={classes.wrap}>
                  {options[0].label}
                </Text>
                {options[0].href !== '' && <MapLink url={options[0].href} />}
              </Stack>
            </Group>
            <ActionButton
              meaning="quiet"
              icon={<IconPencil size={ICON_SIZES.inline} />}
              onClick={() => places.onKey('other')}
            >
              {t('orders.placeOther')}
            </ActionButton>
          </>
        )}
      </Stack>
    );
  const card = (value: string, text: string) => (
    <ChoiceCard key={value} value={value} on={valueOf(places.key) === value}>
      {text}
    </ChoiceCard>
  );
  return (
    <Stack gap="xs" w="100%">
      <Radio.Group
        label={t('orders.place')}
        value={valueOf(places.key)}
        onChange={(value) => places.onKey(value === 'own' ? '' : value)}
      >
        <Stack gap={6} mt="xs">
          {options.map((one) => card(valueOf(one.key), one.label))}
          {card('other', t('orders.placeNew'))}
        </Stack>
      </Radio.Group>
      {chosen && chosen.href !== '' && <MapLink url={chosen.href} />}
      {typing && boxes}
    </Stack>
  );
}

/** What the typed address is pinned with: none draws no press. */
type PlacePin = {
  pinOn?: PinOn | undefined;
  pin?: Pin | undefined;
  onPin?: (pin: Pin | undefined) => void;
  onPinWindow?: (open: boolean) => void;
};

/** The boxes of a step that sends (Confirm, Send again): the driver among the people allowed to deliver and the day, with a line under them when the step cannot be pressed yet; with no one allowed to deliver, it says to ask the admin instead. The submit is the caller's: the panel's own button from 768, a dialog's foot on a phone. */
export function SendForm({
  drivers,
  driverId,
  day,
  minDay,
  maxDay,
  hint,
  seesStaff = false,
  add,
  added,
  give,
  places,
  onQuantity,
  onPick,
  picker,
  driverNote = '',
  onDriverNote,
  own,
  onDriver,
  onDay,
}: {
  drivers: readonly { id: string; code: string; name: string }[];
  driverId: string;
  day: string;
  /** The order's own day: a request is for it or a later one. */
  minDay: string;
  /** The last day a request may be for: `SEND_AHEAD_DAYS` after the day it is made. */
  maxDay: string;
  /** A line under the boxes, when the step cannot be pressed yet. */
  hint?: string;
  /** Whoever may see the staff gets a way on to them where nobody can deliver yet. */
  seesStaff?: boolean;
  /** The last row of the driver's list, which adds a person (the owner's), and whether its window is open: once it has closed the focus goes back to the step's main act where it can be pressed, else to the driver's box. None: no such row, as before. */
  add?: { onAdd: (typed: string) => void; open: boolean };
  /** The person just added in that window: a line says whether she was saved by an earlier press, and where she may not deliver. */
  added?: { id: string; name: string; already: boolean } | null;
  /** The boxes of a part, one a line of what is left to deliver; none, the whole rest is given as before. */
  give?: Give;
  onQuantity?: (productId: string, text: string) => void;
  /** "Sửa" of a picked line, and the grid it opens over the window. */
  onPick?: (productId: string) => void;
  picker?: (Omit<Parameters<typeof PickGrid>[0], 'adding'> & { productId: string }) | undefined;
  /** Where the delivery goes: the addresses known (the order's own first, the customer's others; none, one or several) and `key` the one chosen, or `other` for one typed with its map link. None: no choice, as before. */
  places?: {
    options: readonly { key: string; label: string; mapUrl: string; href: string }[];
    key: string;
    text: string;
    map: string;
    onKey: (key: string) => void;
    onText: (text: string) => void;
    onMap: (url: string) => void;
  } & PlacePin;
  /** The memo for the delivery's driver as typed: its box ends the form. None: no box, as before. */
  driverNote?: string;
  onDriverNote?: (text: string) => void;
  /** The boxes of the note's own values (`useOwnBoxes`): they end the form, where the company has a field. */
  own?: ReturnType<typeof useOwnBoxes> | undefined;
  onDriver: (id: string) => void;
  onDay: (day: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const box = useRef<HTMLDivElement>(null);
  const open = add?.open ?? false;
  const chosenName = drivers.find((one) => one.id === driverId)?.name;
  const wasOpen = useRef(open);
  const line = useRef<HTMLDivElement>(null);
  const lacks = added != null && !drivers.some((one) => one.id === added.id);
  const stands = useRef({ lacks, chosen: driverId !== '' });
  useEffect(() => {
    stands.current = { lacks, chosen: driverId !== '' };
  });
  // Once the window over the boxes has closed (a moment later, as `focusSoon` of the order's form), the focus is on the main act of the form this stands in where it can be pressed; else on the way to the page of the person added where she may not deliver (the line that says why stands beside it, and no list opens over it); else, with nobody chosen, in the driver's box. A driver chosen with only the save lacking (a draft's unsaved lines) leaves the focus where the closed window left it: the save is the form's, out of this part's reach, and the driver's box would open its list over the day for nothing.
  useEffect(() => {
    const closed = wasOpen.current && !open;
    wasOpen.current = open;
    if (!closed) return;
    const timer = window.setTimeout(() => {
      const main = box.current
        ?.closest('form')
        ?.querySelector<HTMLElement>('[type=submit]:not([disabled])');
      if (main) main.focus();
      else if (stands.current.lacks) line.current?.querySelector<HTMLElement>('a')?.focus();
      else if (!stands.current.chosen)
        box.current?.querySelector<HTMLElement>('input, [data-box-press]')?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open]);
  if (drivers.length === 0)
    return (
      <Stack gap="sm" align="flex-start" w="100%">
        <FormMessage kind="warning">{t('orders.noDrivers')}</FormMessage>
        {seesStaff && (
          <ActionButton meaning="other" to="/staff">
            {t('orders.openStaff')}
          </ActionButton>
        )}
      </Stack>
    );
  return (
    <Stack ref={box} gap="md" align="flex-start" w="100%">
      <Box w="100%">
        <RecordPicker
          label={t('orders.driver')}
          // no give goes without one (`ready`)
          required
          icon={<IconUser size={ICON_SIZES.field} aria-hidden />}
          placeholder={t('orders.chooseDriver')}
          records={drivers.map((driver) => ({
            id: driver.id,
            name: driver.name,
            code: driver.code,
            line: codeOrNotNamed(driver, t('staffNames.notNamed')),
            words: [driver.name, driver.code],
            phone: '',
          }))}
          value={driverId}
          onChange={onDriver}
          // these boxes are only ever drawn in the give's window
          inWindow
          // Typing in the box is a touch: what is typed, not a name chosen, is what the box holds, so nobody is held in its place.
          onText={(text) => text !== '' && text !== chosenName && onDriver('')}
          add={add && { bare: t('staff.add'), onAdd: add.onAdd }}
          noMatch={t('staff.noMatch')}
        />
      </Box>
      {added && !drivers.some((one) => one.id === added.id) && (
        <Stack ref={line} gap="xs" align="flex-start">
          <FormMessage kind="warning">
            {t('orders.mayNotDeliver', { name: added.name })}
          </FormMessage>
          <ActionButton meaning="other" to={`/staff/${added.id}`}>
            {t('addPerson.open')}
          </ActionButton>
        </Stack>
      )}
      {added?.already && (
        <FormMessage kind="warning">
          {t('orders.personSavedBefore', { name: added.name })}
        </FormMessage>
      )}
      <DayBox
        label={t('orders.sendDay')}
        leftSection={<IconCalendar size={ICON_SIZES.field} aria-hidden />}
        w="100%"
        minDate={minDay}
        maxDate={maxDay}
        value={day || null}
        onChange={(next) => onDay(next ?? '')}
      />
      {places && <PlaceBoxes places={places} />}
      {give !== undefined && give.boxes.length > 0 && (
        <Stack gap="sm" w="100%" pt="md" className={classes.give}>
          <Text {...SEND_WINDOW.fieldTitle}>{t('orders.giveQuantity')}</Text>
          {give.boxes.map((line) => {
            const taken = line.picked
              ? line.picked.cells.reduce((all, cell) => addQuantities(all, cell.quantity), 0)
              : quantityOf(line.text, language);
            // what is left is said only where this give takes less than it, or the box is wrong
            const all =
              !line.bad &&
              (typeof taken === 'number'
                ? taken === line.rest
                : taken.kind === 'quantity' && taken.value === line.rest);
            return (
              <Stack key={line.productId} gap={4}>
                <Group wrap="nowrap" gap="sm">
                  <Stack gap={0} className={classes.name}>
                    <Text {...SEND_WINDOW.partName} className={classes.wrap}>
                      {`${line.code} · ${line.name}`}
                    </Text>
                    {!all && (
                      <Text {...TYPE.caption}>
                        {t('orders.giveLeft', {
                          quantity: numberOf(line.rest, language),
                          unit: line.unit,
                        })}
                      </Text>
                    )}
                  </Stack>
                  {typeof taken === 'number' ? (
                    // the figure and its press on one line
                    <Group wrap="nowrap" gap="sm" className={classes.fixed}>
                      <Text {...SEND_WINDOW.unit}>
                        {numberOf(taken, language)} {line.unit}
                      </Text>
                      <ActionButton
                        meaning="quiet"
                        label={t('orders.pickEditLabel', {
                          names: namesOf(line.picked!.of, language as Language),
                          product: line.name,
                        })}
                        onClick={() => onPick?.(line.productId)}
                      >
                        {t('orders.pickEdit')}
                      </ActionButton>
                    </Group>
                  ) : (
                    <>
                      <TextInput
                        aria-label={`${t('orders.giveQuantity')} · ${line.name}`}
                        inputMode="decimal"
                        autoComplete="off"
                        w={SEND_WINDOW.quantityW}
                        value={line.text}
                        styles={{
                          input: {
                            height: 48,
                            textAlign: 'right',
                            fontSize: 'var(--mantine-font-size-md)',
                          },
                        }}
                        error={line.bad}
                        onChange={(event) =>
                          onQuantity?.(line.productId, event.currentTarget.value)
                        }
                      />
                      <Text {...SEND_WINDOW.unit} w={SEND_WINDOW.unitW} className={classes.fixed}>
                        {line.unit}
                      </Text>
                    </>
                  )}
                </Group>
                {line.picked &&
                  line.picked.cells.length > 0 &&
                  picksShown(
                    { ...line.picked.of, cells: line.picked.cells },
                    language as Language,
                    line.picked.of.cells,
                  ).map((text) => (
                    <Text key={text} className={pickClasses.line}>
                      {text}
                    </Text>
                  ))}
                {line.short?.map(({ of, left }) => (
                  <Input.Error key={JSON.stringify(of)}>
                    {t('orders.giveShort', {
                      name: cellName(line.picked!.of, of, language as Language),
                      n: numberOf(left, language),
                    })}
                  </Input.Error>
                ))}
                {line.bad && !line.picked && <QuantitySays />}
                {line.bad && line.picked && !line.short && (
                  <Input.Error>
                    {t('orders.pickNone', { names: namesOf(line.picked.of, language as Language) })}
                  </Input.Error>
                )}
              </Stack>
            );
          })}
        </Stack>
      )}
      {picker && (
        // beside the give's window, not in it: inside, its width and its dark ground would be that window's. A node of
        // its own, made as the grid opens, so that it stands after the window on the page
        <Portal reuseTargetNode={false}>
          <PickGrid key={picker.productId} {...picker} adding={false} />
        </Portal>
      )}
      {onDriverNote && (
        <Textarea
          label={t('orders.driverNote')}
          rows={2}
          w="100%"
          maxLength={NOTE_MAX}
          value={driverNote}
          onChange={(event) => onDriverNote(event.currentTarget.value)}
        />
      )}
      {own && own.fields.length > 0 && (
        <Box w="100%">
          <RecordOwn own={own} />
        </Box>
      )}
      {hint !== undefined && <Text {...TYPE.caption}>{hint}</Text>}
    </Stack>
  );
}
