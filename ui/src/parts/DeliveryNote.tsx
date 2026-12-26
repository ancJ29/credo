import {
  can,
  type DeliveryDoc,
  type DeliveryRequest,
  type FlowColour,
  type FlowIcon,
  type Language,
  type OrderAction,
  type OrderCustomer,
  type OrderHistoryReply,
  phoneShown,
} from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import {
  IconCircleX,
  IconClock,
  IconPackageExport,
  IconPencil,
  IconPhone,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import classes from './DeliveryNote.module.css';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionMenu, type MenuAct } from '../components/atoms/ActionMenu';
import { BackLink } from '../components/atoms/BackLink';
import { IconAction } from '../components/atoms/IconAction';
import { NoteMark } from '../components/atoms/NoteMark';
import { NAME_MARK, NamedIn, PersonName } from '../components/atoms/PersonName';
import { CustomerBox } from '../components/atoms/CustomerBox';
import { LineRows, type LineRow } from '../components/atoms/LineRows';
import { TitleRow } from '../components/molecules/TitleRow';
import { ToneBox } from '../components/atoms/ToneBox';
import { flowIconNode, ICON_SIZES, TYPE } from '../design-system/tokens';
import { dayOf, minuteOf, shownDay } from '../day';
import { useCollectWords, useMoney, numberOf } from '../number';
import { textIn } from '../listSheet';
import { type PageProps, useLoad } from '../page';
import { customerPathFor } from './personPaths';
import type { CodesNow } from '../codeNow';
import { callHref } from '../staffNames';
import { useStatusWords } from '../flow';
import { isLate, isUrgent } from '../deliveryMarks';
import { initialsOf } from './OrderHead';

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

/** The head of a delivery note's page: the way back (from 768), the number with its "⋯" menu, the badge with its marks and the day, then the driver's and the order's lines. */
export function NoteHead({
  request,
  today,
  back,
  badge,
  menu,
  loneAct,
  driver,
  order,
  dayWords,
  delivered,
  onMoveDay,
}: {
  request: DeliveryRequest;
  today: string;
  /** The way back as a link above the title, drawn from 768 only: a phone has the floating back button. */
  back?: { href: string; words: string };
  badge: ReactNode;
  menu: MenuAct[];
  /** A menu of one act alone is drawn as that act's own button, not "⋯". */
  loneAct?: boolean;
  /** The driver's line and the order's, under the badge: the driver's own page, which is their own, leaves both out. */
  driver?: ReactNode;
  order?: ReactNode;
  /** The day line in the driver's own words ("Giao hôm nay · 20/12"), where it is not the office's date. */
  dayWords?: string;
  /** When a delivered note was delivered, after the day (`deliveredWords`). */
  delivered?: string;
  /** The change of the day, a pencil right after it: given to whom may change it. */
  onMoveDay?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const day = (
    <Text {...TYPE.caption}>
      {dayWords ?? t('orders.forDay', { day: shownDay(request.day, language) })}
    </Text>
  );
  return (
    <Stack gap="xs">
      {back && <BackLink href={back.href}>{back.words}</BackLink>}
      <Group justify="space-between" wrap="nowrap" align="flex-start" gap="sm">
        <div className={classes.grow}>
          <TitleRow
            title={t('orders.requestTitle', { number: request.number })}
            whole={request.number}
            level="page"
          />
        </div>
        {loneAct && menu.length === 1 ? (
          <IconAction framed label={menu[0].label} icon={menu[0].icon} onClick={menu[0].onClick} />
        ) : (
          <ActionMenu label={t('orders.requestActs')} acts={menu} />
        )}
      </Group>
      <Group gap="xs" align="center">
        {badge}
        {isLate(request, today) && <NoteMark kind="late" />}
        {isUrgent(request) && <NoteMark kind="urgent" />}
        {onMoveDay === undefined ? (
          day
        ) : (
          <Group gap="xs" wrap="nowrap">
            {day}
            <IconAction
              label={t('orders.moveDay')}
              icon={<IconPencil size={ICON_SIZES.field} />}
              onClick={onMoveDay}
            />
          </Group>
        )}
        {delivered !== undefined && <Text {...TYPE.caption}>{delivered}</Text>}
      </Group>
      {(driver !== undefined || order !== undefined) && (
        <Stack gap={2}>
          <Text {...TYPE.caption}>{driver}</Text>
          <Text {...TYPE.caption}>{order}</Text>
        </Stack>
      )}
    </Stack>
  );
}

/** The driver's and the order's lines: "Tài xế **name**" and "Từ đơn **number**", each name a link where the reader may open it. */
export function noteLinks(
  t: TFunction,
  request: DeliveryRequest,
  driverTo: string | undefined,
  mayOpenOrder: boolean,
) {
  return {
    driver: (
      <NamedIn
        sentence={t('orders.lineDriver', { name: NAME_MARK })}
        name={request.driver.name}
        to={driverTo}
      />
    ),
    order: (
      <NamedIn
        sentence={t('orders.lineOrder', { name: NAME_MARK })}
        name={request.order.number}
        to={mayOpenOrder ? `/orders/${request.order.id}` : undefined}
      />
    ),
  };
}

/** The customer's card: their circle of letters, their name (a link where the reader may open them), the phone and the address on one line, and a round call button where there is a number; the name and the line wrap, never cut. Given `acts` (the driver's two buttons, "Gọi khách" and "Bản đồ") the address and the phone each have their own line, the acts stand under them and there is no round call button. */
export function CustomerCard({
  page,
  customer,
  acts,
}: {
  page: PageProps;
  customer: OrderCustomer;
  acts?: ReactNode;
}) {
  const { t } = useTranslation();
  const phone = textIn(customer.extra['phone']);
  const address = textIn(customer.extra['address']);
  const line = [phone === '' ? '' : phoneShown(phone), address]
    .filter((part) => part !== '')
    .join(' · ');
  const call = callHref(phone);
  const name = <PersonName name={customer.name} to={customerPathFor(page.user, customer)} />;
  const letters = initialsOf(customer.name);
  if (acts !== undefined)
    return (
      <CustomerBox
        letters={letters}
        name={name}
        lines={[address, phone === '' ? '' : phoneShown(phone)].filter((part) => part !== '')}
        acts={acts}
      />
    );
  return (
    <CustomerBox
      letters={letters}
      name={name}
      lines={line === '' ? [] : [line]}
      end={
        call === undefined ? undefined : (
          <IconAction
            framed
            href={call}
            label={t('staff.call')}
            icon={<IconPhone size={ICON_SIZES.bar} />}
          />
        )
      }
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
  line?: string;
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
export function deliveredWords(t: TFunction, request: DeliveryRequest, language: Language) {
  const at = request.deliveredAt;
  if (request.state !== 'delivered' || at === undefined) return undefined;
  const when = { time: minuteOf(at, language), day: dayOf(at, language) };
  return request.markedBy
    ? t('orders.markedDelivered', { name: request.markedBy.name, ...when })
    : t('orders.deliveredAt', when);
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
      doc={doc}
      colour={words.colourOf('request', request)}
      icon={words.iconOf('request', request)}
    />
  );
}

function CancelledBox({
  page,
  doc,
  colour,
  icon,
}: {
  page: PageProps;
  doc: DeliveryDoc;
  colour: FlowColour | undefined;
  icon: FlowIcon | undefined;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { record: request } = doc;
  // The order's history says who cancelled and when; a page that may not read it asks nothing and says the reason alone.
  const history = useLoad(
    ['order-history', request.order.id, doc.v],
    () => page.api.orderHistory(request.order.id),
    page,
    { enabled: can(page.user, 'orders.canView') },
  );
  const { act, again: open } = cancelOf(history.data, request.id);
  const when = act === undefined ? undefined : Date.parse(act.at);
  const who =
    act === undefined || when === undefined || Number.isNaN(when)
      ? null
      : act.byClose === true
        ? t('orders.cancelByClose', { day: dayOf(when, language) })
        : act.byDriver === true
          ? t('orders.cancelByDriver', { name: act.by, time: minuteOf(when, language) })
          : t('orders.cancelByOffice', {
              name: act.by ?? t('history.owner'),
              time: minuteOf(when, language),
            });
  const again = open ? t('orders.cancelAgain', { number: request.order.number }) : null;
  return (
    <StatusBox
      state="cancelled"
      colour={colour}
      icon={icon}
      title={
        request.cancelReason === undefined
          ? t('orders.boxCancelledNone')
          : t('orders.boxCancelled', { reason: request.cancelReason })
      }
      line={whole([who, again].filter((part) => part !== null).join(' '))}
    />
  );
}

/** The "Thông tin" tab: the money to collect and the note for the driver. */
export function NoteInfo({
  total,
  collects,
  note,
}: {
  /** What there is to collect (`toCollectOf`): none where a line holds no price, and then there is nothing to say. */
  total: number | undefined;
  collects: boolean;
  note: string | undefined;
}) {
  const { t } = useTranslation();
  const collectWords = useCollectWords();
  return (
    <Stack gap="md">
      {collects && total !== undefined && (
        <Group justify="space-between" wrap="nowrap" align="baseline">
          <Text {...TYPE.caption}>{t('orders.collectTotal')}</Text>
          <Text {...TYPE.credential} className={classes.figure}>
            {collectWords(total)}
          </Text>
        </Group>
      )}
      {note !== undefined && (
        <Stack gap={2}>
          <Text {...TYPE.caption}>{t('orders.noteForDriver')}</Text>
          <Text>{note}</Text>
        </Stack>
      )}
    </Stack>
  );
}

/** The "Sản phẩm" tab: a row a line, its name over "quantity unit × price" and its amount at the right, and where the reader sees the total, its own row last. */
export function NoteLines({
  request,
  codes,
  prices,
  totalShown,
}: {
  request: DeliveryRequest;
  codes: CodesNow;
  prices: boolean;
  totalShown: boolean;
}) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const rows: LineRow[] = request.lines.map((line) => ({
    key: line.productId,
    name: `${codes('products', { id: line.productId, code: line.code })} · ${line.name}`,
    line:
      prices && line.price !== undefined
        ? t('orders.lineEach', {
            quantity: numberOf(line.quantity, i18n.language),
            unit: line.unit,
            price: money(line.price),
          })
        : `${numberOf(line.quantity, i18n.language)} ${line.unit}`,
    figure: prices && line.amount !== undefined ? money(line.amount) : undefined,
  }));
  return (
    <LineRows
      rows={
        totalShown && request.total !== undefined
          ? [...rows, { key: 'total', name: t('orders.total'), figure: money(request.total) }]
          : rows
      }
    />
  );
}

/** The last press of the page of a waiting note: "Hủy phiếu giao hàng", as wide as its column, a danger outline. */
export function CancelPress({
  words,
  colour,
  onPress,
}: {
  words: string;
  colour: FlowColour | undefined;
  onPress: () => void;
}) {
  return (
    <ActionButton
      meaning="other"
      wide
      actColour={colour ?? 'danger'}
      icon={<IconCircleX size={ICON_SIZES.button} />}
      onClick={onPress}
    >
      {words}
    </ActionButton>
  );
}
