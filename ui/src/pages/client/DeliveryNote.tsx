import {
  type DeliveryDoc,
  type DeliveryRequest,
  type FlowColour,
  type FlowIcon,
  type Language,
  type OrderCustomer,
  type OrderHistoryReply,
  phoneShown,
} from '@credo/shared';
import { ActionIcon, Box, Divider, Group, Stack, Text } from '@mantine/core';
import {
  IconCalendar,
  IconCircleX,
  IconClock,
  IconPackageExport,
  IconPhone,
} from '@tabler/icons-react';
import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import classes from './DeliveryNote.module.css';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ActionMenu, type MenuAct } from '../../components/atoms/ActionMenu';
import { BackLink } from '../../components/atoms/BackLink';
import { NoteMark } from '../../components/atoms/NoteMark';
import { NAME_MARK, NamedIn, PersonName } from '../../components/atoms/PersonName';
import { TitleRow } from '../../components/molecules/TitleRow';
import { flowIconNode, flowTone, PRESS, TYPE } from '../../design-system/tokens';
import { dayOf, minuteOf, shownDay } from '../../day';
import { useMoney, numberOf } from '../../number';
import { textIn } from '../../listSheet';
import { type PageProps, useLoad } from '../../page';
import { DayBox } from '../../parts/DayBox';
import { customerPathFor } from '../../parts/personPaths';
import type { CodesNow } from '../../codeNow';
import { callHref } from '../../staffNames';
import { useStatusWords } from '../../flow';

/** The words a delivery note's state falls back on where the company gave none: its colour and its icon, as the status box draws them. */
const BOX_OF = {
  waiting: { colour: 'hue-9', icon: <IconClock size={18} aria-hidden /> },
  delivered: { colour: 'success', icon: <IconPackageExport size={18} aria-hidden /> },
  cancelled: { colour: 'danger', icon: <IconCircleX size={18} aria-hidden /> },
} as const satisfies Record<DeliveryRequest['state'], { colour: FlowColour; icon: ReactNode }>;

/** A number written inside a sentence with its hyphens non-breaking, so it never breaks across two lines. */
const whole = (text: string) => text.replaceAll('-', '\u2011');

/** The two letters a customer's circle holds: the first letters of the last two words of their name (one word, its first letter). */
function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean).slice(-2);
  return words
    .map((word) => [...word].slice(0, 1).join(''))
    .join('')
    .toLocaleUpperCase();
}

/** Whether a note is late: it still waits and its day has passed. */
const isLate = (request: Pick<DeliveryRequest, 'state' | 'day'>, today: string) =>
  request.state === 'waiting' && request.day < today;

/** The head of a delivery note's page: the way back (from 768), the number with its "⋯" menu, the badge with its marks and the day, then the driver's and the order's lines. */
export function NoteHead({
  request,
  today,
  back,
  badge,
  menu,
  driver,
  order,
  dayWords,
}: {
  request: DeliveryRequest;
  today: string;
  /** The way back as a link above the title, drawn from 768 only: a phone has the floating back button. */
  back?: { href: string; words: string };
  badge: ReactNode;
  menu: MenuAct[];
  /** The driver's line and the order's, under the badge: the driver's own page, which is their own, leaves both out. */
  driver?: ReactNode;
  order?: ReactNode;
  /** The day line in the driver's own words ("Giao hôm nay · 20/12"), where it is not the office's date. */
  dayWords?: string;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  return (
    <Stack gap="xs">
      {back && <BackLink href={back.href}>{back.words}</BackLink>}
      <Group justify="space-between" wrap="nowrap" align="flex-start" gap="sm">
        <div style={{ flex: 1, minWidth: 0 }}>
          <TitleRow title={t('orders.requestHead', { number: request.number })} level="page" />
        </div>
        <ActionMenu label={t('orders.requestActs')} acts={menu} />
      </Group>
      <Group gap="xs" align="center">
        {badge}
        {isLate(request, today) && <NoteMark kind="late" />}
        {request.state === 'waiting' && request.order.urgent === true && <NoteMark kind="urgent" />}
        <Text {...TYPE.caption}>
          {dayWords ?? t('orders.forDay', { day: shownDay(request.day, language) })}
        </Text>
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

/** The customer's card: their circle of letters, their name (a link where the reader may open them), the phone and the address on one line that is cut with dots, and a round call button where there is a number. Given `acts` (the driver's two buttons, "Gọi khách" and "Bản đồ") it is drawn whole instead: the name wraps, the address and the phone each have their own line, the acts stand under them and there is no round call button. */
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
  if (acts !== undefined)
    return (
      <Stack
        gap="sm"
        p="sm"
        style={{ background: 'var(--credo-surface-sunken)', borderRadius: 12 }}
        data-part="customer-card"
      >
        <Group wrap="nowrap" gap="sm" align="flex-start">
          <Box aria-hidden className={classes.letters}>
            {initialsOf(customer.name)}
          </Box>
          <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
            <Text {...TYPE.bodyStrong} component="div" style={{ overflowWrap: 'anywhere' }}>
              {name}
            </Text>
            {address !== '' && <Text {...TYPE.caption}>{address}</Text>}
            {phone !== '' && <Text {...TYPE.caption}>{phoneShown(phone)}</Text>}
          </Stack>
        </Group>
        {acts}
      </Stack>
    );
  return (
    <Group
      wrap="nowrap"
      gap="sm"
      p="sm"
      style={{ background: 'var(--credo-surface-sunken)', borderRadius: 12 }}
      data-part="customer-card"
    >
      <Box aria-hidden className={classes.letters}>
        {initialsOf(customer.name)}
      </Box>
      <Stack gap={0} style={{ flex: 1, minWidth: 0 }}>
        <Text truncate {...TYPE.bodyStrong} component="div">
          {name}
        </Text>
        {line !== '' && (
          <Text truncate {...TYPE.caption}>
            {line}
          </Text>
        )}
      </Stack>
      {call !== undefined && (
        <ActionIcon
          component="a"
          href={call}
          variant="default"
          radius="xl"
          size={44}
          aria-label={t('staff.call')}
          style={{ flex: 'none', background: 'var(--credo-surface)' }}
        >
          <IconPhone size={20} />
        </ActionIcon>
      )}
    </Group>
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
  const tone = flowTone(colour ?? BOX_OF[state].colour);
  return (
    <Group
      wrap="nowrap"
      align="flex-start"
      gap="sm"
      data-part="status-box"
      data-state={state}
      role={role}
      style={{
        borderRadius: 12,
        padding: '12px 14px',
        background: tone?.tint,
        color: tone?.text,
        border: `1px solid ${tone?.border}`,
      }}
    >
      <Box style={{ flex: 'none', paddingTop: 2 }}>
        {glyph ?? (icon === undefined ? undefined : flowIconNode(icon, 18)) ?? BOX_OF[state].icon}
      </Box>
      <Stack gap={2} style={{ minWidth: 0 }}>
        <Text {...TYPE.bodyStrong} inherit component="div">
          {title}
        </Text>
        {line !== undefined && (
          <Text inherit component="div">
            {line}
          </Text>
        )}
      </Stack>
    </Group>
  );
}

/** What of a cancelled note's story the order's history holds: who cancelled it and when, newest act first. */
function cancelOf(history: OrderHistoryReply | null) {
  return history?.lines.find((act) => act.action === 'delivery.cancel');
}

/** The status box of a note in its state: waiting and delivered say what the record holds; a cancelled one adds who cancelled it and when, read from its order's history where it can be read. */
export function NoteStatusBox({ page, doc }: { page: PageProps; doc: DeliveryDoc }) {
  const request = doc.record;
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const words = useStatusWords(page);
  const colour = words.colourOf('request', request);
  const icon = words.iconOf('request', request);
  if (request.state === 'waiting') {
    return <StatusBox state="waiting" colour={colour} icon={icon} title={t('orders.boxWaiting')} />;
  }
  if (request.state === 'delivered') {
    const at = request.deliveredAt;
    return (
      <StatusBox
        state="delivered"
        colour={colour}
        icon={icon}
        title={
          at === undefined
            ? (words.of('request', request) ?? t('orders.state.delivered'))
            : request.markedBy
              ? t('orders.markedDelivered', {
                  name: request.markedBy.name,
                  time: minuteOf(at, language),
                  day: dayOf(at, language),
                })
              : t('orders.boxDelivered', { time: minuteOf(at, language), day: dayOf(at, language) })
        }
      />
    );
  }
  return <CancelledBox page={page} doc={doc} colour={colour} icon={icon} />;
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
  // The order's history says who cancelled and when; a page that may not read it says the reason alone.
  const history = useLoad(
    ['order-history', request.order.id, doc.v],
    () => page.api.orderHistory(request.order.id),
    page,
  );
  const act = cancelOf(history.data);
  const when = act === undefined ? undefined : Date.parse(act.at);
  const who =
    act === undefined || when === undefined || Number.isNaN(when)
      ? null
      : act.byClose === true
        ? t('orders.cancelByClose', { day: dayOf(when, language) })
        : act.by === request.driver.name
          ? t('orders.cancelByDriver', { name: act.by, time: minuteOf(when, language) })
          : t('orders.cancelByOffice', {
              name: act.by ?? t('history.owner'),
              time: minuteOf(when, language),
            });
  const again = t('orders.cancelAgain', { number: request.order.number });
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

/** The "Thông tin" tab: the money to collect and the note for the driver, and for a waiting note under a divider the day's change. */
export function NoteInfo({
  total,
  collects,
  note,
  move,
}: {
  /** The note's total: none where a line holds no price, and then there is nothing to collect. */
  total: number | undefined;
  collects: boolean;
  note: string | undefined;
  move: ReactNode;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  return (
    <Stack gap="md">
      {collects && total !== undefined && (
        <Group justify="space-between" wrap="nowrap" align="baseline">
          <Text {...TYPE.caption}>{t('orders.collectTotal')}</Text>
          <Text {...TYPE.credential} className={classes.figure}>
            {money(total)}
          </Text>
        </Group>
      )}
      {note !== undefined && (
        <Stack gap={2}>
          <Text {...TYPE.caption}>{t('orders.noteForDriver')}</Text>
          <Text>{note}</Text>
        </Stack>
      )}
      {move}
    </Stack>
  );
}

/** The change of a waiting note's day: its own box and press on one row, the last day it takes said under them. The press waits until another day, inside the days allowed, is picked. */
export function MoveDay({
  minDay,
  maxDay,
  current,
  day,
  busy,
  onDay,
  onMove,
}: {
  minDay: string;
  maxDay: string;
  current: string;
  day: string;
  busy: boolean;
  onDay: (day: string) => void;
  onMove: (day: string) => void;
}) {
  const { t } = useTranslation();
  const offered = day !== '' && day !== current && day >= minDay && day <= maxDay;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (offered) onMove(day);
      }}
    >
      <Stack gap="xs">
        <Divider />
        <Text {...TYPE.bodyStrong}>{t('orders.moveDay')}</Text>
        <Group gap="xs" wrap="nowrap" align="flex-start">
          <DayBox
            aria-label={t('orders.moveDayLabel')}
            leftSection={<IconCalendar size={18} />}
            minDate={minDay}
            maxDate={maxDay}
            value={day || null}
            onChange={(next) => onDay(next ?? '')}
            style={{ flex: 1, minWidth: 0 }}
          />
          <Box style={{ flex: 'none', minHeight: PRESS, whiteSpace: 'nowrap' }}>
            <ActionButton meaning="plain" submit busy={busy} disabled={!offered}>
              {t('orders.moveDayButton')}
            </ActionButton>
          </Box>
        </Group>
      </Stack>
    </form>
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
  const row = (key: string, name: string, line: string | undefined, amount: string | undefined) => (
    <Group
      key={key}
      justify="space-between"
      wrap="nowrap"
      align="flex-start"
      py="sm"
      style={{ borderTop: '1px solid var(--credo-border)' }}
    >
      <Stack gap={0} style={{ minWidth: 0 }}>
        <Text {...TYPE.bodyStrong}>{name}</Text>
        {line !== undefined && <Text {...TYPE.caption}>{line}</Text>}
      </Stack>
      {amount !== undefined && (
        <Text {...TYPE.bodyStrong} className={classes.figure}>
          {amount}
        </Text>
      )}
    </Group>
  );
  return (
    <Stack gap={0}>
      {request.lines.map((line) =>
        row(
          line.productId,
          `${codes('products', { id: line.productId, code: line.code })} · ${line.name}`,
          prices && line.price !== undefined
            ? t('orders.lineEach', {
                quantity: numberOf(line.quantity, i18n.language),
                unit: line.unit,
                price: money(line.price),
              })
            : `${numberOf(line.quantity, i18n.language)} ${line.unit}`,
          prices && line.amount !== undefined ? money(line.amount) : undefined,
        ),
      )}
      {totalShown &&
        request.total !== undefined &&
        row('total', t('orders.total'), undefined, money(request.total))}
    </Stack>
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
      icon={<IconCircleX size={18} />}
      onClick={onPress}
    >
      {words}
    </ActionButton>
  );
}
