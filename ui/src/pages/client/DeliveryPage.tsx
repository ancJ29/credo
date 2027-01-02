import {
  can,
  type DeliveryDoc,
  type DeliveryRequest,
  type SavedDelivery,
  filedKindOf,
  type Language,
  madeOn,
} from '@credo/shared';
import { MessagePhotos } from '../../parts/MessagePhotos';
import { Stack } from '@mantine/core';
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
import { putDelivery, showDelivery } from '../../copies';
import { backMovesFor, useFlow, usePressActs, usePressColours, useStatusWords } from '../../flow';
import { DeliveryMoves, useBackAct } from '../../parts/StatusMoves';
import { useDayMove } from '../../parts/DeliveryDayMove';
import { useDriverChange } from '../../parts/DriverChange';
import { useDriverNote } from '../../parts/DeliveryDriverNote';
import { useNotePin } from '../../parts/NotePin';
import { NoteOwn, noteSources, useNoteFields } from '../../parts/NoteOwn';
import { OrderHead } from '../../parts/OrderHead';
import { CustomerFact, useAddressFact, useOwnGroup } from '../../parts/RecordCells';
import { RecordFacts } from '../../components/organisms/RecordFacts';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ActionMenu, type MenuAct } from '../../components/atoms/ActionMenu';
import { Caption } from '../../components/atoms/Caption';
import { NoteMark } from '../../components/atoms/NoteMark';
import { PersonName } from '../../components/atoms/PersonName';
import { isLate, isUrgent } from '../../deliveryMarks';
import { shownDay } from '../../day';
import { useListFields } from '../../listFields';
import { useOwnWindow } from '../../parts/RecordOwn';
import { Loaded } from '../../frame/Loaded';
import { CallAndMap } from '../../parts/CallAndMap';
import { FilledCustomer, KeepPlace } from '../../parts/CustomerContact';
import { NotThere } from '../../parts/NotThere';
import { OpenToDeliver, opensToDeliver } from '../../parts/OpenToDeliver';
import { deliveryPath } from '../../parts/DayDeliveries';
import { NotePhone, type NotePresses, PhoneNotePresses } from '../../parts/NotePhone';
import { CancelAsk, deliveryReasons, LinesTable } from '../../parts/OrderParts';
import { OrderMessage } from '../../parts/OrderMessage';
import { OrderHistory } from '../../parts/OrderHistory';
import { ProofList, ProofPhotos } from '../../parts/ProofPhotos';
import { StepSays } from '../../parts/StepSays';
import { type PageProps, useLoad } from '../../page';
import { useSave } from '../../useSave';
import { ICON_SIZES, WIDE_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { useRecordRead } from '../../parts/useRecordRead';
import { PageShell } from '../../parts/PageShell';
import { PageTabs, type PageTab } from '../../components/organisms/PageTabs';
import { seesCollect, seesPrices, useDelivery, useStaff } from '../../sees';
import { usePresses } from '../../presses';
import { callHref, phoneOf } from '../../staffNames';
import { productPathFor, staffPathFor } from '../../parts/personPaths';
import { useCodesNow } from '../../codeNow';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import { useSlips } from '../../useSlips';
import { toCollectShown, useCollectWords } from '../../number';

/** A delivery note opened to be read: its number with the "⋯" menu, its badge with the marks, the order it came from, the delivered time on the badge's line or a cancelled note's box, and tabs (a delivered note's proof first). On a phone the information tab holds the day, the driver, the customer's card with the address and the map for every reader, the memo for the driver and the money to collect, and the cancel ends the page (`NotePhone`); its presses are the foot's and the top row's "⋯". From 768 those stand in one card (`RecordFacts`) over the tabs, the order among them, and every act in one row under the head (`OrderHead`), the cancel at its end. A waiting note changes its day by the pencil beside it, for whoever may, in a small window; the cancel asks for a reason. */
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
  const recordRead = useRecordRead(page, copy);
  const phone = usePhone();
  const wide = useMatches(null, WIDE_QUERY);
  const flow = useFlow(page);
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
  const driverChange = useDriverChange(page, presses, doc, showTheirs);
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
  const noteFields = useNoteFields(page);
  const addressFact = useAddressFact();
  const ownGroup = useOwnGroup();
  const collectWords = useCollectWords();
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
    showDelivery(client, current);
  }

  const stepBack = useBackAct(
    page,
    'request',
    doc,
    (status) => api.moveDeliveryStatus(id, { version: doc!.v, status }),
    (saved) => putDelivery(client, saved),
    showTheirs,
  );

  const mayCancel =
    request?.state === 'waiting' && presses.may({ press: 'cancelNote' }) && doc !== null;

  /** The note's other acts: the print and the "⋯" menu's. */
  function menuOf(one: DeliveryRequest) {
    const printing: MenuAct[] =
      slips.may && one.state !== 'cancelled'
        ? [
            {
              label: t('slip.print'),
              icon: <IconPrinter size={ICON_SIZES.field} />,
              disabled: slips.busy,
              onClick: () => slips.print([one]),
            },
          ]
        : [];
    const others: MenuAct[] = [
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
    // The print is in a phone's menu; from 768 it is a press of the acts' row.
    return { printing, menu: phone ? [...printing, ...others] : others };
  }

  /** The page of a note read: on a phone one column with its information in a tab; from 768 the head, one row of acts, one card of facts and the tabs under it. */
  function layout(note: DeliveryDoc, one: DeliveryRequest, atFoot: NotePresses) {
    const back = deliveriesBack(page.lists, one.day);
    const { printing, menu } = menuOf(one);
    // A "⋯" that would stand alone in the row over one or two acts is those acts, each a worded press.
    const offered = presses.moves('request', one, i18n.language as Language);
    const bare =
      !phone &&
      printing.length === 0 &&
      !mayCancel &&
      !opensToDeliver(page.user, one, wide) &&
      offered.length === backMovesFor(flow, 'request', one, offered).length &&
      menu.length <= 2;
    const worded = bare ? menu : printing;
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
          onMoveDay={dayMove.ask}
          driver={{ name: one.driver.name, to: staffPathFor(page.user, one.driver.id) }}
          onChangeDriver={driverChange.ask}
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
      // from 768 the goods are the order's table
      panel: (
        <OrderMessage
          ruledAbove={!phone && collects && one.total !== undefined}
          count={one.lines.length}
          message={one.message}
          photos={<MessagePhotos page={page} of={{ note: one.id }} ids={one.message?.photos} />}
        >
          {phone ? (
            <NoteLines
              fields={noteFields.goods}
              request={one}
              codes={codes}
              prices={prices}
              totalShown={collects}
              user={page.user}
            />
          ) : (
            <LinesTable
              fields={noteFields.goods}
              lines={one.lines}
              total={one.total}
              codes={codes}
              prices={prices}
              totalShown={collects}
              productTo={(productId) => productPathFor(page.user, productId)}
              unitUnder={!wide}
            />
          )}
        </OrderMessage>
      ),
    };
    // Drawn where the read failed too: a note with no tab is one with no photos. A retry keeps the tab while it reads.
    const photos: PageTab[] =
      (one.state === 'cancelled' || one.markedBy !== undefined) &&
      (photographed.status === 'failed' ||
        (opened === 'photos' && photographed.status === 'loading') ||
        (photographed.data?.photos.length ?? 0) > 0)
        ? [
            {
              value: 'photos',
              label: t('orders.proofTitle'),
              panel: (
                <Loaded
                  status={photographed.status}
                  onRetry={() => {
                    setOpened('photos');
                    photographed.reload();
                  }}
                >
                  <ProofList
                    api={page.api}
                    photos={photographed.data?.photos ?? []}
                    onRetry={() => void photographed.check()}
                    cancelled={one.state === 'cancelled'}
                    grid
                  />
                </Loaded>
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
    // from 768 the facts are a card, always in view, and no tab
    const shown: [PageTab, ...PageTab[]] = phone ? read : [lines, ...photos, ...history];
    const tabs: [PageTab, ...PageTab[]] =
      one.state === 'delivered' && one.markedBy === undefined
        ? [
            {
              value: 'proof',
              label: t('orders.proofTitle'),
              panel: <ProofPhotos page={page} id={one.id} grid />,
            },
            ...shown,
          ]
        : shown;
    const value = tabs.some((tab) => tab.value === opened) ? opened! : tabs[0].value;
    const badge = (
      <StatusBadge
        status={one.state}
        word={words.of('request', one)}
        stepColour={words.colourOf('request', one)}
      />
    );
    const delivered = deliveredWords(t, one, i18n.language as Language, page.user);
    const says = (
      <>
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
    const cancelPress = mayCancel && (
      <CancelPress
        inRow={!phone}
        words={cancelAct ?? t('orders.cancelRequest')}
        colour={cancelColour}
        onPress={() => setAsking(true)}
      />
    );
    const cancelAsk = mayCancel && (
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
    );
    const tabbed = <PageTabs tabs={tabs} value={value} onChange={setOpened} />;
    if (phone)
      return (
        <NotePhone
          head={
            <>
              <NoteHead
                request={one}
                today={page.today()}
                badge={badge}
                delivered={delivered}
                order={noteOrder(t, one, mayOpenOrder)}
              />
              {recordRead.says}
            </>
          }
          box={<NoteStatusBox page={page} doc={note} />}
          says={
            <>
              {atFoot.says}
              {says}
            </>
          }
          tabs={tabbed}
          cancel={cancelPress}
          cancelAsk={cancelAsk}
        />
      );
    // A company's own steps for a note, where it set any: nothing is drawn for one that set none.
    const moves = (
      <DeliveryMoves
        key={`moves:${note.v}`}
        page={page}
        doc={note}
        busy={busy || stepBack.busy}
        inline
        below={stepBack.says}
        onDone={(saved) => putDelivery(client, saved)}
        onTheirs={showTheirs}
      />
    );
    const facts = (filled: DeliveryRequest['customer']) => (
      <RecordFacts
        groups={[
          {
            key: 'customer',
            facts: [
              {
                key: 'customer',
                full: true,
                label: t('orders.customer'),
                children: <CustomerFact page={page} customer={filled} />,
              },
            ],
          },
          {
            key: 'delivery',
            facts: [
              {
                key: 'driver',
                label: t('orders.driver'),
                value: (
                  <PersonName name={one.driver.name} to={staffPathFor(page.user, one.driver.id)} />
                ),
                ...(driverChange.ask && {
                  act: {
                    words: t('driverChange.change'),
                    onPress: driverChange.ask,
                    pencil: true,
                  },
                }),
              },
              {
                key: 'day',
                label: t('orders.noteDay'),
                value: shownDay(one.day, i18n.language as Language),
                ...(dayMove.ask && {
                  act: { words: t('orders.moveDay'), onPress: dayMove.ask, pencil: true },
                }),
              },
              {
                key: 'order',
                label: t('flow.kind.order'),
                value: (
                  <PersonName
                    name={one.order.number}
                    to={mayOpenOrder ? `/orders/${one.order.id}` : undefined}
                    whole
                  />
                ),
              },
              collects &&
                total !== undefined && {
                  key: 'collect',
                  label: t('orders.collectTotal'),
                  value: collectWords(total),
                },
              // under the address what the page offers of it: its pin, and keeping it for the customer
              addressFact(
                filled,
                <Stack gap={0} align="flex-start">
                  {notePin.under}
                  <KeepPlace page={page} customer={one.customer} />
                </Stack>,
              ),
              driverNote.cell,
            ],
          },
          ownGroup(noteSources(noteFields, one), ownWindow.act),
        ]}
      />
    );
    return (
      <Stack gap="md">
        <OrderHead
          number={t('orders.requestTitle', { number: one.number })}
          code={one.number}
          status={one.state}
          statusWord={words.of('request', one)}
          statusColour={words.colourOf('request', one)}
          facts=""
          back={{ href: back, children: t('reconcile.back'), parent: t('nav.short.deliveries') }}
          tags={
            <>
              {isLate(one, page.today()) && <NoteMark kind="late" />}
              {isUrgent(one) && <NoteMark kind="urgent" />}
              {delivered !== undefined && <Caption component="span">{delivered}</Caption>}
            </>
          }
          menu={bare ? undefined : <ActionMenu label={t('orders.requestActs')} acts={menu} />}
          buttons={
            <>
              {moves}
              <div data-act="press">
                <OpenToDeliver page={page} request={one} />
              </div>
              {worded.map((act) => (
                <div key={act.label} data-act="press">
                  <ActionButton
                    meaning="plain"
                    icon={act.icon}
                    disabled={act.disabled}
                    onClick={act.onClick}
                  >
                    {act.label}
                  </ActionButton>
                </div>
              ))}
              {cancelPress && <div data-act="take">{cancelPress}</div>}
              <div data-act="under">{says}</div>
            </>
          }
        />
        {recordRead.says}
        <NoteStatusBox page={page} doc={note} />
        {one.state === 'waiting' ? (
          <FilledCustomer page={page} customer={one.customer}>
            {facts}
          </FilledCustomer>
        ) : (
          facts(one.customer)
        )}
        {tabbed}
        {cancelAsk}
      </Stack>
    );
  }

  // a phone draws the press to the driver's page at its foot, and the note's other acts in the top row's "⋯"
  const toDriver =
    request && opensToDeliver(page.user, request, wide)
      ? {
          key: 'driver',
          word: t('myDeliveries.open'),
          meaning: 'main' as const,
          to: deliveryPath(request, true),
        }
      : undefined;

  return (
    <Loaded status={copy.status} onRetry={recordRead.reload}>
      {request === undefined || doc === null ? (
        <NotThere back={{ href: '/deliveries', children: t('reconcile.back') }}>
          {t('orders.requestNotThere')}
        </NotThere>
      ) : (
        <PhoneNotePresses
          page={page}
          doc={doc}
          open={toDriver}
          busy={busy}
          back={stepBack}
          onDone={(saved) => putDelivery(client, saved)}
          onTheirs={showTheirs}
        >
          {(atFoot) => (
            <PageShell
              title={t('orders.requestTitle', { number: request.number })}
              back={{
                href: deliveriesBack(page.lists, request.day),
                children: t('reconcile.back'),
              }}
              card={{
                parent: t('nav.short.deliveries'),
                more: {
                  label: t('orders.requestActs'),
                  acts: menuOf(request).menu,
                },
              }}
              // The page draws its own head, inside its columns; the shell keeps the top row and the foot.
              head={<></>}
              foot={phone && atFoot.foot}
              status="ready"
              onRetry={copy.reload}
            >
              {pulling}
              {layout(doc, request, atFoot)}
              {dayMove.window}
              {driverChange.window}
              {driverNote.window}
              {notePin.window}
              {ownWindow.window}
              {slips.paper}
            </PageShell>
          )}
        </PhoneNotePresses>
      )}
    </Loaded>
  );
}
