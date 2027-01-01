import {
  type CustomField,
  can,
  type DeliveryDoc,
  type DeliveryRequest,
  type FlowColour,
  type FlowIcon,
  type Language,
  type OrderAction,
  type OrderCustomer,
  type OrderDoc,
  type OrderHistoryReply,
  orderDayOf,
  phoneShown,
  picksTable,
} from '@credo/shared';
import { useFirstRows } from '../useFirstRows';
import { Group, Stack, Text } from '@mantine/core';
import { IconCircleX, IconClock, IconPackageExport } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import classes from './DeliveryNote.module.css';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionMenu, type MenuAct } from '../components/atoms/ActionMenu';
import { IconAction } from '../components/atoms/IconAction';
import { DetailField } from '../components/molecules/DetailField';
import { NoteMark } from '../components/atoms/NoteMark';
import { Tag } from '../components/atoms/Tag';
import { NAME_MARK, NamedIn, PersonName } from '../components/atoms/PersonName';
import { CustomerBox } from '../components/atoms/CustomerBox';
import { LineRows, type LineRow } from '../components/atoms/LineRows';
import { PicksTable } from '../components/molecules/PicksTable';
import { TitleRow } from '../components/molecules/TitleRow';
import { ToneBox } from '../components/atoms/ToneBox';
import { flowIconNode, ICON_SIZES, TYPE } from '../design-system/tokens';
import { dayOf, minuteOf, shownDay, timeOn } from '../day';
import { useCollectWords, useMoney, numberOf } from '../number';
import { textIn } from '../listSheet';
import { type PageProps, useLoad } from '../page';
import { customerPathFor, productPathFor, staffPathFor } from './personPaths';
import type { CodesNow } from '../codeNow';
import { useStatusWords } from '../flow';
import { isLate, isUrgent } from '../deliveryMarks';
import { initialsOf } from './OrderHead';
import { buyerCalled } from './OrderParts';

/** The words a delivery note's state falls back on where the company gave none: its colour and its icon, as the status box draws them. */
const BOX_OF = {
  waiting: { colour: 'hue-9', icon: <IconClock size={ICON_SIZES.button} aria-hidden /> },
  delivered: {
    colour: 'success',
    icon: <IconPackageExport size={ICON_SIZES.button} aria-hidden />,
  },
  cancelled: { colour: 'danger', icon: <IconCircleX size={ICON_SIZES.button} aria-hidden /> },
} as const satisfies Record<DeliveryRequest['state'], { colour: FlowColour; icon: ReactNode }>;

/** A number written inside a sentence with its hyphens non-breaking, so it never breaks across two lines. */
const whole = (text: string) => text.replaceAll('-', '\u2011');

/** The head of a delivery note's page: the number (with its "⋯" menu where given), the badge with its marks, then the order's line. */
export function NoteHead({
  request,
  today,
  badge,
  menu,
  loneAct,
  order,
  dayWords,
  dayChanged,
  delivered,
}: {
  request: DeliveryRequest;
  today: string;
  badge: ReactNode;
  /** The "⋯" menu's acts; the office's page leaves them to its top row. */
  menu?: MenuAct[];
  /** A menu of one act alone is drawn as that act's own button, not "⋯". */
  loneAct?: boolean;
  /** The order's line, under the badge: the driver's own page leaves it out. */
  order?: ReactNode;
  /** The day line of the driver's own page, in their words ("Ngày giao: hôm nay"): the office's page says the day in its information. */
  dayWords?: string;
  /** The day changed since the driver last opened the note: "Vừa đổi" stands beside the day line. */
  dayChanged?: boolean | undefined;
  /** When a delivered note was delivered, after the badge (`deliveredWords`). */
  delivered?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="xs">
      <Group justify="space-between" wrap="nowrap" align="flex-start" gap="sm">
        <div className={classes.grow}>
          <TitleRow
            title={t('orders.requestTitle', { number: request.number })}
            whole={request.number}
            level="page"
          />
        </div>
        {menu === undefined ? null : loneAct && menu.length === 1 ? (
          <IconAction
            framed
            label={menu[0].label}
            icon={menu[0].icon}
            onClick={menu[0].onClick}
            disabled={menu[0].disabled}
          />
        ) : (
          <ActionMenu label={t('orders.requestActs')} acts={menu} />
        )}
      </Group>
      <Group gap="xs" align="center">
        {badge}
        {isLate(request, today) && <NoteMark kind="late" />}
        {isUrgent(request) && <NoteMark kind="urgent" />}
        {dayWords !== undefined &&
          (dayChanged ? (
            // held together, so that the mark never takes a line away from its day
            <Group gap="xs" wrap="nowrap">
              <Text {...TYPE.caption}>{dayWords}</Text>
              <NoteMark kind="changed" />
            </Group>
          ) : (
            <Text {...TYPE.caption}>{dayWords}</Text>
          ))}
        {delivered !== undefined && <Text {...TYPE.caption}>{delivered}</Text>}
      </Group>
      {order !== undefined && <Text {...TYPE.caption}>{order}</Text>}
    </Stack>
  );
}

/** The order's line, "Từ đơn **number**", the number a link where the reader may open the order. */
export function noteOrder(t: TFunction, request: DeliveryRequest, mayOpenOrder: boolean) {
  return (
    <NamedIn
      sentence={t('orders.lineOrder', { name: NAME_MARK })}
      name={request.order.number}
      to={mayOpenOrder ? `/orders/${request.order.id}` : undefined}
    />
  );
}

/** The customer's card: their circle of letters, their name (a link where the reader may open them), the address and the phone each on its own line, nothing cut, and under them `acts` ("Gọi khách" and "Bản đồ", `CallAndMap`). */
export function CustomerCard({
  page,
  customer,
  acts,
  joined = false,
}: {
  page: PageProps;
  customer: OrderCustomer;
  acts: ReactNode;
  /** The address and the phone in one run: an order's page on a phone, where the destination is not the subject. */
  joined?: boolean;
}) {
  const { t } = useTranslation();
  const phone = textIn(customer.extra['phone']);
  const address = textIn(customer.extra['address']);
  const number = phone === '' ? '' : phoneShown(phone);
  const parts = [address, number].filter((part) => part !== '');
  const called = buyerCalled(t, customer);
  return (
    <CustomerBox
      letters={initialsOf(called.name)}
      name={
        <Group gap="xs">
          <PersonName name={called.name} to={customerPathFor(page.user, customer)} />
          {called.tag && <Tag>{called.tag}</Tag>}
        </Group>
      }
      lines={joined && parts.length > 0 ? [parts.join(' · ')] : parts}
      whole={joined ? number : undefined}
      acts={acts}
    />
  );
}

/** The box that says where the note stands, in the status's tint: its icon, its title in bold and a line under it. Given a `glyph`, that is drawn in place of the icon (the driver's "Chưa gửi được", a danger with an alert). */
export function StatusBox({
  state,
  colour,
  icon,
  glyph,
  title,
  line,
  role,
}: {
  state: DeliveryRequest['state'];
  /** The company's colour for the status, or none: the state's own is drawn. */
  colour: FlowColour | undefined;
  /** The company's icon for the status, or none: the state's own is drawn. */
  icon: FlowIcon | undefined;
  glyph?: ReactNode;
  title: string;
  line?: ReactNode;
  /** `alert` where the box is news the reader must act on. */
  role?: 'alert';
}) {
  return (
    <ToneBox
      stepColour={colour ?? BOX_OF[state].colour}
      icon={
        glyph ??
        (icon === undefined ? undefined : flowIconNode(icon, ICON_SIZES.button)) ??
        BOX_OF[state].icon
      }
      title={title}
      line={line}
      alert={role === 'alert'}
      state={state}
    />
  );
}

/** The acts after which a cancelled note's order is not to be given again: given (to anyone), delivered or cancelled. */
const SETTLES_ORDER: readonly OrderAction[] = [
  'order.confirm',
  'order.send',
  'order.outside',
  'order.delivered',
  'order.cancel',
  'delivery.deliver',
];

/** What of a cancelled note's story its order's history holds: the line of this note's own cancel, and whether the order may
 * still be given again, which no line after it says otherwise (the lines are the newest first). A history that names no
 * cancel of this note (a back end that does not say which delivery) holds neither. */
function cancelOf(history: OrderHistoryReply | null, id: string) {
  const lines = history?.lines ?? [];
  const at = lines.findIndex((act) => act.action === 'delivery.cancel' && act.delivery === id);
  if (at < 0) return { act: undefined, again: false };
  return {
    act: lines[at],
    again: !lines.slice(0, at).some((later) => SETTLES_ORDER.includes(later.action)),
  };
}

/** When a delivered note was delivered, and who marked it where the office did; none for any other note, or one that
 * holds no time. */
export function deliveredWords(
  t: TFunction,
  request: DeliveryRequest,
  language: Language,
  /** Who reads: who marked it is a link to their page for whoever may open staff. */
  user: PageProps['user'],
) {
  const at = request.deliveredAt;
  if (request.state !== 'delivered' || at === undefined) return undefined;
  const when = { time: minuteOf(at, language), day: dayOf(at, language) };
  const { markedBy } = request;
  if (!markedBy) return t('orders.deliveredAt', when);
  return (
    <NamedIn
      quiet
      sentence={t('orders.markedDelivered', { name: NAME_MARK, ...when })}
      name={markedBy.name}
      to={markedBy.id === null ? undefined : staffPathFor(user, markedBy.id)}
    />
  );
}

/** The box of a cancelled note: its reason, and who cancelled it and when, read from its order's history where it can be
 * read. A waiting note and a delivered one have none: their badge's line says where they stand. */
export function NoteStatusBox({ page, doc }: { page: PageProps; doc: DeliveryDoc }) {
  const words = useStatusWords(page);
  const request = doc.record;
  if (request.state !== 'cancelled') return null;
  return (
    <CancelledBox
      page={page}
      order={request.order}
      version={doc.v}
      reason={request.cancelReason}
      day={request.day}
      of={(history) => cancelOf(history, request.id)}
      colour={words.colourOf('request', request)}
      icon={words.iconOf('request', request)}
    />
  );
}

/** The same box for a cancelled order, under its head. */
export function OrderCancelledBox({ page, doc }: { page: PageProps; doc: OrderDoc }) {
  const words = useStatusWords(page);
  const order = doc.record;
  return (
    <CancelledBox
      page={page}
      order={order}
      version={doc.v}
      reason={order.cancelReason}
      day={orderDayOf(order)}
      of={(history) => ({
        act: history?.lines.find((act) => act.action === 'order.cancel'),
        again: false,
      })}
      colour={words.colourOf('order', order)}
      icon={words.iconOf('order', order)}
    />
  );
}

function CancelledBox({
  page,
  order,
  version,
  reason,
  day,
  of,
  colour,
  icon,
}: {
  page: PageProps;
  /** The order whose history says who cancelled. */
  order: { id: string; number: string };
  version: string;
  reason: string | undefined;
  /** The record's own day: a time on another day says its date too. */
  day: string;
  /** The line of this record's cancel in that history, and whether the order may be given again. */
  of: (history: OrderHistoryReply | null) => ReturnType<typeof cancelOf>;
  colour: FlowColour | undefined;
  icon: FlowIcon | undefined;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  // The order's history says who cancelled and when; a page that may not read it asks nothing and says the reason alone.
  const history = useLoad(
    ['order-history', order.id, version],
    () => page.api.orderHistory(order.id),
    page,
    { enabled: can(page.user, 'orders.canView') },
  );
  const { act, again: open } = of(history.data);
  const when = act === undefined ? undefined : Date.parse(act.at);
  const who =
    act === undefined || when === undefined || Number.isNaN(when)
      ? null
      : act.byClose === true
        ? t('orders.cancelByClose', { day: shownDay(day, language) })
        : act.byDriver === true
          ? t('orders.cancelByDriver', {
              name: NAME_MARK,
              time: timeOn(when, day, language),
            })
          : t('orders.cancelByOffice', {
              name: NAME_MARK,
              time: timeOn(when, day, language),
            });
  const again = open ? t('orders.cancelAgain', { number: order.number }) : null;
  // The name in the line is who cancelled it, the owner's in words: a link where the history names a person.
  const name = act?.by ?? t('history.owner');
  const said = [who, again].filter((part) => part !== null).join(' ');
  // A line that names nobody (a day's close) has no place for a link.
  const to =
    act?.byId === undefined || !said.includes(NAME_MARK)
      ? undefined
      : staffPathFor(page.user, act.byId);
  // With no reason and nobody to name, the badge above has said all there is.
  if (reason === undefined && said === '') return null;
  return (
    <StatusBox
      state="cancelled"
      colour={colour}
      icon={icon}
      title={
        reason === undefined ? t('orders.boxCancelledNone') : t('orders.boxCancelled', { reason })
      }
      line={
        to === undefined ? (
          whole(said.replace(NAME_MARK, () => name))
        ) : (
          <NamedIn quiet sentence={whole(said)} name={name} to={to} />
        )
      }
    />
  );
}

/** The "Thông tin" tab: the day (with its change's pencil) and the driver side by side, the customer's card, the memo for the driver and the money to collect. */
export function NoteInfo({
  day,
  onMoveDay,
  driver,
  onChangeDriver,
  customer,
  driverNote,
  own,
  total,
  collects,
}: {
  day: string;
  /** The change of the day, a pencil right beside it: given to whom may change it. */
  onMoveDay?: (() => void) | undefined;
  /** The driver's name, a link where `to` says the reader may open them. */
  driver: { name: string; to?: string | undefined };
  /** The change of the driver, a pencil beside them: given to whom may change it. */
  onChangeDriver?: (() => void) | undefined;
  /** The customer's card, with what the page puts under it. */
  customer: ReactNode;
  /** The delivery's memo for its driver, as the page draws it (`useDriverNote`'s `field`). */
  driverNote?: ReactNode;
  /** The note's own values, as the page draws them (`NoteOwn`). */
  own?: ReactNode;
  /** What there is to collect (`toCollectOf`): none where a line holds no price, and then there is nothing to say. */
  total: number | undefined;
  collects: boolean;
}) {
  const { t, i18n } = useTranslation();
  const collectWords = useCollectWords();
  return (
    <Stack gap="md">
      <div className={classes.pair}>
        <DetailField
          label={t('orders.noteDay')}
          value={shownDay(day, i18n.language as Language)}
          act={onMoveDay && { words: t('orders.moveDay'), onPress: onMoveDay, pencil: true }}
        />
        <DetailField
          label={t('orders.driver')}
          value={<PersonName name={driver.name} to={driver.to} />}
          act={
            onChangeDriver && {
              words: t('driverChange.change'),
              onPress: onChangeDriver,
              pencil: true,
            }
          }
        />
      </div>
      {customer}
      {driverNote}
      {own}
      {collects && total !== undefined && (
        <Group justify="space-between" wrap="nowrap" align="baseline">
          <Text {...TYPE.caption}>{t('orders.collectTotal')}</Text>
          <Text {...TYPE.credential} className={classes.figure}>
            {collectWords(total)}
          </Text>
        </Group>
      )}
    </Stack>
  );
}

/** The "Sản phẩm" tab: a row a line, its name over "quantity unit × price" and its amount at the right (with no price,
 * the quantity and its unit at the right and nothing under the name), and where the reader sees the total, its own row last. */
export function NoteLines({
  request,
  codes,
  prices,
  totalShown,
  user,
  fields,
}: {
  /** The products' own fields, whose options order a picked line's columns. */
  fields?: readonly CustomField[] | undefined;
  /** Who reads: each good is a link to its product for whoever may open products; left out, words. */
  user?: PageProps['user'];
  request: DeliveryRequest;
  codes: CodesNow;
  prices: boolean;
  totalShown: boolean;
}) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const first = useFirstRows(request.lines.length);
  const rows: LineRow[] = request.lines.map((line) => {
    const quantity = numberOf(line.quantity, i18n.language);
    // With no price the quantity is what the row is read for, so it stands at the row's end.
    const sum = prices && line.amount !== undefined ? money(line.amount) : undefined;
    return {
      key: line.productId,
      name: (
        <PersonName
          quiet
          name={`${codes('products', { id: line.productId, code: line.code })} · ${line.name}`}
          to={user && productPathFor(user, line.productId)}
        />
      ),
      line:
        sum === undefined
          ? undefined
          : t('orders.lineEach', { quantity, unit: line.unit, price: money(line.price!) }),
      figure: sum ?? `${quantity} ${line.unit}`,
      picks: line.picks && (
        <PicksTable table={picksTable(line.picks, i18n.language as Language, fields)} />
      ),
    };
  });
  const drawn = rows.slice(0, first.shown);
  return (
    <Stack gap="xs" align="stretch">
      <LineRows
        underLine
        rows={
          totalShown && request.total !== undefined
            ? [...drawn, { key: 'total', name: t('orders.total'), figure: money(request.total) }]
            : drawn
        }
      />
      {first.more}
    </Stack>
  );
}

/** The take-away of a waiting note's page: "Hủy phiếu giao hàng", a danger outline, as wide as its column; `inRow`, as wide as its words, at the end of the acts' row from 768. */
export function CancelPress({
  words,
  colour,
  onPress,
  inRow,
}: {
  words: string;
  colour: FlowColour | undefined;
  onPress: () => void;
  inRow?: boolean;
}) {
  return (
    <ActionButton
      meaning="other"
      wide={!inRow}
      actColour={colour ?? 'danger'}
      icon={<IconCircleX size={ICON_SIZES.button} />}
      onClick={onPress}
    >
      {words}
    </ActionButton>
  );
}
