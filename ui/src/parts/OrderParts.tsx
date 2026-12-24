import {
  ADDRESS_MAX,
  addDays,
  can,
  CANCEL_REASON_MAX,
  customerPlaces,
  customerIdOf,
  type DeliveryRequest,
  type FlowColour,
  isWalkIn,
  type Language,
  mapUrlIsValid,
  type Order,
  type OrderCustomer,
  type OrderDoc,
  type OrderLine,
  phoneShown,
  type Product,
  SEND_AHEAD_DAYS,
  SEND_BEHIND_DAYS,
  samePlace,
  sendableOn,
  type DeliveryPhotoItem,
} from '@credo/shared';
import type { TFunction } from 'i18next';
import { Box, Group, Image, Input, Radio, Stack, Text, TextInput } from '@mantine/core';
import { RecordPicker } from './RecordPicker';
import { DayBox } from './DayBox';
import { ActionRow } from '../components/atoms/ActionRow';
import { codeOrNotNamed } from '../staffNames';
import { ActionButton } from '../components/atoms/ActionButton';
import { MapLink } from '../components/atoms/MapLink';
import { IconCalendar, IconCircleX, IconMapPin, IconPencil, IconUser } from '@tabler/icons-react';
import {
  createContext,
  type ReactNode,
  type KeyboardEvent,
  type SubmitEvent,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { dayOf, minuteOf } from '../day';
import { Loaded } from '../frame/Loaded';
import { type PageProps, useLoad } from '../page';
import { ICON_SIZES, SEND_WINDOW, TYPE, WIDTHS } from '../design-system/tokens';
import classes from './OrderParts.module.css';
import { Caption } from '../components/atoms/Caption';
import { Tag } from '../components/atoms/Tag';
import { ChoiceCard } from '../components/molecules/ChoiceCard';
import { PhoneText } from '../components/molecules/PhoneText';
import { DetailField } from '../components/molecules/DetailField';
import { FormMessage } from '../components/molecules/FormMessage';
import { deliveredOf, type Give, giveOf } from '../givePart';
import { numberOf, priceOf, useMoney } from '../number';
import { RecordLines, type RecordLine } from '../components/organisms/RecordLines';
import { DangerZone } from '../components/organisms/DangerZone';
import { Dialog } from '../components/organisms/Dialog';
import { SectionCard } from '../components/organisms/SectionCard';
import { textIn } from '../listSheet';
import { useCopy } from '../copies';
import { MapBox, mapUrlTyped } from './MapBox';
import { useDrivers } from '../sees';
import { usePhone } from '../usePhone';
import { PersonName } from '../components/atoms/PersonName';
import type { CodesNow } from '../codeNow';

/** The address a delivery request's customer was kept with, empty where there is none. */
export const addressOf = ({ customer }: DeliveryRequest) => textIn(customer.extra['address']);

/** The Google Maps link a delivery request's customer was kept with, empty where there is none or it is not a map link. */
export const mapUrlOf = ({ customer }: Pick<DeliveryRequest, 'customer'>) => {
  const url = textIn(customer.extra['mapUrl']);
  return mapUrlIsValid(url) ? url : '';
};

/** The map a driver is sent to: the customer's own link where there is one, else a Google Maps search for the address; none where there is no address. */
export const mapTarget = (url: string, address: string) =>
  url !== ''
    ? url
    : address.trim() === ''
      ? ''
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

/** A frame round the labelled block where it holds anything, given the customer's phone and address as one line:
 * a phone's information tab folds the block in it. The block then carries no label of its own, the frame's title being
 * it. */
export const CustomerFrame = createContext<((block: ReactNode, line: string) => ReactNode) | null>(
  null,
);

/** A customer as an order kept them: name and code, phone and address when there are any. The name is as written; `code` is the customer's code today where the page has it, else the one kept. */
export function CustomerBlock({
  customer,
  code = isWalkIn(customer) ? '' : customer.code,
  to,
  labelled = false,
  headed,
}: {
  customer: DeliveryRequest['customer'];
  code?: string;
  /** The customer's page, where whoever reads may open it: the name is its link. */
  to?: string | undefined;
  /** Each of the customer, the phone and the address a labelled row (`DetailField`), all drawn, as an order's information lists them. */
  labelled?: boolean;
  /** With `labelled`: what the page's head already says of this customer (their name, phone and address as the head draws them). Given, the name and any phone or address the head says again are left out, and the row of the customer holds only what the head lacks (their code, or the walk-in mark). Where the block would then say the code alone, nothing is drawn. */
  headed?: { phone: string; address: string };
}) {
  const { t } = useTranslation();
  const frame = useContext(CustomerFrame);
  const phone = textIn(customer.extra['phone']);
  const address = textIn(customer.extra['address']);
  const mapUrl = address === '' ? '' : mapUrlOf({ customer });
  if (labelled) {
    const walkIn = isWalkIn(customer);
    const phoneRow = phone !== '' && phone !== headed?.phone;
    const addressRow = address !== '' && address !== headed?.address;
    // The head names the customer and opens them: a block of their code alone says nothing more.
    if (headed !== undefined && !walkIn && !phoneRow && !addressRow && mapUrl === '') return null;
    const who = (
      <Stack gap={2}>
        {headed === undefined && <PersonName name={customer.name} to={to} />}
        {walkIn ? <Tag>{t('orders.walkIn')}</Tag> : <Text {...TYPE.caption}>{code}</Text>}
      </Stack>
    );
    const block = (
      <Stack gap="xs">
        {(headed === undefined || walkIn || code !== '') &&
          (frame === null ? <DetailField label={t('orders.customer')}>{who}</DetailField> : who)}
        {phoneRow && (
          <DetailField label={t('lists.columns.phone')}>
            <PhoneText phone={phone} />
          </DetailField>
        )}
        {addressRow && <DetailField label={t('lists.columns.address')} value={address} />}
        {mapUrl !== '' && <MapLink url={mapUrl} />}
      </Stack>
    );
    if (frame === null) return block;
    const line = [phone === '' ? '' : phoneShown(phone), address].filter((one) => one !== '');
    return frame(block, line.join(' · '));
  }
  return (
    <Stack gap={2}>
      <PersonName name={customer.name} to={to} />
      {isWalkIn(customer) ? <Tag>{t('orders.walkIn')}</Tag> : <Text {...TYPE.caption}>{code}</Text>}
      {phone !== '' && <PhoneText phone={phone} />}
      {address !== '' && <Text size="sm">{t('orders.address', { address })}</Text>}
      {mapUrl !== '' && <MapLink url={mapUrl} />}
    </Stack>
  );
}

/** The five headings of a record's goods, in the language drawn. */
export function useLineHeadings() {
  const { t } = useTranslation();
  return {
    product: t('orders.product'),
    unit: t('orders.unit'),
    price: t('orders.price'),
    quantity: t('orders.quantity'),
    amount: t('orders.amount'),
  };
}

/** The order's lines at the prices they were saved at, each marked with the price its product holds now where that has moved, as the form marks them. No order or `products` null marks none. */
export const movedOf = (doc: OrderDoc | null, products: readonly Product[] | null) =>
  new Map(
    (doc?.record.lines ?? []).flatMap((line) => {
      const now = products?.find((one) => one.id === line.productId)?.price;
      return now === undefined || now === line.price ? [] : [[line.productId, now] as const];
    }),
  );

/** An order line as the goods' row shows it, the one way for the table, the phone's read and the form: the "code · name", the quantity, its unit and price, the amount; given `moved` (the price its product holds now) a note says so, given `note` that note instead, and given `act` a press that removes the line; with `prices` false its grey line says the quantity alone and no note of a moved price is made. */
export function useLineRow(prices = true) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  return (
    line: OrderLine,
    more: { moved?: number; note?: string; act?: () => void; code?: string } = {},
  ): RecordLine => ({
    key: line.productId,
    name: `${more.code ?? line.code} · ${line.name}`,
    unit: line.unit,
    // A line of a product with no price holds neither price nor amount: its cells are empty, never 0.
    price: line.price === undefined ? '' : priceOf(line.price, i18n.language),
    quantity: numberOf(line.quantity, i18n.language),
    amount: line.amount === undefined ? '' : priceOf(line.amount, i18n.language),
    each:
      prices && line.price !== undefined
        ? t('orders.lineEach', {
            quantity: numberOf(line.quantity, i18n.language),
            unit: line.unit,
            price: money(line.price),
          })
        : `${numberOf(line.quantity, i18n.language)} ${line.unit}`,
    sum: line.amount === undefined ? '' : money(line.amount),
    note:
      more.note ??
      (!prices || more.moved === undefined
        ? undefined
        : t('orders.priceMoved', { price: priceOf(more.moved, i18n.language) })),
    act: more.act && {
      words: t('orders.remove'),
      label: t('orders.removeLine', { name: line.name }),
      onPress: more.act,
    },
  });
}

/** The lines as they were saved (their code as it is today, given `codes`), with the total under them: a table from 768, plain rows on a phone, and with `rows` plain rows at every width (a quick view's narrow panel), and with `totalLabel` the total's own words in place of "Total" (a delivery's money to collect). */
export function LinesTable({
  lines,
  total,
  zero,
  rows,
  totalLabel,
  codes,
  notes,
  prices = true,
  totalShown = prices,
}: {
  lines: readonly OrderLine[];
  /** The order's or delivery's total: none where a line holds no price. */
  total: number | undefined;
  /** The words drawn in place of a total of 0; left out, the money. */
  zero?: string;
  rows?: boolean;
  totalLabel?: string;
  /** What to say under a line, by product: how much of it was delivered. */
  notes?: ReadonlyMap<string, string>;
  /** Each product's code as it is today (`useCodesNow`); none draws the codes the lines kept. */
  codes?: CodesNow;
  /** Draw prices and amounts: off for a person who does not see prices, and where no line holds a price. */
  prices?: boolean;
  /** Draw the total: it follows `prices`, and a delivery's sum to collect is drawn to more people; never where there is none. */
  totalShown?: boolean;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const headings = useLineHeadings();
  const lineRow = useLineRow(prices);
  return (
    <RecordLines
      headings={headings}
      lines={lines.map((line) =>
        lineRow(line, {
          code: codes?.('products', { id: line.productId, code: line.code }),
          note: notes?.get(line.productId),
        }),
      )}
      rows={rows}
      prices={prices && lines.some((line) => line.price !== undefined)}
      totalShown={totalShown && total !== undefined}
      total={{
        label: totalLabel ?? t('orders.total'),
        amount: total === undefined ? '' : total === 0 && zero !== undefined ? zero : money(total),
      }}
    />
  );
}

/** Why a cancel is made: the reasons to choose from and "another reason" with a box for its own words. The reason it holds is the one chosen, or the words typed (none while nothing is chosen, or the box is empty). */
function useReason(reasons: readonly string[] | undefined) {
  const [chosen, setChosen] = useState('');
  const [typed, setTyped] = useState('');
  const reason = chosen === '' ? '' : chosen === OTHER ? typed.trim() : chosen;
  const form = reasons ? (
    <ReasonChoice
      reasons={reasons}
      chosen={chosen}
      typed={typed}
      onChosen={setChosen}
      onTyped={setTyped}
    />
  ) : null;
  return {
    form,
    // none where no reason is asked
    reason: reasons ? reason : undefined,
    ready: reasons === undefined || reason !== '',
  };
}

const OTHER = 'other';

/** The choice of a cancel's reason: one radio each, the last "another reason", whose box opens under it. */
function ReasonChoice({
  reasons,
  chosen,
  typed,
  onChosen,
  onTyped,
}: {
  reasons: readonly string[];
  chosen: string;
  typed: string;
  onChosen: (value: string) => void;
  onTyped: (words: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="xs">
      <Radio.Group label={t('orders.cancelWhy')} value={chosen} onChange={onChosen}>
        <Stack gap="xs" mt="xs">
          {reasons.map((reason) => (
            <ChoiceCard key={reason} value={reason} on={chosen === reason}>
              {reason}
            </ChoiceCard>
          ))}
          <ChoiceCard value={OTHER} on={chosen === OTHER}>
            {t('orders.reasonOther')}
          </ChoiceCard>
        </Stack>
      </Radio.Group>
      {chosen === OTHER && (
        <TextInput
          aria-label={t('orders.reasonTyped')}
          placeholder={t('orders.reasonTyped')}
          maxLength={CANCEL_REASON_MAX}
          value={typed}
          onChange={(event) => onTyped(event.currentTarget.value)}
        />
      )}
    </Stack>
  );
}

/** The reasons an order's cancel offers, in the words of whoever presses. */
export const orderReasons = (t: TFunction) => [
  t('orders.reasonChangedMind'),
  t('orders.reasonRefused'),
  t('orders.reasonOutOfStock'),
];

/** The reasons a delivery's cancel offers. */
export const deliveryReasons = (t: TFunction) => [
  t('orders.reasonAway'),
  t('orders.reasonRefused'),
  t('orders.reasonAddress'),
];

/** Whether a confirmed order was never given to a driver and a day: it was confirmed on a day (`confirmedOn`, which an order confirmed before that was added lacks), has no delivery and none was cancelled (`dropped`). */
export const neverGiven = (order: Order) =>
  order.state === 'confirmed' &&
  order.request === null &&
  order.dropped === undefined &&
  order.confirmedOn !== undefined &&
  !hasParts(order);

/** Whether a part of the order was delivered: what is left of it is given again or cancelled. */
export const hasParts = (order: Order) => (order.delivered?.length ?? 0) > 0;

/** What a confirmed order says of each line a part of it was delivered of: "Đã giao 6/10 cái", by product. */
export function useDeliveredNotes(order: Order) {
  const { t, i18n } = useTranslation();
  return new Map(
    [...deliveredOf(order)].map(([productId, { done, all, unit }]) => [
      productId,
      t('orders.deliveredOf', {
        done: numberOf(done, i18n.language),
        all: numberOf(all, i18n.language),
        unit,
      }),
    ]),
  );
}

/** How an order left with no company delivery, as one line ("Giao ngoài"): at the counter, or the carrier's name and its code where it has one; none for an order that did not. */
export function outsideLine(t: TFunction, order: Pick<Order, 'outside'>): string | undefined {
  const { outside } = order;
  if (outside === undefined) return undefined;
  if (outside.how === 'counter') return t('orders.outsideCounter');
  const carrier = t('orders.outsideCarrierIs', { carrier: outside.carrier });
  return outside.code === undefined
    ? carrier
    : `${carrier} · ${t('orders.outsideCodeIs', { code: outside.code })}`;
}

/** The words of how an order left outside that a search reads: the carrier's name and its code; none for the counter or an order that did not. */
export const outsideWords = (order: Pick<Order, 'outside'>): string[] =>
  order.outside?.how === 'carrier' ? [order.outside.carrier, order.outside.code ?? ''] : [];

/** Where the driver would be in a list, for an order that left outside: "Giao ngoài · tại quầy" or "Giao ngoài · {carrier}"; none for one that did not. */
export function outsideTag(t: TFunction, order: Pick<Order, 'outside'>): string | undefined {
  const { outside } = order;
  if (outside === undefined) return undefined;
  return outside.how === 'counter'
    ? t('orders.outsideAt')
    : t('orders.outsideWith', { carrier: outside.carrier });
}

/** What an order says where its delivery would be, when it has none: why a cancelled order was cancelled, why its delivery was (and that it can be given again), or that none was made. */
export function noRequestOf(t: TFunction, order: Order) {
  if (order.state === 'cancelled' && order.cancelReason !== undefined) {
    return t('orders.cancelledWhy', { reason: order.cancelReason });
  }
  const outside = outsideLine(t, order);
  if (outside !== undefined) return outside;
  const { dropped } = order;
  // Between its parts, or once its rest was cancelled, an order says what is true of the rest; the parts' own deliveries are listed by the page.
  if (hasParts(order)) {
    if (order.state === 'fulfilled') return t('orders.restCancelled');
    if (order.state === 'confirmed') {
      return dropped?.reason === undefined
        ? t('orders.restNotGiven')
        : `${t('orders.droppedWhy', { number: dropped.number, reason: dropped.reason })} ${t('orders.chooseAgain')}`;
    }
  }
  if (order.state !== 'confirmed' || neverGiven(order)) return t('orders.noRequest');
  return dropped?.reason === undefined
    ? t('orders.notSent')
    : `${t('orders.droppedWhy', { number: dropped.number, reason: dropped.reason })} ${t('orders.chooseAgain')}`;
}

/** The question of a cancel, asked once and apart from where it is pressed: a bottom sheet on a phone and a dialog from 768, its reasons (where `reasons` is given, its main waits until one is chosen or typed), the confirm in the danger tone and "Keep" beside it. The dialog stays up, its main running, until the outcome is in; it then closes itself (`onClose`), so a press again asks again. */
export function CancelAsk({
  asking,
  title,
  text,
  confirm,
  busy,
  reasons,
  keep,
  calm = false,
  onCancel,
  onClose,
}: {
  asking: boolean;
  title: string;
  text: string;
  confirm: string;
  busy: boolean;
  reasons?: readonly string[];
  /** The word of the press that leaves things as they are, where it is not "Giữ lại đơn hàng". */
  keep?: string;
  /** A step that is not a cancel (back to draft): the question in the warning tone, its main not red. */
  calm?: boolean;
  onCancel: (reason?: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const why = useReason(reasons);
  // The dialog pressed to cancel stays up, its main running, until the outcome is in.
  const [sent, setSent] = useState(false);
  if (!asking && sent) setSent(false);
  const over = asking && sent && !busy;
  useEffect(() => {
    if (over) onClose();
  }, [over, onClose]);
  return (
    <Dialog
      opened={asking && (!sent || busy)}
      onClose={onClose}
      title={title}
      sheet
      confirm={{
        tone: calm ? 'warning' : 'danger',
        icon: <IconCircleX size={ICON_SIZES.mark} />,
        lines: [text],
      }}
      acts={{
        main: {
          label: confirm,
          onClick: () => {
            setSent(true);
            onCancel(why.reason);
          },
          busy,
          disabled: !why.ready,
        },
        others: [{ label: keep ?? t('orders.keep'), onClick: onClose }],
        danger: !calm,
      }}
    >
      {why.form}
    </Dialog>
  );
}

/** The cancel an order and a request both draw, asked once. With `reasons` it asks why first, from those and "another reason", its main waits until one is given and the act is told it. On a phone it is the page's danger zone, folded at the page's end: its one red row says the act and why, and a press opens a bottom sheet that asks once (the confirm in the danger tone, "Keep" beside it); the sheet stays up, its main running, until the outcome is in, and the page says it. From 768 it is a card with the ask under its text: the act, then the confirm and "Keep". */
export function CancelPanel({
  title,
  text,
  confirm,
  busy,
  reasons,
  colour,
  onCancel,
}: {
  title: string;
  text: string;
  confirm: string;
  busy: boolean;
  /** The reasons to choose from, in the words of whoever presses; none asks no reason. */
  reasons?: readonly string[];
  /** The colour the company gave the cancel's button: the opening press wears it (a phone's danger row, the card's first press); the question and its last press keep their look. */
  colour?: FlowColour;
  onCancel: (reason?: string) => void;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const why = useReason(reasons);
  const [asking, setAsking] = useState(false);
  if (phone) {
    return (
      <>
        <DangerZone
          collapsible
          rows={[
            {
              title,
              line: text,
              icon: <IconCircleX size={ICON_SIZES.field} />,
              colour,
              onAct: () => setAsking(true),
            },
          ]}
        />
        <CancelAsk
          asking={asking}
          title={title}
          text={text}
          confirm={confirm}
          busy={busy}
          reasons={reasons}
          onCancel={onCancel}
          onClose={() => setAsking(false)}
        />
      </>
    );
  }
  return (
    <SectionCard record title={title}>
      <Stack gap="sm" align="flex-start">
        <Caption>{text}</Caption>
        {asking && why.form}
        {asking ? (
          <ActionRow>
            <ActionButton
              meaning="other"
              busy={busy}
              disabled={!why.ready}
              onClick={() => onCancel(why.reason)}
            >
              {confirm}
            </ActionButton>
            <ActionButton meaning="other" onClick={() => setAsking(false)}>
              {t('orders.keep')}
            </ActionButton>
          </ActionRow>
        ) : (
          <ActionButton
            meaning="other"
            actColour={colour ?? 'danger'}
            actIcon="circle-x"
            onClick={() => setAsking(true)}
          >
            {title}
          </ActionButton>
        )}
      </Stack>
    </SectionCard>
  );
}

/** The card that changes a waiting delivery's day: the day's box, taken from the day it has now, and one press, always
 * drawn, that waits until another day inside the days allowed is chosen. The day is the page's own (`day`), so a change
 * of width does not throw it away. Given `bare`, the box and its press alone, for a window whose title already says the act. */
export function MovePanel({
  title,
  bare,
  label,
  minDay,
  maxDay,
  current,
  day,
  busy,
  onDay,
  onMove,
}: {
  title: string;
  bare?: boolean;
  /** The box's own label. */
  label: string;
  /** The first and the last day the box takes (`sendableDays`). */
  minDay: string;
  maxDay: string;
  /** The day the delivery has now. */
  current: string;
  /** The day chosen: the current one until another is picked; '' for a box cleared. */
  day: string;
  busy: boolean;
  onDay: (day: string) => void;
  onMove: (day: string) => void;
}) {
  const { t } = useTranslation();
  const offered = day !== '' && day !== current && day >= minDay && day <= maxDay;
  const press = () => {
    if (offered) onMove(day);
  };
  const move = (event: SubmitEvent) => {
    event.preventDefault();
    press();
  };
  const boxes = (
    <Stack gap="sm" align="flex-start">
      <DayBox
        label={label}
        w="100%"
        maw={WIDTHS.field}
        minDate={minDay}
        maxDate={maxDay}
        value={day || null}
        onChange={(next) => onDay(next ?? '')}
      />
      <ActionButton
        meaning="other"
        submit={!bare}
        onClick={bare ? press : undefined}
        busy={busy}
        disabled={!offered}
      >
        {t('orders.moveDaySubmit')}
      </ActionButton>
    </Stack>
  );
  // A window is a form already, and a form cannot hold a form: there the box's Enter is the press.
  if (bare) {
    return (
      <Box
        onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
          if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return;
          event.preventDefault();
          press();
        }}
      >
        {boxes}
      </Box>
    );
  }
  return (
    <SectionCard record title={title}>
      <form onSubmit={move}>{boxes}</form>
    </SectionCard>
  );
}

/** The part of an order a give carries, by product and quantity; none is the whole rest. */
export type SendLines = { productId: string; quantity: number }[];

/** The address a delivery goes to, where it is not the order's own. */
export type SendPlace = { address: string; mapUrl?: string };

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
  /** The address the delivery goes to: '' the order's own, `p<n>` one of the customer's, `other` the one typed below with its map link. */
  const [placeKey, setPlaceKey] = useState('');
  const [placeText, setPlaceText] = useState('');
  const [placeMap, setPlaceMap] = useState('');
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
    placeKey,
    placeText,
    placeMap,
    onPlaceKey: setPlaceKey,
    onPlaceText: setPlaceText,
    onPlaceMap: setPlaceMap,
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
      setPlaceKey('');
      setPlaceText('');
      setPlaceMap('');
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
    enabled: customerId !== null && can(page.user, 'customers.canView'),
  });
  const { i18n } = useTranslation();
  const give = rest && giveOf(rest, choice.typed, i18n.language);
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
  // The addresses known, each once: the order's own (key '') first, then the customer's others; the one typed is `other`.
  const options = customer
    ? [
        ...(ownAddress === '' ? [] : [{ key: '', label: ownAddress, mapUrl: ownMap }]),
        ...others.map((one, at) => ({
          key: `p${at}`,
          label: one.address,
          mapUrl: one.mapUrl ?? '',
        })),
      ]
    : [];
  // With none known the boxes are there at once; else the first known is chosen until another choice is made.
  const key =
    options.length === 0
      ? 'other'
      : choice.placeKey === 'other' || options.some((one) => one.key === choice.placeKey)
        ? choice.placeKey
        : options[0].key;
  const typedPlace = choice.placeText.trim();
  // Typed text may be empty only where no address is known (the delivery then has none).
  const typedOk =
    (typedPlace === '' ? options.length === 0 : typedPlace.length <= ADDRESS_MAX) &&
    mapUrlTyped(choice.placeMap);
  const chosen = options.find((one) => one.key === key && key.startsWith('p'));
  const place =
    key === 'other'
      ? typedPlace === ''
        ? undefined
        : {
            address: typedPlace,
            ...(choice.placeMap.trim() ? { mapUrl: choice.placeMap.trim() } : {}),
          }
      : chosen
        ? { address: chosen.label, ...(chosen.mapUrl ? { mapUrl: chosen.mapUrl } : {}) }
        : undefined;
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
          },
    place,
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
    // The one judge the server uses: the box's bounds above only keep a person inside it.
    ready:
      driverId !== '' &&
      sendableOn(minDay, today, day) &&
      !disabled &&
      (give?.ready ?? true) &&
      (key !== 'other' || typedOk),
  };
}

/** Where a delivery goes: none known, the box and the map link's box at once (left empty, no address) with a line saying the customer has none saved; one known, a card with it and its map link and a press to type another (and one back); several, a list of cards to choose from (the first, the order's own, chosen until another is), whose last types a new one, its boxes right under the list. */
function PlaceBoxes({
  places,
}: {
  places: {
    options: readonly { key: string; label: string; mapUrl: string }[];
    key: string;
    text: string;
    map: string;
    onKey: (key: string) => void;
    onText: (text: string) => void;
    onMap: (url: string) => void;
  };
}) {
  const { t } = useTranslation();
  const { options } = places;
  const typing = places.key === 'other';
  const chosen = options.find((one) => one.key === places.key);
  // The choice's values are never empty: the order's own address (key '') is `own`.
  const valueOf = (key: string) => (key === '' ? 'own' : key);
  const boxes = (
    <Stack gap="sm" w="100%">
      <TextInput
        label={t('orders.placeText')}
        placeholder={t('orders.placeTyped')}
        autoComplete="off"
        maxLength={ADDRESS_MAX}
        value={places.text}
        onChange={(event) => places.onText(event.currentTarget.value)}
      />
      <MapBox
        value={places.map}
        onChange={places.onMap}
        tried
        shown={{ label: t('orders.placeLink'), placeholder: t('orders.placeLinkHint') }}
      />
    </Stack>
  );
  if (options.length === 0)
    return (
      <Stack gap="xs" w="100%">
        <Input.Label>{t('orders.place')}</Input.Label>
        {boxes}
        <Text {...TYPE.caption}>{t('orders.placeNone')}</Text>
      </Stack>
    );
  if (options.length === 1)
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
                {options[0].mapUrl !== '' && <MapLink url={options[0].mapUrl} />}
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
      {chosen && chosen.mapUrl !== '' && <MapLink url={chosen.mapUrl} />}
      {typing && boxes}
    </Stack>
  );
}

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
  /** Where the delivery goes: the addresses known (the order's own first, the customer's others; none, one or several) and `key` the one chosen, or `other` for one typed with its map link. None: no choice, as before. */
  places?: {
    options: readonly { key: string; label: string; mapUrl: string }[];
    key: string;
    text: string;
    map: string;
    onKey: (key: string) => void;
    onText: (text: string) => void;
    onMap: (url: string) => void;
  };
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
      else if (!stands.current.chosen) box.current?.querySelector<HTMLElement>('input')?.focus();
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
          icon={<IconUser size={ICON_SIZES.field} aria-hidden />}
          placeholder={t('orders.chooseDriver')}
          records={drivers.map((driver) => ({
            id: driver.id,
            name: driver.name,
            line: codeOrNotNamed(driver, t('staffNames.notNamed')),
            words: [driver.name, driver.code],
            phone: '',
          }))}
          value={driverId}
          onChange={onDriver}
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
          {give.boxes.map((line) => (
            <Stack key={line.productId} gap={4}>
              <Group wrap="nowrap" gap="sm" align="center">
                <Stack gap={0} className={classes.name}>
                  <Text {...SEND_WINDOW.partName} className={classes.wrap}>
                    {line.name}
                  </Text>
                  <Text {...TYPE.caption}>
                    {t('orders.giveLeft', {
                      quantity: numberOf(line.rest, language),
                      unit: line.unit,
                    })}
                  </Text>
                </Stack>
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
                  onChange={(event) => onQuantity?.(line.productId, event.currentTarget.value)}
                />
                <Text {...SEND_WINDOW.unit} w={SEND_WINDOW.unitW} className={classes.fixed}>
                  {line.unit}
                </Text>
              </Group>
              {line.bad && <FormMessage kind="error">{t('orders.quantityBad')}</FormMessage>}
            </Stack>
          ))}
        </Stack>
      )}
      {hint !== undefined && <Text {...TYPE.caption}>{hint}</Text>}
    </Stack>
  );
}

/** One of a delivered request's photos, drawn whole with its caption (who took it, when and how). A picture that never arrived says so in its own place. */
function ProofOne({
  photo,
  bare,
  phone,
  language,
}: {
  photo: DeliveryPhotoItem;
  bare?: boolean;
  phone: boolean;
  language: Language;
}) {
  const { t } = useTranslation();
  const [missing, setMissing] = useState(false);
  if (missing) return <FormMessage kind="warning">{t('orders.proofMissing')}</FormMessage>;
  const { taken } = photo;
  return (
    <Stack gap="xs">
      <Image
        src={photo.url}
        alt={t('orders.proofAlt')}
        radius="md"
        maw={bare && !phone ? PROOF_WIDTH : undefined}
        // On a phone a proof is drawn whole at no more than half the screen's height, so what follows it is in reach.
        mah={phone ? '50dvh' : undefined}
        fit={phone ? 'contain' : undefined}
        onError={() => setMissing(true)}
      />
      {taken && (
        <Text {...TYPE.caption}>
          {t(taken.source === 'file' ? 'orders.proofTakenFile' : 'orders.proofTaken', {
            name: taken.by,
            time: minuteOf(taken.at, language),
            day: dayOf(taken.at, language),
          })}
        </Text>
      )}
    </Stack>
  );
}

/** A delivered request's photos, drawn from the addresses its own route gives, stacked in the order kept, in a record's section (the register's open row on a phone, a card from 768). Given `fold`, on a phone the section is a fold, closed when the page opens, and the photos are read at its first opening. Given `bare`, the photos alone with no frame of their own, for a section that already holds them (from 768 each at most 420 wide). */
export function ProofPhotos({
  page,
  id,
  fold,
  bare,
}: {
  page: PageProps;
  id: string;
  fold?: boolean;
  bare?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = usePhone();
  const loaded = useLoad(['delivery-photo', id], () => page.api.getDeliveryPhoto(id), page, {
    fresh: true,
  });
  const photos = (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {loaded.data && (
        <Stack gap="md">
          {loaded.data.photos.map((photo, at) => (
            <ProofOne
              key={`${at}-${photo.url}`}
              photo={photo}
              bare={bare}
              phone={phone}
              language={language}
            />
          ))}
        </Stack>
      )}
    </Loaded>
  );
  if (bare) return photos;
  return (
    <SectionCard
      record
      fold={fold ? true : undefined}
      title={t('orders.proofTitle')}
      line={fold ? t('orders.proofLine') : undefined}
    >
      {photos}
    </SectionCard>
  );
}

/** A delivered note's proof: its photos, or for a note the office marked delivered in its driver's place, the line saying who and when (it has no photos). */
export function ProofOrMarked({
  page,
  request,
}: {
  page: PageProps;
  request: Pick<DeliveryRequest, 'id' | 'markedBy' | 'deliveredAt'>;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { markedBy, deliveredAt: at } = request;
  if (markedBy === undefined) return <ProofPhotos page={page} id={request.id} bare />;
  return (
    <Text>
      {t('orders.markedDelivered', {
        name: markedBy.name,
        time: minuteOf(at!, language),
        day: dayOf(at!, language),
      })}
    </Text>
  );
}

/** The widest a delivery's photo is drawn on the order's page from 768. */
const PROOF_WIDTH = WIDTHS.field;

/** The grey line of the goods' row: how many items and what they come to. */
export const linesLine = (t: TFunction, count: number, total: string | null) =>
  total === null
    ? t(count === 1 ? 'orders.linesCountOne' : 'orders.linesCount', { count })
    : t(count === 1 ? 'orders.linesHeldOne' : 'orders.linesHeld', { count, total });
