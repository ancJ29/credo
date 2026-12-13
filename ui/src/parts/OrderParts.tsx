import {
  can,
  type DeliveryRequest,
  goneOf,
  type OrderDoc,
  type OrderLine,
  type Product,
} from '@credo/shared';
import type { TFunction } from 'i18next';
import { Box, Image, Stack, Text } from '@mantine/core';
import { RecordPicker } from './RecordPicker';
import { DayBox } from './DayBox';
import { ActionRow } from '../components/atoms/ActionRow';
import { ActionButton } from '../components/atoms/ActionButton';
import { IconCircleX } from '@tabler/icons-react';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loaded } from '../frame/Loaded';
import { type PageProps, useLoad } from '../page';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { PhoneText } from '../components/molecules/PhoneText';
import { FormMessage } from '../components/molecules/FormMessage';
import { numberOf, priceOf, useMoney } from '../number';
import { RecordLines, type RecordLine } from '../components/organisms/RecordLines';
import { DangerZone } from '../components/organisms/DangerZone';
import { Dialog } from '../components/organisms/Dialog';
import { SectionCard } from '../components/organisms/SectionCard';
import { textIn } from '../listSheet';
import { usePhone } from '../usePhone';
import type { Outcome } from '../useSave';

/** The address a delivery request's customer was kept with, empty where there is none. */
export const addressOf = ({ customer }: DeliveryRequest) => textIn(customer.extra['address']);

/** A customer as an order kept them: name and code, phone and address when there are any. */
export function CustomerBlock({ customer }: { customer: DeliveryRequest['customer'] }) {
  const { t } = useTranslation();
  const phone = textIn(customer.extra['phone']);
  const address = textIn(customer.extra['address']);
  return (
    <Stack gap={2}>
      <Text {...TYPE.bodyStrong}>{customer.name}</Text>
      <Text {...TYPE.caption}>{customer.code}</Text>
      {phone !== '' && <PhoneText phone={phone} />}
      {address !== '' && <Text size="sm">{t('orders.address', { address })}</Text>}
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
    (doc?.order.lines ?? []).flatMap((line) => {
      const now = products?.find((one) => one.id === line.productId)?.price;
      return now === undefined || now === line.price ? [] : [[line.productId, now] as const];
    }),
  );

/** An order line as the goods' row shows it, the one way for the table, the phone's read and the form: the "code · name", the quantity, its unit and price, the amount; given `moved` (the price its product holds now) a note says so, given `note` that note instead, and given `act` a press that removes the line. */
export function useLineRow() {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  return (
    line: OrderLine,
    more: { moved?: number; note?: string; act?: () => void } = {},
  ): RecordLine => ({
    key: line.productId,
    name: `${line.code} · ${line.name}`,
    unit: line.unit,
    price: priceOf(line.price, i18n.language),
    quantity: numberOf(line.quantity, i18n.language),
    amount: priceOf(line.amount, i18n.language),
    each: t('orders.lineEach', {
      quantity: numberOf(line.quantity, i18n.language),
      unit: line.unit,
      price: money(line.price),
    }),
    sum: money(line.amount),
    note:
      more.note ??
      (more.moved === undefined
        ? undefined
        : t('orders.priceMoved', { price: priceOf(more.moved, i18n.language) })),
    act: more.act && {
      words: t('orders.remove'),
      label: t('orders.removeLine', { name: line.name }),
      onPress: more.act,
    },
  });
}

/** The lines as they were saved, with the total under them: a table from 768, plain rows on a phone, and with `rows` plain rows at every width (a quick view's narrow panel), and with `totalLabel` the total's own words in place of "Total" (a delivery's money to collect). */
export function LinesTable({
  lines,
  total,
  rows,
  totalLabel,
}: {
  lines: readonly OrderLine[];
  total: number;
  rows?: boolean;
  totalLabel?: string;
}) {
  const { t } = useTranslation();
  const money = useMoney();
  const headings = useLineHeadings();
  const lineRow = useLineRow();
  return (
    <RecordLines
      headings={headings}
      lines={lines.map((line) => lineRow(line))}
      rows={rows}
      total={{ label: totalLabel ?? t('orders.total'), amount: money(total) }}
    />
  );
}

/** What a write left: the save hook's, kept here for the pages that read it. */
export type { Outcome } from '../useSave';

/** The cancel an order and a request both draw, asked once. On a phone it is the page's danger zone, folded at the page's end: its one red row says the act and why, and a press opens a bottom sheet that asks once (the confirm in the danger tone, "Keep" beside it); the sheet stays up, its main running, until the outcome is in, and the page says it. From 768 it is a card with the ask under its text: the act, then the confirm and "Keep". */
export function CancelPanel({
  title,
  text,
  confirm,
  busy,
  onCancel,
}: {
  title: string;
  text: string;
  confirm: string;
  busy: boolean;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const [asking, setAsking] = useState(false);
  // The sheet pressed to cancel stays up, its main running, until the outcome is in.
  const [sent, setSent] = useState(false);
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
              onAct: () => {
                setSent(false);
                setAsking(true);
              },
            },
          ]}
        />
        <Dialog
          opened={asking && (!sent || busy)}
          onClose={() => setAsking(false)}
          title={title}
          sheet
          confirm={{ tone: 'danger', icon: <IconCircleX size={ICON_SIZES.mark} />, lines: [text] }}
          acts={{
            main: {
              label: confirm,
              onClick: () => {
                setSent(true);
                onCancel();
              },
              busy,
            },
            others: [{ label: t('orders.keep'), onClick: () => setAsking(false) }],
            danger: true,
          }}
        />
      </>
    );
  }
  return (
    <SectionCard record title={title}>
      <Stack gap="sm" align="flex-start">
        <Text c="dimmed">{text}</Text>
        {asking ? (
          <ActionRow>
            <ActionButton meaning="other" busy={busy} onClick={onCancel}>
              {confirm}
            </ActionButton>
            <ActionButton meaning="other" onClick={() => setAsking(false)}>
              {t('orders.keep')}
            </ActionButton>
          </ActionRow>
        ) : (
          <ActionButton meaning="other" onClick={() => setAsking(true)}>
            {title}
          </ActionButton>
        )}
      </Stack>
    </SectionCard>
  );
}

/** What a person has chosen for a step that sends, kept by the page and not by the card or the dialog that asks it: the page draws one or the other by its width, and a change of width must not throw a choice away. The driver (none until chosen) and the day picked (none until picked: the day today unless the order's is later); `reset` forgets both, for a new version of the order. */
export function useSendChoice(page: PageProps, minDay: string) {
  const [driverId, setDriverId] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const today = page.today();
  return {
    driverId,
    /** The day picked; a day cleared is '', which is before any order's day. */
    day: picked ?? (today < minDay ? minDay : today),
    onDriver: setDriverId,
    onDay: setPicked,
    reset: () => {
      setDriverId('');
      setPicked(null);
    },
  };
}
export type SendChoice = ReturnType<typeof useSendChoice>;

/** What a step that sends asks, read once: the people allowed to deliver, the one picked and the day (the page's `choice`), never before the order's. `ready` says the step may go: a driver, a day, and not `disabled`. */
export function useSendBoxes(
  page: PageProps,
  minDay: string,
  disabled: boolean,
  choice: SendChoice,
) {
  const loaded = useLoad(['drivers'], () => page.api.listDrivers(), page);
  const { driverId, day, onDriver, onDay } = choice;
  return {
    loaded,
    drivers: loaded.data ?? [],
    driverId,
    day,
    minDay,
    onDriver,
    onDay,
    seesStaff: can(page.user, 'staff.canView'),
    ready: driverId !== '' && day >= minDay && !disabled,
  };
}

/** The boxes of a step that sends (Confirm, Send again): the driver among the people allowed to deliver and the day, with a line under them when the step cannot be pressed yet; with no one allowed to deliver, it says to ask the admin instead. The submit is the caller's: the panel's own button from 768, a dialog's foot on a phone. */
export function SendForm({
  drivers,
  driverId,
  day,
  minDay,
  hint,
  seesStaff = false,
  onDriver,
  onDay,
}: {
  drivers: readonly { id: string; code: string; name: string }[];
  driverId: string;
  day: string;
  /** The order's own day: a request is for it or a later one. */
  minDay: string;
  /** A line under the boxes, when the step cannot be pressed yet. */
  hint?: string;
  /** Whoever may see the staff gets a way on to them where nobody can deliver yet. */
  seesStaff?: boolean;
  onDriver: (id: string) => void;
  onDay: (day: string) => void;
}) {
  const { t } = useTranslation();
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
    <Stack gap="sm" align="flex-start" w="100%">
      <Box w="100%" maw={420}>
        <RecordPicker
          label={t('orders.driver')}
          placeholder={t('orders.chooseDriver')}
          records={drivers.map((driver) => ({
            id: driver.id,
            name: driver.name,
            line: driver.code,
            words: [driver.name, driver.code],
            phone: '',
          }))}
          value={driverId}
          onChange={onDriver}
          noMatch={t('staff.noMatch')}
        />
      </Box>
      <DayBox
        label={t('orders.sendDay')}
        w="100%"
        maw={420}
        minDate={minDay}
        value={day || null}
        onChange={(next) => onDay(next ?? '')}
      />
      {hint !== undefined && <Text {...TYPE.caption}>{hint}</Text>}
    </Stack>
  );
}

/** The driver and the day a request is made for, as a card from 768 (a phone asks them in a dialog from the quick acts): Confirm and Send again both ask them. */
export function SendPanel({
  page,
  title,
  submit,
  minDay,
  disabled,
  busy,
  hint,
  choice,
  onSend,
}: {
  page: PageProps;
  title: string;
  submit: string;
  /** The order's own day: a request is for it or a later one. */
  minDay: string;
  disabled: boolean;
  busy: boolean;
  /** A line under the buttons, when the panel cannot be pressed yet. */
  hint?: string;
  /** The driver and the day chosen, the page's (see `useSendChoice`). */
  choice: SendChoice;
  onSend: (driverId: string, day: string) => void;
}) {
  const boxes = useSendBoxes(page, minDay, disabled, choice);
  const { loaded, drivers, driverId, day, ready } = boxes;
  const send = (event: SubmitEvent) => {
    event.preventDefault();
    if (ready) onSend(driverId, day);
  };
  return (
    <SectionCard record title={title}>
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        <form onSubmit={send}>
          <Stack gap="sm" align="flex-start">
            <SendForm {...boxes} hint={hint} />
            {drivers.length > 0 && (
              <ActionButton meaning="main" submit busy={busy} disabled={!ready}>
                {submit}
              </ActionButton>
            )}
          </Stack>
        </form>
      </Loaded>
    </SectionCard>
  );
}

/** What a failed, refused or moved write says, over the page's buttons: a refusal (the right was taken while the page was open) says its own words. */
export function OutcomeAlert<Doc>({
  outcome,
  failed,
  forbidden,
  conflict,
  onTheirs,
}: {
  outcome: Outcome<Doc>;
  failed: string;
  forbidden: string;
  conflict: string;
  onTheirs: (current: Doc | null) => void;
}) {
  const { t } = useTranslation();
  if (outcome === null) return null;
  if (outcome.kind !== 'conflict') {
    return (
      <FormMessage kind="error">{outcome.kind === 'forbidden' ? forbidden : failed}</FormMessage>
    );
  }
  return (
    <FormMessage
      kind="warning"
      act={
        <ActionButton meaning="other" onClick={() => onTheirs(outcome.current)}>
          {t('orders.showTheirs')}
        </ActionButton>
      }
    >
      {conflict}
    </FormMessage>
  );
}

/** A delivered request's photo, drawn from the address its own route gives, in a record's section (the register's open row on a phone, a card from 768). Given `fold`, on a phone the section is a fold, closed when the page opens, and the photo is read at its first opening. Given `bare`, the photo alone with no frame of its own, for a section that already holds it (from 768 at most 420 wide). A picture that never arrived leaves an address that leads nowhere: the page then says so, never a broken picture. */
export function ProofPhoto({
  page,
  day,
  id,
  fold,
  bare,
}: {
  page: PageProps;
  day: string;
  id: string;
  fold?: boolean;
  bare?: boolean;
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const loaded = useLoad(
    ['delivery-photo', day, id],
    () => page.api.getDeliveryPhoto(day, id),
    page,
    {
      fresh: true,
    },
  );
  const [missing, setMissing] = useState(false);
  const photo = (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {loaded.data &&
        (missing ? (
          <FormMessage kind="warning">{t('orders.proofMissing')}</FormMessage>
        ) : (
          <Image
            src={loaded.data.url}
            alt={t('orders.proofAlt')}
            radius="md"
            maw={bare && !phone ? PROOF_WIDTH : undefined}
            onError={() => setMissing(true)}
          />
        ))}
    </Loaded>
  );
  if (bare) return photo;
  return (
    <SectionCard
      record
      fold={fold ? true : undefined}
      title={t('orders.proofTitle')}
      line={fold ? t('orders.proofLine') : undefined}
    >
      {photo}
    </SectionCard>
  );
}

/** The widest a delivery's photo is drawn on the order's page from 768. */
const PROOF_WIDTH = 420;

/** The grey line of the goods' row: how many items and what they come to. */
export const linesLine = (t: TFunction, count: number, total: string) =>
  t(count === 1 ? 'orders.linesHeldOne' : 'orders.linesHeld', { count, total });

/** The words of a failed save or step: where the BFF named a customer or a product the lists no longer hold (deleted), that record and what to do; else the general failure. */
export function failedWords(t: TFunction, general: string, detail: string | null | undefined) {
  const gone = goneOf(detail);
  if (gone === null) return general;
  if (gone.kind === 'customer') return t('orders.customerGone');
  return gone.code === null ? t('orders.lineGone') : t('orders.productGone', { code: gone.code });
}
