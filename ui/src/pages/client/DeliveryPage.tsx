import {
  can,
  dayCopy,
  type DeliveryDoc,
  type DeliveryRequest,
  type SavedDelivery,
  filedKindOf,
  type Language,
  madeOn,
} from '@credo/shared';
import { Box, Stack } from '@mantine/core';
import { IconCopy, IconPhone, IconPrinter } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { deliveriesBack } from './DeliveriesPage';
import {
  CancelPress,
  CustomerCard,
  deliveredWords,
  NoteHead,
  noteOrder,
  NoteInfo,
  NoteLines,
  NoteStatusBox,
} from '../../parts/DeliveryNote';
import { putDelivery, putDoc } from '../../copies';
import { usePressActs, usePressColours, useStatusWords } from '../../flow';
import { DeliveryMoves, useBackAct } from '../../parts/StatusMoves';
import { useDayMove } from '../../parts/DeliveryDayMove';
import { useDriverChange, useMayChangeDriver } from '../../parts/DriverChange';
import { useDriverNote } from '../../parts/DeliveryDriverNote';
import { useNotePin } from '../../parts/NotePin';
import { NoteOwn } from '../../parts/NoteOwn';
import { useListFields } from '../../listFields';
import { useOwnWindow } from '../../parts/RecordOwn';
import { Loaded } from '../../frame/Loaded';
import { CallAndMap } from '../../parts/CallAndMap';
import { FilledCustomer, KeepPlace } from '../../parts/CustomerContact';
import { NotThere } from '../../parts/NotThere';
import { OpenToDeliver } from '../../parts/OpenToDeliver';
import { CancelAsk, deliveryReasons } from '../../parts/OrderParts';
import { OrderHistory } from '../../parts/OrderHistory';
import { ProofList, ProofPhotos } from '../../parts/ProofPhotos';
import { StepSays } from '../../parts/StepSays';
import { type PageProps, useLoad } from '../../page';
import { useSave } from '../../useSave';
import { ICON_SIZES, WIDE_QUERY } from '../../design-system/tokens';
import type { MenuAct } from '../../components/atoms/ActionMenu';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { CopyFailed } from '../../parts/CopyAge';
import { PageShell } from '../../parts/PageShell';
import { PageTabs, type PageTab } from '../../components/organisms/PageTabs';
import { seesCollect, seesPrices, useDelivery, useStaff } from '../../sees';
import { usePresses } from '../../presses';
import { callHref, phoneOf } from '../../staffNames';
import { staffPathFor } from '../../parts/personPaths';
import { useCodesNow } from '../../codeNow';
import { useMatches } from '../../useMatches';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import { useSlips } from '../../useSlips';
import classes from './DeliveryPage.module.css';
import { toCollectShown } from '../../number';

/** A delivery note opened to be read: its number with the "⋯" menu, its badge with the marks, the order it came from, the delivered time on the badge's line or a cancelled note's box, and tabs (a delivered note's proof first). The information tab holds the day, the driver, the customer's card with the address and the map for every reader, the memo for the driver and the money to collect. A waiting note changes its day by the pencil beside it, for whoever may, in a small window, and ends with the cancel, which asks for a reason. From 1200 the head, the box and the cancel stand in a column of 360 and the tabs beside it. */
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
  const prices = seesPrices(page.user);
  const collects = seesCollect(page.user);
  const client = useQueryClient();
  const copy = useDelivery(page, { id });
  const phone = usePhone();
  const wide = useMatches(null, WIDE_QUERY);
  // A pull from the page's top reads the request again with what is drawn kept, while the page is read.
  const pulling = usePullMark(copy.check, phone, t('common.copyRefresh'));
  const presses = usePresses(page);
  const { busy, outcome, run, clear } = useSave<DeliveryDoc>(presses.page);
  const [asking, setAsking] = useState(false);
  // The tab the person opened; until one is, a note with a proof tab opens it and any other its information.
  const [opened, setOpened] = useState<string | null>(null);
  const { doc } = copy;
  const request = doc?.record;
  // what its driver photographed of a cancelled note, often after they reported it, or of one the office marked
  const photographed = useLoad(['delivery-photo', id], () => api.getDeliveryPhoto(id), page, {
    fresh: true,
    enabled:
      request?.state === 'cancelled' ||
      (request?.state === 'delivered' && request.markedBy !== undefined),
  });
  const dayMove = useDayMove(page, doc, showTheirs);
  const driverChange = useDriverChange(page, presses.page, doc, showTheirs);
  const driverNote = useDriverNote(page, doc, showTheirs);
  const notePin = useNotePin(page, doc, showTheirs);
  // The note's own values are changed by the office, in a window of the page's, while the note is not cancelled.
  const ownFields = useListFields('deliveries', page).fields;
  const ownWindow = useOwnWindow(page, {
    fields: ownFields,
    record: request && doc ? { v: doc.v, extra: request.extra } : null,
    may: request !== undefined && request.state !== 'cancelled' && can(page.user, 'orders.canEdit'),
    write: (extra, version) => api.saveDeliveryFields(id, { version, extra }),
    onSaved: (saved: SavedDelivery) => putDelivery(client, saved),
    onTheirs: showTheirs,
  });
  const codes = useCodesNow(page, ['products']);
  const words = useStatusWords(page);
  const slips = useSlips(page, codes);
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
      // the badge and the box under the head say it
      putDelivery(client, result.doc);
    }
  }

  /** Their newer record is shown: a refusal here always carries it. */
  function showTheirs(current: DeliveryDoc) {
    clear();
    dayMove.clear();
    driverChange.clear();
    driverNote.clear();
    notePin.clear();
    ownWindow.clear();
    putDoc(client, dayCopy('deliveries', madeOn(current.record.id) as string), current);
  }

  const stepBack = useBackAct(
    page,
    'request',
    doc,
    (status) => api.moveDeliveryStatus(id, { version: doc!.v, status }),
    (saved) => putDelivery(client, saved),
    showTheirs,
  );

  const mayMoveDay = request?.state === 'waiting' && can(page.user, 'orders.canEdit');
  const mayChangeDriver = useMayChangeDriver(page, presses) && request?.state === 'waiting';
  const mayCancel =
    request?.state === 'waiting' && presses.may({ press: 'cancelNote' }) && doc !== null;

  /** The page of a note read, in one column or, from 1200, the head's column beside the tabs. */
  function layout(note: DeliveryDoc, one: DeliveryRequest) {
    const back = deliveriesBack(page.lists, one.day);
    const menu: MenuAct[] = [
      ...(slips.may && one.state !== 'cancelled'
        ? [
            {
              label: t('slip.print'),
              icon: <IconPrinter size={ICON_SIZES.field} />,
              disabled: slips.busy,
              onClick: () => slips.print([one]),
            },
          ]
        : []),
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
      ...notePin.acts,
      ...stepBack.acts,
    ];
    const card = (filled: DeliveryRequest['customer']) => (
      <CustomerCard
        page={page}
        customer={filled}
        acts={<CallAndMap customer={filled} callOnPhoneAlone />}
      />
    );
    const total = toCollectShown(one);
    const info: PageTab = {
      value: 'info',
      label: t('orders.tabInfo'),
      panel: (
        <NoteInfo
          day={one.day}
          onMoveDay={mayMoveDay ? dayMove.ask : undefined}
          driver={{ name: one.driver.name, to: staffPathFor(page.user, one.driver.id) }}
          onChangeDriver={mayChangeDriver ? driverChange.ask : undefined}
          customer={
            <Stack gap="sm">
              {one.state === 'waiting' ? (
                <FilledCustomer page={page} customer={one.customer}>
                  {card}
                </FilledCustomer>
              ) : (
                card(one.customer)
              )}
              {notePin.under}
              <KeepPlace page={page} customer={one.customer} />
            </Stack>
          }
          driverNote={driverNote.field}
          own={<NoteOwn page={page} request={one} titled act={ownWindow.act} />}
          total={total}
          collects={collects}
        />
      ),
    };
    const lines: PageTab = {
      value: 'lines',
      label: t('orders.lines'),
      panel: (
        <NoteLines
          request={one}
          codes={codes}
          prices={prices}
          totalShown={collects}
          user={page.user}
        />
      ),
    };
    const photos: PageTab[] =
      (one.state === 'cancelled' || one.markedBy !== undefined) &&
      photographed.data &&
      photographed.data.photos.length > 0
        ? [
            {
              value: 'photos',
              label: t('orders.proofTitle'),
              panel: (
                <ProofList
                  photos={photographed.data.photos}
                  onRetry={() => void photographed.check()}
                  cancelled={one.state === 'cancelled'}
                  grid
                />
              ),
            },
          ]
        : [];
    // The note's history is its part of its order's, so whoever may open orders reads it.
    const history: PageTab[] = mayOpenOrder
      ? [
          {
            value: 'history',
            label: t('history.title'),
            panel: (
              <OrderHistory page={page} id={one.order.id} version={note.v} delivery={one.id} />
            ),
          },
        ]
      : [];
    const read: [PageTab, ...PageTab[]] = [info, lines, ...photos, ...history];
    // The proof of a note its driver delivered comes first; the tuple's type says there is always a first tab. A note the
    // office marked delivered has no photo, and its badge's line says who and when.
    const tabs: [PageTab, ...PageTab[]] =
      one.state === 'delivered' && one.markedBy === undefined
        ? [
            {
              value: 'proof',
              label: t('orders.proofTitle'),
              panel: <ProofPhotos page={page} id={one.id} grid />,
            },
            ...read,
          ]
        : read;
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
        delivered={deliveredWords(t, one, i18n.language as Language, page.user)}
        order={noteOrder(t, one, mayOpenOrder)}
      />
    );
    const aside = (
      <>
        <NoteStatusBox page={page} doc={note} />
        {/* A company's own steps for a note, where it set any: nothing is drawn for one that set none. */}
        <DeliveryMoves
          key={`moves:${note.v}`}
          page={page}
          doc={note}
          busy={busy || stepBack.busy}
          below={stepBack.says}
          onDone={(saved) => putDelivery(client, saved)}
          onTheirs={showTheirs}
        />
        <OpenToDeliver page={page} request={one} />
        <StepSays
          save={{ outcome }}
          failed={t('orders.cancelFailed')}
          forbidden={t(presses.on ? 'orders.pressForbidden' : 'orders.cancelRequestForbidden')}
          onTheirs={showTheirs}
        />
        {dayMove.says}
        {driverChange.says}
        {driverNote.says}
        {notePin.says}
        {ownWindow.says}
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
          subject={`${one.number} · ${one.customer.name}`}
          text={t('orders.cancelRequestText')}
          confirm={cancelAct ?? t('orders.cancelNoteConfirm')}
          keep={t('orders.keepNote')}
          busy={busy}
          reasons={deliveryReasons(t, page.failReasons)}
          onCancel={(reason) => void cancel(note.v, reason)}
          onClose={() => setAsking(false)}
        />
      </>
    );
    const tabbed = <PageTabs tabs={tabs} value={value} onChange={setOpened} />;
    return wide ? (
      <Box className={classes.wide}>
        <Stack gap="md">
          {head}
          {aside}
        </Stack>
        {/* The take-away is the page's last part at this width too, under the tabs. */}
        <Stack gap="md">
          <Box>{tabbed}</Box>
          {cancelRow}
        </Stack>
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
          title={t('orders.requestTitle', { number: request.number })}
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
          {mayMoveDay && dayMove.window}
          {mayChangeDriver && driverChange.window}
          {driverNote.window}
          {notePin.window}
          {ownWindow.window}
          {slips.paper}
        </PageShell>
      )}
    </Loaded>
  );
}
