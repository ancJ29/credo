import {
  addDays,
  DAY_CLOSED,
  type DeliveryDoc,
  filedKindOf,
  type Language,
  madeOn,
  PHOTOS_FULL,
  PROOF_MAX,
  type SavedDelivery,
  toCollectOf,
  type DeliveryRequest,
  picksTable,
  reportsNow,
} from '@credo/shared';
import { MessagePhotos } from '../../parts/MessagePhotos';
import { Group, Stack, Text } from '@mantine/core';
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconCamera,
  IconCheck,
  IconCircleX,
  IconCopy,
  IconList,
  IconRefresh,
} from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { putDelivery, showDelivery } from '../../copies';
import { usePressActs, usePressColours, useStatusWords } from '../../flow';
import { DeliveryMoves, useBackAct, useNextAct } from '../../parts/StatusMoves';
import { dayOf, minuteOf, shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { CallAndMap } from '../../parts/CallAndMap';
import { FilledCustomer, useContactFix } from '../../parts/CustomerContact';
import { NotThere } from '../../parts/NotThere';
import { StepSays } from '../../parts/StepSays';
import { deliveryReasons, useReason } from '../../parts/OrderParts';
import { OrderMessage } from '../../parts/OrderMessage';
import { ProofList } from '../../parts/ProofPhotos';
import { CustomerCard, deliveredWords, NoteHead, StatusBox } from '../../parts/DeliveryNote';
import { myDeliveriesBack } from './MyDeliveriesPage';
import { takesFirst } from '../../driverTabs';
import { numberOf, useCollectWords } from '../../number';
import { type PageProps, useLoad } from '../../page';
import { carries, useDelivery } from '../../sees';
import { useSave } from '../../useSave';
import { flowIconNode, ICON_SIZES, TYPE, WIDTHS } from '../../design-system/tokens';
import { ActionButton } from '../../components/atoms/ActionButton';
import { BarPress } from '../../components/atoms/BarPress';
import { useIconSizes } from '../../iconSizes';
import { OpenPress } from '../../components/atoms/OpenPress';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import type { MenuAct } from '../../components/atoms/ActionMenu';
import { CopyFailed } from '../../parts/CopyAge';
import { PageShell } from '../../parts/PageShell';
import { AmountBox } from '../../components/atoms/AmountBox';
import { FormMessage } from '../../components/molecules/FormMessage';
import { HeldPhotos } from '../../components/atoms/HeldPhotos';
import { NoteOwn } from '../../parts/NoteOwn';
import { NoteMark } from '../../components/atoms/NoteMark';
import { useOpenedNote } from '../../useChanged';
import { LineRows } from '../../components/atoms/LineRows';
import { PicksTable } from '../../components/molecules/PicksTable';
import { CameraView } from '../../components/organisms/CameraView';
import { BottomBar } from '../../components/organisms/BottomBar';
import { useCodesNow } from '../../codeNow';
import { useListFields } from '../../listFields';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import classes from './MyDeliveryPage.module.css';
import { useDeliveryPhotos } from './useDeliveryPhotos';

/**
 * One of the driver's requests opened on the phone: the customer, the goods and the money to
 * collect, and for a waiting one a single button, Delivered, which on a phone opens the app's own camera (no way to an
 * old picture; where it is refused or missing, the phone's own camera app by the file input, marked a file's) and from
 * 768 the file input. The photo is made small and shown before it is sent, to send or to take again; a send that
 * fails keeps it. The place is read once while the camera is open and goes with a shot of it, never with a file's.
 * A cancelled request says why; its driver may still take photos of it, and of a delivered one until its day is closed, each sent as it is kept. A photo is kept on the device until it is sent or removed.
 * On a phone nothing folds: the card, then the customer, the goods and the money open, the presses full width.
 */
export function MyDeliveryPage(page: PageProps) {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  // An address that is no delivery's id (an old one with a day in it, from a kept link) names none, and asks nothing.
  return madeOn(id) === null || filedKindOf(id) !== 'deliveries' ? (
    <NotThere back={{ href: myDeliveriesBack(page.lists), children: t('myDeliveries.back') }}>
      {t('orders.requestNotThere')}
    </NotThere>
  ) : page.changesDriver ? (
    <OwnOrOther page={page} id={id} />
  ) : (
    <MyDeliveryOf page={page} id={id} />
  );
}

/** Where the company changes drivers, a note the day's copy lacks once read, or holds under another driver's name, is
 * not this person's: then the page says so, with the photos still on this device, and holds no press but the way back.
 * The note given away is not sent to them (`partSent`), so the words are true of a wrong link too. */
function OwnOrOther({ page, id }: { page: PageProps; id: string }) {
  const { doc, status } = useDelivery(page, { id });
  return status === 'ready' && !(doc && carries(page.user, doc.record)) ? (
    <OtherDriver page={page} id={id} />
  ) : (
    <MyDeliveryOf page={page} id={id} />
  );
}

function OtherDriver({ page, id }: { page: PageProps; id: string }) {
  const { t } = useTranslation();
  const [held, setHeld] = useState(0);
  const store = page.held;
  // Nothing to call off: another note's page is drawn anew (`ByRecord`), and an answer after this one is left sets
  // nothing.
  useEffect(() => {
    void store?.read(id).then((stored) => setHeld(stored.length));
  }, [store, id]);
  return (
    <Stack gap="md">
      <NotThere back={{ href: myDeliveriesBack(page.lists), children: t('myDeliveries.back') }}>
        {t('driverChange.otherDriver')}
      </NotThere>
      {held > 0 && (
        <FormMessage kind="info" standing>
          {t(held === 1 ? 'driverChange.photosOne' : 'driverChange.photos', { count: held })}
        </FormMessage>
      )}
    </Stack>
  );
}

/** The page of a delivery whose id is one, the day it was made read from it. */
function MyDeliveryOf({ page, id }: { page: PageProps; id: string }) {
  const { api } = page;
  const { t, i18n } = useTranslation();
  const icons = useIconSizes();
  const collectWords = useCollectWords();
  const client = useQueryClient();
  const copy = useDelivery(page, { id }, { own: true });
  const phone = usePhone();
  // A pull from the page's top reads the request again with what is drawn kept, while the page is read.
  const pulling = usePullMark(copy.check, phone, t('common.copyRefresh'));
  const language = i18n.language as Language;
  /** The day the delivery was for when the page first showed it: a waiting delivery that is for another day now was
   * moved by the office, whether this phone met the move by its own minute's ask or a press was refused for it. */
  const [shownFor, setShownFor] = useState<string | null>(null);
  // Where drivers change, a press refused may be a note no longer theirs: the day's copy is read at once.
  const acting = page.changesDriver
    ? {
        ...page,
        onForbidden: () => {
          page.onForbidden?.();
          void copy.check();
        },
      }
    : page;
  const { busy, detail, outcome, run, clear: forget } = useSave<never>(acting);
  // "Không giao được": its own save, so the photo's message is not shared with it
  const failing = useSave<DeliveryDoc>(acting);
  /** Whether "Không giao được" is open with its reasons, and the one chosen or typed. */
  const [failOpen, setFailOpen] = useState(false);
  const why = useReason(
    deliveryReasons(t, page.failReasons),
    true,
    page.speaks,
    t('myDeliveries.failWhy'),
  );
  const { doc } = copy;
  const request = doc?.record;
  const words = useStatusWords(page);
  // Where the goods are taken first, nothing is reported, delivered or not, until they are.
  const takes = takesFirst(words.flow);
  // a cancelled note opened is written down only where one is told
  const changed = useOpenedNote(takes ? page : { ...page, told: undefined }, request);
  /** Holds the head of the reasons, which takes the hand as the foot's press opens them. */
  const failHead = useRef<HTMLDivElement>(null);
  const untaken = request?.state === 'waiting' && !reportsNow(words.flow, request);
  // The reasons are open only while the delivery still waits: sent, or cancelled by the office meanwhile, the goods show again.
  const reasonsOpen = failOpen && request?.state === 'waiting' && !untaken;
  if (request !== undefined && shownFor === null) setShownFor(request.day);
  const movedTo = request?.state === 'waiting' && request.day !== shownFor ? request.day : null;
  const codes = useCodesNow(page, ['products']);
  // whose options order the columns of a picked line's table
  const productFields = useListFields('products', page).fields;
  // “Báo đã giao”: the act the company named for the delivered step, else credo's words
  const deliverAct = usePressActs(page)('request', 'deliver') ?? t('myDeliveries.send');
  const deliverColour = usePressColours(page)('request', 'deliver');
  // the photos of one that no longer waits, sent with the driver's report or after it
  const kept = useLoad(['delivery-photo', id], () => api.getDeliveryPhoto(id), page, {
    fresh: true,
    enabled: request !== undefined && request.state !== 'waiting',
  });
  const keptCount = kept.data?.photos.length ?? 0;
  const {
    photos,
    photo,
    setChosen,
    problem,
    camera,
    cameraOpen,
    closeCamera,
    choose,
    shoot,
    taken,
    takePicture,
    useFile,
    send,
    upload,
    clear,
    attach,
    unanswered,
    remove,
    heldIds,
  } = useDeliveryPhotos({ page, id, request, run, onAttached: () => void kept.check() });
  const delivered = request?.state === 'delivered';
  // The server's answer says a day closed for this driver, on the read or on a send refused for it.
  const closed = delivered && (kept.data?.closed === true || detail === DAY_CLOSED);
  // The photos held are sent by the report while it waits, and by their own press after.
  const held = request !== undefined && request.state !== 'waiting' && photos.length > 0;
  const more = delivered && !closed && kept.status === 'ready' && keptCount < PROOF_MAX;
  // why the last send of the photos or of the report did not go through, in its own words
  const failedWhy =
    outcome === null || closed
      ? undefined
      : detail === DAY_CLOSED
        ? t('myDeliveries.dayClosed')
        : detail === PHOTOS_FULL
          ? t('myDeliveries.photoFull', { max: PROOF_MAX })
          : // the network is named only where no answer came
            t(unanswered ? 'myDeliveries.unsentText' : 'myDeliveries.unsentAgain');
  // The foot's press over held photos: the report, or its send again after one that did not go.
  const resends = outcome !== null && detail !== DAY_CLOSED;
  const reportAct = resends
    ? t('myDeliveries.resend')
    : takes
      ? t('myDeliveries.finish', {
          act: deliverAct.charAt(0).toLocaleLowerCase(language) + deliverAct.slice(1),
        })
      : deliverAct;
  // Photos still here after a send that failed, or on a note that no longer waits, stay in view over the foot. While
  // the note waits, what did not go is the report itself, said before anything about its photos; with "Không giao
  // được" open the foot is that report's, which says its own failure. A closed day is said of the photos alone once
  // the note no longer waits: there is no day to move then.
  const unsent =
    photos.length > 0 && !reasonsOpen && (held || outcome !== null) ? (
      <FormMessage
        kind="error"
        title={
          request?.state === 'waiting'
            ? t('myDeliveries.notReported')
            : t('myDeliveries.notSent', { count: photos.length })
        }
      >
        {closed || (held && detail === DAY_CLOSED)
          ? t('myDeliveries.photoClosed')
          : (failedWhy ?? t('myDeliveries.unsentAgain'))}
      </FormMessage>
    ) : null;

  /** The delivery could not be made: the photos held go first, then it is cancelled with the reason, its order freed for the office to give again. */
  async function fail(version: string, reason: string) {
    const result = await failing.run(
      async () => {
        const current = await upload();
        return current
          ? { kind: 'conflict', current }
          : api.failDelivery(id, { version, reason, photos: heldIds() });
      },
      // No longer waiting: the photos reached it, so none is left to send.
      (current) => {
        if (current && current.record.state !== 'waiting') clear();
      },
    );
    if (!result) return;
    putDelivery(client, result.doc);
    clear();
  }

  const today = page.today();
  const dayWords = (day: string) => {
    const date = shownDay(day, language);
    return day === today
      ? t('myDeliveries.forToday', { date })
      : day === addDays(today, 1)
        ? t('myDeliveries.forTomorrow', { date })
        : day === addDays(today, -1)
          ? t('myDeliveries.forYesterday', { date })
          : t('myDeliveries.forOtherDay', { date });
  };
  // A cancelled note's day is no day still to come: it says whose day the note was.
  const dayOfCancelled = (note: DeliveryRequest) =>
    note.state === 'cancelled'
      ? t('orders.noteOfDay', { day: shownDay(note.day, language) })
      : undefined;
  // A delivered note says when, and who marked it, in place of its planned day, as the office's page does.
  const deliveredLine = request && deliveredWords(t, request, language, page.user);
  const dayLine = (note: DeliveryRequest) =>
    deliveredLine ? undefined : (dayOfCancelled(note) ?? dayWords(note.day));
  // The list as the driver left it, every way back to it.
  const list = myDeliveriesBack(page.lists);
  const back = (
    <Link to={list} className={classes.back} aria-label={t('myDeliveries.back')}>
      <IconArrowLeft size={icons.bar} aria-hidden />
    </Link>
  );
  const fix = useContactFix(page, request?.customer, request?.state === 'waiting');
  /** What a move of the delivery saved, and the newer record one met, both put on the page. */
  const moved = (saved: SavedDelivery) => putDelivery(client, saved);
  const theirs = (current: DeliveryDoc) => showDelivery(client, current);
  const stepBack = useBackAct(
    acting,
    'request',
    doc,
    (status) => api.moveDeliveryStatus(id, { version: doc!.v, status }),
    moved,
    theirs,
  );
  // the step the driver takes before the report, where the company's line has one and this reader may press it
  const start = useNextAct(
    acting,
    'request',
    doc,
    (status) => api.moveDeliveryStatus(id, { version: doc!.v, status }),
    moved,
    theirs,
  );
  // It is the foot's press until it is taken, the photo then standing where it was; a photo held or
  // "Không giao được" open keeps the foot's own press. Where the goods are taken first, no held photo does.
  const startAtFoot =
    start.next !== undefined &&
    request?.state === 'waiting' &&
    !reasonsOpen &&
    (untaken || photos.length === 0);
  const menu: MenuAct[] = [
    {
      label: t('orders.menuCopy'),
      icon: <IconCopy size={ICON_SIZES.field} />,
      onClick: () => void navigator.clipboard?.writeText(request!.number),
    },
    ...(fix.act === null ? [] : [fix.act]),
    ...stepBack.acts,
  ];

  return (
    <Loaded status={copy.status} onRetry={copy.reload}>
      {request === undefined ? (
        <NotThere back={{ href: list, children: t('myDeliveries.back') }}>
          {t('orders.requestNotThere')}
        </NotThere>
      ) : (
        <PageShell
          title={t('orders.requestTitle', { number: request.number })}
          back={{ href: list, children: t('myDeliveries.back') }}
          card={{
            words: deliveredLine
              ? t('orders.deliveredAt', {
                  time: minuteOf(request.deliveredAt!, language),
                  day: dayOf(request.deliveredAt!, language),
                })
              : (dayOfCancelled(request) ?? t('orders.forDay', { day: dayWords(request.day) })),
            parent: t('nav.myDeliveries'),
          }}
          // the page's own foot holds the way back
          ownBack
          head={
            <div className={classes.head}>
              <NoteHead
                request={request}
                today={today}
                dayWords={dayLine(request)}
                dayChanged={changed?.day}
                delivered={deliveredLine}
                badge={
                  <StatusBadge
                    status={request.state}
                    word={words.of('request', request)}
                    stepColour={words.colourOf('request', request)}
                  />
                }
                menu={menu}
                loneAct
              />
            </div>
          }
          status="ready"
          onRetry={copy.reload}
        >
          <div className={classes.page}>
            {pulling}
            {fix.dialog}
            <CopyFailed failed={copy.checkFailed} />
            {request.state === 'cancelled' && request.cancelReason !== undefined && (
              <StatusBox
                state="cancelled"
                colour={words.colourOf('request', request)}
                icon={words.iconOf('request', request)}
                title={t('orders.cancelledWhy', { reason: request.cancelReason })}
                role="alert"
              />
            )}
            {request.state !== 'waiting' && kept.status !== 'loading' && (
              <Loaded status={kept.status} onRetry={kept.reload}>
                {keptCount > 0 && (
                  <ProofList
                    api={page.api}
                    grid
                    photos={kept.data!.photos}
                    onRetry={() => void kept.check()}
                    cancelled={request.state === 'cancelled'}
                  />
                )}
              </Loaded>
            )}
            {/* The camera, opened by the bar's press; the picture it gives is chosen here. */}
            <input
              ref={camera}
              type="file"
              accept="image/*"
              capture="environment"
              aria-label={t(
                request.state === 'cancelled'
                  ? 'myDeliveries.photoFieldAny'
                  : 'myDeliveries.photoField',
              )}
              tabIndex={-1}
              className={classes.file}
              onChange={(event) => void choose(event.currentTarget.files?.[0])}
            />
            {problem === 'unusable' && (
              <FormMessage kind="error">{t('myDeliveries.unusable')}</FormMessage>
            )}
            {photo !== null && (
              <HeldPhotos
                photos={photos}
                shown={photo}
                onShow={setChosen}
                onRemove={(photoId) => {
                  remove(photoId);
                  // With the last photo gone there is nothing left to send again, but a closed day and the most
                  // reached are still true.
                  if (photos.length === 1 && detail !== DAY_CLOSED && detail !== PHOTOS_FULL)
                    forget();
                }}
                alt={t(
                  request.state === 'cancelled'
                    ? 'myDeliveries.photoAltAny'
                    : 'myDeliveries.photoAlt',
                )}
                thumb={(n) => t('myDeliveries.photoThumb', { n })}
                remove={t('myDeliveries.removePhoto')}
                caption={t('myDeliveries.photoCount', {
                  count: keptCount + photos.length,
                  max: PROOF_MAX,
                })}
              />
            )}
            {/* one more photo while the note waits: the foot holds the way back and the report */}
            {request.state === 'waiting' &&
              !reasonsOpen &&
              !untaken &&
              photos.length > 0 &&
              keptCount + photos.length < PROOF_MAX && (
                <Group>
                  <ActionButton
                    meaning="other"
                    icon={<IconCamera size={ICON_SIZES.button} />}
                    onClick={takePicture}
                  >
                    {t('myDeliveries.addPhoto')}
                  </ActionButton>
                </Group>
              )}
            {movedTo !== null && (
              <FormMessage kind="warning">
                {t('myDeliveries.dayMoved', { day: dayWords(movedTo) })}
                {/* the foot holds the report's press only over held photos */}
                {photos.length > 0 &&
                  !reasonsOpen &&
                  !untaken &&
                  ` ${t('myDeliveries.dayMovedPress', { button: reportAct })}`}
              </FormMessage>
            )}
            {/* with photos held, the foot says it */}
            {photos.length === 0 &&
              failedWhy !== undefined &&
              (detail === DAY_CLOSED || detail === PHOTOS_FULL ? (
                <FormMessage kind="error">{failedWhy}</FormMessage>
              ) : (
                <StatusBox
                  state="cancelled"
                  colour={undefined}
                  icon={undefined}
                  glyph={<IconAlertTriangle size={ICON_SIZES.button} aria-hidden />}
                  title={t('myDeliveries.unsent')}
                  line={failedWhy}
                  role="alert"
                />
              ))}
            <FilledCustomer page={page} customer={request.customer}>
              {(customer) => (
                <CustomerCard
                  page={page}
                  customer={customer}
                  acts={<CallAndMap customer={customer} onAdd={fix.act?.onClick} />}
                />
              )}
            </FilledCustomer>
            {request.driverNote !== undefined && (
              <Stack gap={2}>
                <Text {...TYPE.caption}>{t('orders.driverNote')}</Text>
                <Text>{request.driverNote}</Text>
              </Stack>
            )}
            <NoteOwn page={page} request={request} />
            {request.total !== undefined && request.state !== 'cancelled' && (
              <AmountBox
                label={t('myDeliveries.collectLabel')}
                amount={collectWords(toCollectOf(request))!}
              />
            )}
            {!reasonsOpen && (
              <>
                {changed?.goods ? (
                  <div className={classes.goodsHead}>
                    <h2 className={classes.goodsTitle}>{t('myDeliveries.goods')}</h2>
                    <NoteMark kind="changed" />
                  </div>
                ) : (
                  <h2 className={classes.goodsTitle}>{t('myDeliveries.goods')}</h2>
                )}
                <OrderMessage
                  count={request.lines.length}
                  message={request.message}
                  whole
                  photos={
                    <MessagePhotos
                      page={page}
                      of={{ note: request.id }}
                      ids={request.message?.photos}
                    />
                  }
                >
                  <LineRows
                    rows={request.lines.map((line) => ({
                      key: line.productId,
                      name: line.name,
                      line: codes('products', { id: line.productId, code: line.code }),
                      figure: `${numberOf(line.quantity, language)} ${line.unit}`,
                      picks: line.picks && (
                        <PicksTable table={picksTable(line.picks, language, productFields)} />
                      ),
                    }))}
                  />
                </OrderMessage>
                {startAtFoot ? (
                  <>
                    {!takes && (
                      <Group>
                        <ActionButton
                          meaning="other"
                          icon={<IconCamera size={ICON_SIZES.button} />}
                          onClick={takePicture}
                        >
                          {t('myDeliveries.deliver')}
                        </ActionButton>
                      </Group>
                    )}
                    {stepBack.says}
                  </>
                ) : (
                  <DeliveryMoves
                    key={`moves:${doc!.v}`}
                    page={acting}
                    doc={doc!}
                    busy={stepBack.busy || busy}
                    held={start.held}
                    below={stepBack.says}
                    onDone={moved}
                    onTheirs={theirs}
                  />
                )}
                {start.says}
              </>
            )}
            {request.state === 'waiting' && (
              <>
                {/* Where the goods are taken first the foot holds this press beside "delivered": here it is the
                    head of its reasons, and the way to it over held photos. */}
                {(!takes || reasonsOpen || (!untaken && photos.length > 0)) && (
                  <div ref={failHead} style={{ display: 'contents' }}>
                    <OpenPress
                      stepColour="danger"
                      icon={<IconCircleX size={ICON_SIZES.button} aria-hidden />}
                      open={reasonsOpen}
                      onToggle={() => setFailOpen(!failOpen)}
                    >
                      {t('myDeliveries.fail')}
                    </OpenPress>
                  </div>
                )}
                {reasonsOpen && why.form}
                <StepSays
                  save={failing}
                  failed={t('myDeliveries.failFailed')}
                  forbidden={t('myDeliveries.failForbidden')}
                  onTheirs={theirs}
                />
              </>
            )}
            {cameraOpen && (
              <CameraView
                camera={page.camera}
                cancelled={request.state === 'cancelled'}
                onShot={(frame) => void shoot(frame)}
                taken={taken}
                onClose={closeCamera}
                onFile={useFile}
              />
            )}
          </div>
          <BottomBar column={WIDTHS.table} note={unsent}>
            {held && !closed ? (
              <>
                {back}
                <BarPress
                  tone="main"
                  icon={<IconRefresh size={ICON_SIZES.bar} aria-hidden />}
                  disabled={busy}
                  onClick={() => void attach()}
                >
                  {t('myDeliveries.resend')}
                </BarPress>
              </>
            ) : request.state === 'cancelled' && keptCount < PROOF_MAX ? (
              <>
                {back}
                <BarPress
                  tone="main"
                  icon={<IconCamera size={ICON_SIZES.bar} aria-hidden />}
                  onClick={takePicture}
                >
                  {t(keptCount === 0 ? 'myDeliveries.takePhoto' : 'myDeliveries.addPhoto')}
                </BarPress>
              </>
            ) : more ? (
              // Nothing is left to do: a quiet press for what was forgotten.
              <>
                {back}
                <BarPress
                  tone="plain"
                  icon={<IconCamera size={ICON_SIZES.bar} aria-hidden />}
                  onClick={takePicture}
                  auto
                >
                  {t(keptCount === 0 ? 'myDeliveries.takePhoto' : 'myDeliveries.addPhoto')}
                </BarPress>
              </>
            ) : reasonsOpen ? (
              <>
                {back}
                <BarPress
                  tone="danger"
                  icon={<IconCircleX size={ICON_SIZES.bar} aria-hidden />}
                  disabled={!why.ready || failing.busy}
                  onClick={() => void fail(doc!.v, why.reason!)}
                >
                  {t('myDeliveries.failMain')}
                </BarPress>
              </>
            ) : startAtFoot ? (
              <>
                {back}
                <BarPress
                  tone={start.next!.colour === undefined ? 'main' : 'success'}
                  stepColour={start.next!.colour}
                  icon={start.next!.icon && flowIconNode(start.next!.icon, ICON_SIZES.bar)}
                  disabled={start.busy || stepBack.busy}
                  onClick={start.press}
                >
                  {start.next!.word}
                </BarPress>
              </>
            ) : request.state !== 'waiting' || untaken ? (
              // A finished note has one way back, the named one: no arrow beside it. So has one whose goods this reader
              // may not take.
              <BarPress tone="main" to={list} icon={<IconList size={ICON_SIZES.bar} aria-hidden />}>
                {t('myDeliveries.toList')}
              </BarPress>
            ) : photos.length === 0 && takes ? (
              <>
                {back}
                <BarPress
                  tone="outline"
                  auto
                  onClick={() => {
                    flushSync(() => setFailOpen(true));
                    failHead.current!.querySelector('button')!.focus();
                  }}
                >
                  {t('myDeliveries.fail')}
                </BarPress>
                <BarPress
                  tone="success"
                  stepColour={deliverColour}
                  icon={<IconCamera size={ICON_SIZES.bar} aria-hidden />}
                  onClick={takePicture}
                >
                  {deliverAct}
                </BarPress>
              </>
            ) : photos.length === 0 ? (
              <>
                {back}
                <BarPress
                  tone="main"
                  icon={<IconCamera size={ICON_SIZES.bar} aria-hidden />}
                  onClick={takePicture}
                >
                  {t('myDeliveries.deliver')}
                </BarPress>
              </>
            ) : (
              <>
                {back}
                <BarPress
                  tone="success"
                  stepColour={deliverColour}
                  icon={
                    resends ? (
                      <IconRefresh size={ICON_SIZES.bar} aria-hidden />
                    ) : (
                      <IconCheck size={ICON_SIZES.bar} aria-hidden />
                    )
                  }
                  // the start under way saves a version the report would be over: it waits for the answer
                  disabled={busy || start.busy}
                  onClick={() => void send(doc!.v)}
                >
                  {reportAct}
                </BarPress>
              </>
            )}
          </BottomBar>
        </PageShell>
      )}
    </Loaded>
  );
}
