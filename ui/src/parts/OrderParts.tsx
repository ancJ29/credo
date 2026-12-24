import {
  CANCEL_REASON_MAX,
  type DeliveryRequest,
  isWalkIn,
  type Language,
  mapUrlIsValid,
  type Order,
  type OrderDoc,
  type OrderLine,
  phoneShown,
  type Product,
  type DeliveryPhotoItem,
} from '@credo/shared';
import type { TFunction } from 'i18next';
import { Box, Image, Radio, Stack, Text, TextInput } from '@mantine/core';
import { DayBox } from './DayBox';
import { ActionButton } from '../components/atoms/ActionButton';
import { MapLink } from '../components/atoms/MapLink';
import { IconCircleX } from '@tabler/icons-react';
import {
  createContext,
  type ReactNode,
  type KeyboardEvent,
  type SubmitEvent,
  useContext,
  useEffect,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { dayOf, minuteOf } from '../day';
import { Loaded } from '../frame/Loaded';
import { type PageProps, useLoad } from '../page';
import { ICON_SIZES, TYPE, WIDTHS } from '../design-system/tokens';
import { Tag } from '../components/atoms/Tag';
import { ChoiceCard } from '../components/molecules/ChoiceCard';
import { PhoneText } from '../components/molecules/PhoneText';
import { DetailField } from '../components/molecules/DetailField';
import { FormMessage } from '../components/molecules/FormMessage';
import { deliveredOf } from '../givePart';
import { numberOf, priceOf, useMoney } from '../number';
import { RecordLines, type RecordLine } from '../components/organisms/RecordLines';
import { Dialog } from '../components/organisms/Dialog';
import { SectionCard } from '../components/organisms/SectionCard';
import { textIn } from '../listSheet';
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

/** One of a delivered request's photos, drawn whole with its caption (who took it, when and how). A picture that never arrived says so in its own place. */
function ProofOne({
  photo,
  phone,
  language,
}: {
  photo: DeliveryPhotoItem;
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
        maw={phone ? undefined : PROOF_WIDTH}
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

/** A delivered request's photos, drawn from the addresses its own route gives, stacked in the order kept, with no frame of their own: the section that holds them draws it (from 768 each at most 420 wide). */
export function ProofPhotos({ page, id }: { page: PageProps; id: string }) {
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = usePhone();
  const loaded = useLoad(['delivery-photo', id], () => page.api.getDeliveryPhoto(id), page, {
    fresh: true,
  });
  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {loaded.data && (
        <Stack gap="md">
          {loaded.data.photos.map((photo, at) => (
            <ProofOne key={`${at}-${photo.url}`} photo={photo} phone={phone} language={language} />
          ))}
        </Stack>
      )}
    </Loaded>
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
  if (markedBy === undefined) return <ProofPhotos page={page} id={request.id} />;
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
