import {
  orderDayOf,
  addDays,
  can,
  DAY_CLOSED,
  dayCopy,
  type DeliveryDoc,
  type DeliveryRequest,
  filedKindOf,
  type Language,
  madeOn,
  SEND_AHEAD_DAYS,
  SEND_BEHIND_DAYS,
} from '@credo/shared';
import { Box, Stack } from '@mantine/core';
import { IconCopy, IconPhone } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { deliveriesBack } from './DeliveriesPage';
import {
  CancelPress,
  CustomerCard,
  MoveDay,
  NoteHead,
  noteLinks,
  NoteInfo,
  NoteLines,
  NoteStatusBox,
} from './DeliveryNote';
import { putDelivery, putDoc } from '../../copies';
import { usePressActs, usePressColours, useStatusWords } from '../../flow';
import { DeliveryMoves } from '../../parts/StatusMoves';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { FilledCustomer, KeepPlace } from '../../parts/CustomerContact';
import { NotThere } from '../../parts/NotThere';
import { OpenToDeliver } from '../../parts/OpenToDeliver';
import { CancelAsk, deliveryReasons, ProofPhotos } from '../../parts/OrderParts';
import type { PageProps } from '../../page';
import { useSave } from '../../useSave';
import { ICON_SIZES, WIDE_QUERY } from '../../design-system/tokens';
import { ActionButton } from '../../components/atoms/ActionButton';
import type { MenuAct } from '../../components/atoms/ActionMenu';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { CopyFailed } from '../../parts/CopyAge';
import { PageShell } from '../../parts/PageShell';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageTabs, type PageTab } from '../../components/organisms/PageTabs';
import { SaveMessage } from '../../components/organisms/SaveMessage';
import { seesCollect, seesPrices, useDelivery, useStaff } from '../../sees';
import { callHref, phoneOf } from '../../staffNames';
import { staffPathFor } from '../../parts/personPaths';
import { useCodesNow } from '../../codeNow';
import { useMatches } from '../../useMatches';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';

/** A delivery note opened to be read: its number with the "⋯" menu, its badge with the marks and the day, the driver and the order it came from, the customer's card with the round call, a box that says where it stands, and tabs (a delivered note's proof first). A waiting one changes its day inside the information tab and ends with the cancel, which asks for a reason. From 1200 the head, the card, the box and the cancel stand in a column of 360 and the tabs beside it. */
export function DeliveryPage(page: PageProps) {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  // An address that is no delivery's id (an old one with a day in it, from a kept link) names none, and asks nothing.
  return madeOn(id) === null || filedKindOf(id) !== 'deliveries' ? (
    <NotThere back={{ href: '/deliveries', children: t('reconcile.back') }}>
      {t('orders.requestNotThere')}
    </NotThere>
  ) : (
    <DeliveryOf page={page} id={id} />
  );
}

/** The page of a delivery whose id is one, the day it was made read from it. */
function DeliveryOf({ page, id }: { page: PageProps; id: string }) {
  const { api } = page;
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const prices = seesPrices(page.user);
  const collects = seesCollect(page.user);
  const client = useQueryClient();
  const copy = useDelivery(page, { id });
  const phone = usePhone();
  const wide = useMatches(null, WIDE_QUERY);
  // A pull from the page's top reads the request again with what is drawn kept, while the page is read.
  const pulling = usePullMark(copy.check, phone, t('common.copyRefresh'));
  const { busy, outcome, run, clear } = useSave<DeliveryDoc>(page);
  const [cancelled, setCancelled] = useState(false);
  const [asking, setAsking] = useState(false);
  // The day's box of the card that moves a waiting delivery (the day picked, none until picked), and the day it was last moved to.
  const moving = useSave<DeliveryDoc>(page);
  const [picked, setPicked] = useState<string | null>(null);
  const [movedTo, setMovedTo] = useState<string | null>(null);
  // The tab the person opened; until one is, a delivered note opens its proof and any other its information.
  const [opened, setOpened] = useState<string | null>(null);
  const { doc } = copy;
  const request = doc?.record;
  const codes = useCodesNow(page, ['products']);
  const words = useStatusWords(page);
  const cancelAct = usePressActs(page)('request', 'cancel');
  const cancelColour = usePressColours(page)('request', 'cancel');
  // The way to the order is a link only for whoever may open orders; others read its number as words.
  const mayOpenOrder = can(page.user, 'orders.canView');
  // The driver's own number, where the staff's copy may be read: the "⋯" menu then offers the call.
  const staff = useStaff(page, { enabled: can(page.user, 'staff.canView') });
  const driver = staff.data?.people.find(({ employee }) => employee.id === request?.driver.id);
  const driverCall = driver === undefined ? undefined : callHref(phoneOf(driver.employee));

  async function cancel(version: string, reason?: string) {
    const result = await run(() => api.cancelDelivery(id, { version, reason }));
    if (result) {
      putDelivery(client, result.doc);
      setCancelled(true);
    }
  }

  async function move(version: string, day: string) {
    setMovedTo(null);
    const result = await moving.run(() => api.moveDelivery(id, { version, day }));
    if (result) {
      putDelivery(client, result.doc);
      setPicked(null);
      setMovedTo(result.doc.record.day);
    }
  }

  /** Their newer record is shown: a refusal here always carries it. */
  function showTheirs(current: DeliveryDoc) {
    clear();
    moving.clear();
    putDoc(client, dayCopy('deliveries', madeOn(current.record.id) as string), current);
  }

  const mayCancel =
    request?.state === 'waiting' && can(page.user, 'deliveries.canDelete') && doc !== null;

  /** The page of a note read, in one column or, from 1200, the head's column beside the tabs. */
  function layout(note: DeliveryDoc, one: DeliveryRequest) {
    const back = deliveriesBack(page.lists, one.day);
    const links = noteLinks(t, one, staffPathFor(page.user, one.driver.id), mayOpenOrder);
    const menu: MenuAct[] = [
      ...(driverCall === undefined
        ? []
        : [
            {
              label: t('orders.menuCall'),
              icon: <IconPhone size={ICON_SIZES.field} />,
              onClick: () => window.location.assign(driverCall),
            },
          ]),
      {
        label: t('orders.menuCopy'),
        icon: <IconCopy size={ICON_SIZES.field} />,
        onClick: () => void navigator.clipboard?.writeText(one.number),
      },
    ];
    const customer =
      one.state === 'waiting' ? (
        <FilledCustomer page={page} customer={one.customer}>
          {(filled) => <CustomerCard page={page} customer={filled} />}
        </FilledCustomer>
      ) : (
        <CustomerCard page={page} customer={one.customer} />
      );
    const move_ =
      one.state === 'waiting' && can(page.user, 'orders.canEdit') ? (
        <MoveDay
          hint={t('orders.moveDayLast', {
            day: shownDay(addDays(madeOn(one.id) as string, SEND_AHEAD_DAYS), language),
          })}
          minDay={
            [orderDayOf(one.order), addDays(madeOn(one.id) as string, -SEND_BEHIND_DAYS)].sort()[1]
          }
          maxDay={addDays(madeOn(one.id) as string, SEND_AHEAD_DAYS)}
          current={one.day}
          day={picked ?? one.day}
          busy={moving.busy}
          onDay={setPicked}
          onMove={(day) => void move(note.v, day)}
        />
      ) : null;
    const info: PageTab = {
      value: 'info',
      label: t('orders.tabInfo'),
      panel: <NoteInfo total={one.total} collects={collects} note={one.note} move={move_} />,
    };
    const lines: PageTab = {
      value: 'lines',
      label: t('orders.lines'),
      panel: <NoteLines request={one} codes={codes} prices={prices} totalShown={collects} />,
    };
    // A delivered note's proof comes first; the tuple's type says there is always a first tab.
    const tabs: [PageTab, ...PageTab[]] =
      one.state === 'delivered'
        ? [
            {
              value: 'proof',
              label: t('orders.proofTitle'),
              panel: <ProofPhotos page={page} id={one.id} bare />,
            },
            info,
            lines,
          ]
        : [info, lines];
    const value = tabs.some((tab) => tab.value === opened) ? opened! : tabs[0].value;
    const head = (
      <NoteHead
        request={one}
        today={page.today()}
        {...(!phone ? { back: { href: back, words: t('reconcile.back') } } : {})}
        badge={
          <StatusBadge
            status={one.state}
            word={words.of('request', one)}
            stepColour={words.colourOf('request', one)}
            stepIcon={words.iconOf('request', one)}
          />
        }
        menu={menu}
        driver={links.driver}
        order={links.order}
      />
    );
    const aside = (
      <>
        {customer}
        <KeepPlace page={page} customer={one.customer} />
        <NoteStatusBox page={page} doc={note} />
        {/* A company's own steps for a note, where it set any: nothing is drawn for one that set none. */}
        <DeliveryMoves
          key={`moves:${note.v}`}
          page={page}
          doc={note}
          busy={busy}
          onDone={(saved) => putDelivery(client, saved)}
          onTheirs={showTheirs}
        />
        <OpenToDeliver page={page} request={one} />
        {cancelled && (
          <FormMessage
            kind="success"
            act={
              mayOpenOrder ? (
                <ActionButton meaning="other" to={`/orders/${one.order.id}`}>
                  {t('orders.openOrder')}
                </ActionButton>
              ) : undefined
            }
          >
            {t('orders.requestCancelled')}
          </FormMessage>
        )}
        <SaveMessage
          outcome={outcome?.kind ?? null}
          words={{
            failed: t('orders.cancelFailed'),
            forbidden: t('orders.cancelRequestForbidden'),
            conflict: t('orders.conflict'),
            reload: t('orders.showTheirs'),
          }}
          onReload={() => outcome?.kind === 'conflict' && showTheirs(outcome.current!)}
        />
        {movedTo !== null && (
          <FormMessage kind="success">
            {t('orders.dayMoved', { day: shownDay(movedTo, language) })}
          </FormMessage>
        )}
        <SaveMessage
          outcome={moving.outcome?.kind ?? null}
          words={{
            failed: t(moving.detail === DAY_CLOSED ? 'orders.moveClosed' : 'orders.moveFailed'),
            forbidden: t('orders.moveForbidden'),
            conflict: t('orders.conflict'),
            reload: t('orders.showTheirs'),
          }}
          onReload={() =>
            moving.outcome?.kind === 'conflict' && showTheirs(moving.outcome.current!)
          }
        />
      </>
    );
    const cancelRow = mayCancel && (
      <>
        <CancelPress
          words={cancelAct ?? t('orders.cancelRequest')}
          colour={cancelColour}
          onPress={() => setAsking(true)}
        />
        <CancelAsk
          asking={asking}
          title={cancelAct ?? t('orders.cancelRequest')}
          text={t('orders.cancelRequestText')}
          confirm={
            cancelAct === undefined
              ? t('orders.cancelNoteConfirm')
              : t('orders.actOn', { act: cancelAct, number: one.number })
          }
          keep={t('orders.keepNote')}
          busy={busy}
          reasons={deliveryReasons(t)}
          onCancel={(reason) => void cancel(note.v, reason)}
          onClose={() => setAsking(false)}
        />
      </>
    );
    const tabbed = <PageTabs tabs={tabs} value={value} onChange={setOpened} />;
    return wide ? (
      <Box
        style={{
          display: 'grid',
          gridTemplateColumns: '360px minmax(0, 1fr)',
          gap: 24,
          alignItems: 'start',
        }}
      >
        <Stack gap="md">
          {head}
          {aside}
          {cancelRow}
        </Stack>
        <Box>{tabbed}</Box>
      </Box>
    ) : (
      <Stack gap="md">
        {head}
        {aside}
        {tabbed}
        {cancelRow}
      </Stack>
    );
  }

  return (
    <Loaded status={copy.status} onRetry={copy.reload}>
      {request === undefined || doc === null ? (
        <NotThere back={{ href: '/deliveries', children: t('reconcile.back') }}>
          {t('orders.requestNotThere')}
        </NotThere>
      ) : (
        <PageShell
          title={t('orders.requestHead', { number: request.number })}
          back={{ href: deliveriesBack(page.lists, request.day), children: t('reconcile.back') }}
          card={{ parent: t('nav.short.deliveries') }}
          // The page draws its own head, inside its columns; the shell keeps the floating back and the dock.
          head={<></>}
          status="ready"
          onRetry={copy.reload}
        >
          {pulling}
          <CopyFailed failed={copy.checkFailed} />
          {layout(doc, request)}
        </PageShell>
      )}
    </Loaded>
  );
}
