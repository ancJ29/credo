import {
  addQuantities,
  type AskedLine,
  type CustomField,
  can,
  CANCEL_REASON_MAX,
  type DeliveryRequest,
  isUnnamed,
  isWalkIn,
  type OrderCustomer,
  reasonsOf,
  mapUrlIsValid,
  pointOf,
  type Order,
  type OrderDoc,
  type OrderLine,
  type Product,
  LANGUAGES,
  type Language,
  picksShown,
  picksTable,
  restOf,
} from '@credo/shared';
import { useFirstRows } from '../useFirstRows';
import type { TFunction } from 'i18next';
import { Radio, Stack } from '@mantine/core';
import { IconCircleX } from '@tabler/icons-react';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES } from '../design-system/tokens';
import { MapLink } from '../components/atoms/MapLink';
import { ChoiceCard } from '../components/molecules/ChoiceCard';
import { deliveredOf } from '../givePart';
import { NAME_MARK, NamedIn } from '../components/atoms/PersonName';
import { type PageProps, useLoad } from '../page';
import { numberOf, priceOf, useMoney } from '../number';
import { RecordLines, type LineAct, type RecordLine } from '../components/organisms/RecordLines';
import { Dialog } from '../components/organisms/Dialog';
import { textIn } from '../listSheet';
import type { CodesNow } from '../codeNow';
import { SpokenInput } from './SpokenInput';

/** How a card and a tag say an order's customer: a walk-in buyer with no name is "Khách lẻ", said once. */
export function buyerCalled(t: TFunction, customer: OrderCustomer) {
  const unnamed = isUnnamed(customer);
  return {
    name: unnamed ? t('orders.walkIn') : customer.name,
    tag: isWalkIn(customer) && !unnamed ? t('orders.walkIn') : undefined,
  };
}

/** The address a delivery request's customer was kept with, empty where there is none. */
export const addressOf = ({ customer }: DeliveryRequest) => textIn(customer.extra['address']);

/** The Google Maps link a delivery request's customer was kept with, empty where there is none or it is not a map link. */
export const mapUrlOf = ({ customer }: { customer: { extra: Record<string, unknown> } }) => {
  const url = textIn(customer.extra['mapUrl']);
  return mapUrlIsValid(url) ? url : '';
};

/** The map a driver is sent to for a place as `extra` keeps it: at its point where one is pinned, else its own link,
 * else a Google Maps search for the address; none where there is none of the three. */
export const mapOf = (extra: Record<string, unknown>) => {
  const point = pointOf(extra);
  if (point) return `https://www.google.com/maps/search/?api=1&query=${point.lat},${point.lng}`;
  const url = mapUrlOf({ customer: { extra } });
  const address = textIn(extra['address']);
  if (url !== '') return url;
  return address.trim() === ''
    ? ''
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
};

/** A customer's address as a quick view says it: the words with the way to the map under them; nothing where there is neither. */
export function addressWithMap(customer: { extra: Record<string, unknown> }) {
  const address = textIn(customer.extra['address']);
  const map = mapOf(customer.extra);
  return map === '' ? undefined : (
    <>
      {address}
      <MapLink url={map} />
    </>
  );
}

/** `mapOf` of a place that has a map of its own, a point or a link: none for an address in words alone, which a page
 * that shows the words draws no link beside. */
export const ownMapOf = (extra: Record<string, unknown>) =>
  pointOf(extra) || mapUrlOf({ customer: { extra } }) !== '' ? mapOf(extra) : '';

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
export function useLineRow(prices = true, fields?: readonly CustomField[]) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  return (
    line: OrderLine,
    more: {
      moved?: number;
      note?: string;
      /** Said under the line's picks: what was delivered of it and what is left. */
      after?: string | undefined;
      act?: () => void;
      code?: string;
      /** What was counted missing of the line: its quantity then says what is there of what was ordered. */
      short?: AskedLine | undefined;
      to?: string | undefined;
      /** Said in place of the line's own picks (a form's "nothing picked yet"). */
      picks?: string[] | undefined;
      open?: LineAct | undefined;
    } = {},
  ): RecordLine => {
    const short = more.short;
    const said = (quantity: number) =>
      short
        ? `${numberOf(addQuantities(quantity, -short.quantity), i18n.language)}/${numberOf(quantity, i18n.language)}`
        : numberOf(quantity, i18n.language);
    return {
      key: line.productId,
      name: `${more.code ?? line.code} · ${line.name}`,
      to: more.to,
      unit: line.unit,
      // A line of a product with no price holds neither price nor amount: its cells are empty, never 0.
      price: line.price === undefined ? '' : priceOf(line.price, i18n.language),
      quantity: said(line.quantity),
      short: short !== undefined,
      amount: line.amount === undefined ? '' : priceOf(line.amount, i18n.language),
      each:
        prices && line.price !== undefined
          ? t('orders.lineEach', {
              quantity: said(line.quantity),
              unit: line.unit,
              price: money(line.price),
            })
          : `${said(line.quantity)} ${line.unit}`,
      sum: line.amount === undefined ? '' : money(line.amount),
      note:
        more.note ??
        (!prices || more.moved === undefined
          ? undefined
          : t('orders.priceMoved', { price: priceOf(more.moved, i18n.language) })),
      after:
        more.after ??
        (short && !line.picks
          ? t('orders.countShort', { n: numberOf(short.quantity, i18n.language) })
          : undefined),
      act: more.act && {
        words: t('orders.remove'),
        label: t('orders.removeLine', { name: line.name }),
        onPress: more.act,
      },
      picks:
        more.picks ??
        (line.picks && picksTable(line.picks, i18n.language as Language, fields, short?.cells)),
      open: more.open,
    };
  };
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
  productTo,
  unitUnder,
  fields,
  short,
}: {
  /** What was counted missing, by product. */
  short?: ReadonlyMap<string, AskedLine>;
  /** The products' own fields, whose options order a picked line's columns. */
  fields?: readonly CustomField[] | undefined;
  /** The unit under the name and no least width, so long names wrap and the quantity is always in view. */
  unitUnder?: boolean;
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
  /** Each line's product page, where whoever reads may open products. */
  productTo?: (productId: string) => string | undefined;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const headings = useLineHeadings();
  const lineRow = useLineRow(prices, fields);
  const first = useFirstRows(lines.length);
  return (
    <RecordLines
      unitUnder={unitUnder}
      more={first.more}
      headings={headings}
      lines={lines.slice(0, first.shown).map((line) =>
        lineRow(line, {
          code: codes?.('products', { id: line.productId, code: line.code }),
          after: notes?.get(line.productId),
          short: short?.get(line.productId),
          to: productTo?.(line.productId),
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

/** Why a cancel is made: the reasons to choose from and "another reason" with a box for its own words. The reason it holds is the one chosen, or the words typed (none while nothing is chosen, or the box is empty). `unasked` leaves the question to a reader's voice, where the press above has said it; `spoken` lets the words be said on a phone; `asks` is the question where it is not a cancel's. */
export function useReason(
  reasons: readonly string[] | undefined,
  unasked = false,
  spoken = false,
  asks?: string,
) {
  const [chosen, setChosen] = useState('');
  const [typed, setTyped] = useState('');
  const reason = chosen === '' ? '' : chosen === OTHER ? typed.trim() : chosen;
  const form = reasons ? (
    <ReasonChoice
      reasons={reasons}
      chosen={chosen}
      typed={typed}
      unasked={unasked}
      spoken={spoken}
      asks={asks}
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

/** The value of "another reason": its leading space keeps it apart from any reason a company saves, which is trimmed. */
const OTHER = ' other';

/** The choice of a cancel's reason: one radio each, the last "another reason", whose box opens under it. */
function ReasonChoice({
  reasons,
  chosen,
  typed,
  unasked,
  spoken,
  asks,
  onChosen,
  onTyped,
}: {
  reasons: readonly string[];
  chosen: string;
  typed: string;
  unasked: boolean;
  spoken: boolean;
  asks: string | undefined;
  onChosen: (value: string) => void;
  onTyped: (words: string) => void;
}) {
  const { t } = useTranslation();
  const question = asks ?? t('orders.cancelWhy');
  return (
    <Stack gap="xs">
      <Radio.Group
        {...(unasked ? { 'aria-label': question } : { label: question })}
        value={chosen}
        onChange={onChosen}
      >
        <Stack gap="xs" mt={unasked ? undefined : 'xs'}>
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
        <SpokenInput
          aria-label={t('orders.reasonTyped')}
          placeholder={t('orders.reasonTyped')}
          maxLength={CANCEL_REASON_MAX}
          spoken={spoken}
          value={typed}
          onChange={onTyped}
        />
      )}
    </Stack>
  );
}

/** credo's own reasons, by their word's key: an order's cancel, and a delivery that could not be made. */
const ORDER_REASONS = [
  'orders.reasonChangedMind',
  'orders.reasonRefused',
  'orders.reasonOutOfStock',
] as const;
const DELIVERY_REASONS = [
  'orders.reasonAway',
  'orders.reasonRefused',
  'orders.reasonAddress',
] as const;

/** The reasons offered: the company's saved list, else credo's. A saved line that is one of credo's own in either language
 * is read as credo's still, in the reader's: a save keeps the saver's words for the lines they did not touch. */
const reasonsIn = (
  t: TFunction,
  standard: typeof ORDER_REASONS | typeof DELIVERY_REASONS,
  saved: readonly string[] | undefined,
) => {
  const read = saved?.map((one) => {
    const own = standard.find((key) => LANGUAGES.some((lng) => t(key, { lng }) === one));
    return own === undefined ? one : t(own);
  });
  return [
    ...new Set(
      reasonsOf(
        read,
        standard.map((key) => t(key)),
      ),
    ),
  ];
};

/** The reasons an order's cancel offers (`reasonsIn`). */
export const orderReasons = (t: TFunction, saved?: readonly string[]) =>
  reasonsIn(t, ORDER_REASONS, saved);

/** The reasons a delivery's cancel offers (`reasonsIn`). */
export const deliveryReasons = (t: TFunction, saved?: readonly string[]) =>
  reasonsIn(t, DELIVERY_REASONS, saved);

/** Whether a confirmed order was never given to a driver and a day: it was confirmed on a day (`confirmedOn`, which an order confirmed before that was added lacks), has no delivery and none was cancelled (`dropped`). */
export const neverGiven = (order: Order) =>
  order.state === 'confirmed' &&
  order.request === null &&
  order.dropped === undefined &&
  order.confirmedOn !== undefined &&
  !hasParts(order);

/** Whether a part of the order was delivered: what is left of it is given again or cancelled. */
export const hasParts = (order: Order) => (order.delivered?.length ?? 0) > 0;

/** What a confirmed order says of each line a part of it was delivered of: "Đã giao 6/10 cái", by product; a picked
 * line with something left says what, on a line of its own. */
export function useDeliveredNotes(order: Order) {
  const { t, i18n } = useTranslation();
  const rest = new Map(restOf(order).map(({ productId, picks }) => [productId, picks]));
  const ordered = new Map(order.lines.map(({ productId, picks }) => [productId, picks?.cells]));
  return new Map(
    [...deliveredOf(order)].map(([productId, { done, all, unit }]) => {
      const said = t('orders.deliveredOf', {
        done: numberOf(done, i18n.language),
        all: numberOf(all, i18n.language),
        unit,
      });
      const left = rest.get(productId);
      if (!left) return [productId, said];
      const cells = picksShown(left, i18n.language as Language, ordered.get(productId)).join(' · ');
      return [productId, `${said}\n${t('orders.pickLeft', { cells })}`];
    }),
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

/** What an order says where its delivery would be, when it has none: how it left outside, why its delivery was cancelled (and that it can be given again), or that none was made. */
export function noRequestOf(t: TFunction, order: Order) {
  const outside = outsideLine(t, order);
  if (outside !== undefined) return outside;
  const { dropped } = order;
  // Between its parts, or once its rest was cancelled, an order says what is true of the rest; the parts' own deliveries are listed by the page.
  if (hasParts(order)) {
    if (order.state === 'fulfilled') return t('orders.restCancelled');
    if (order.state === 'confirmed') {
      return dropped?.reason === undefined
        ? t('orders.restNotGiven')
        : t('orders.droppedWhy', { number: dropped.number, reason: dropped.reason });
    }
  }
  // a note is said to be cancelled only where the order keeps that it was
  if (order.state !== 'confirmed' || dropped === undefined) return t('orders.noRequest');
  return dropped.reason === undefined
    ? t('orders.notSent')
    : t('orders.droppedWhy', { number: dropped.number, reason: dropped.reason });
}

/** `noRequestOf` as it is drawn: where it says a delivery was cancelled, that note's number is its link, for whoever may
 * open delivery notes. The order keeps the number alone, so the note is found by its cancel's line in the order's history. */
export function NoRequest({
  page,
  order,
  onClick,
}: {
  page: PageProps;
  order: Order;
  onClick?: () => void;
}) {
  const { t } = useTranslation();
  const said = noRequestOf(t, order);
  const { dropped } = order;
  const lost =
    dropped?.reason !== undefined &&
    said === t('orders.droppedWhy', { number: dropped.number, reason: dropped.reason });
  const history = useLoad(
    ['order-history', order.id, dropped?.number],
    () => page.api.orderHistory(order.id),
    page,
    { enabled: lost && can(page.user, 'deliveries.canView') && can(page.user, 'orders.canView') },
  );
  // the newest cancel is the lost note's
  const id = history.data?.lines.find((act) => act.action === 'delivery.cancel')?.delivery;
  if (!lost || id === undefined) return said;
  return (
    <NamedIn
      quiet
      sentence={t('orders.droppedWhy', { number: NAME_MARK, reason: dropped.reason })}
      name={dropped.number}
      to={`/deliveries/${id}`}
      onClick={onClick}
    />
  );
}

/** The question of a cancel, asked once and apart from where it is pressed: a bottom sheet on a phone and a dialog from 768, its reasons (where `reasons` is given, its main waits until one is chosen or typed), the confirm in the danger tone and "Keep" beside it. The dialog stays up, its main running, until the outcome is in; it then closes itself (`onClose`), so a press again asks again. */
export function CancelAsk({
  asking,
  title,
  subject,
  text,
  more,
  confirm,
  busy,
  reasons,
  keep,
  calm = false,
  icon,
  onCancel,
  onClose,
}: {
  asking: boolean;
  title: string;
  /** The record the question is about: its number and whose it is. */
  subject?: string;
  text: string;
  /** A second line of what the act will do. */
  more?: string | undefined;
  confirm: string;
  busy: boolean;
  reasons?: readonly string[];
  /** The word of the press that leaves things as they are, where it is not "Giữ lại đơn hàng". */
  keep?: string;
  /** A step that is not a cancel (back to draft): the question in the warning tone, its main not red. */
  calm?: boolean;
  /** The question's own icon, where the act is not a cancel. */
  icon?: ReactNode;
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
      subject={subject}
      sheet
      confirm={{
        tone: calm ? 'warning' : 'danger',
        icon: icon ?? <IconCircleX size={ICON_SIZES.mark} />,
        lines: more === undefined ? [text] : [text, more],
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

/** The grey line of the goods' row: how many items and what they come to. */
export const linesLine = (t: TFunction, count: number, total: string | null) =>
  total === null
    ? t(count === 1 ? 'orders.linesCountOne' : 'orders.linesCount', { count })
    : t(count === 1 ? 'orders.linesHeldOne' : 'orders.linesHeld', { count, total });
