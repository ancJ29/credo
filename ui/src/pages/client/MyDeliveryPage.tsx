import {
  addDays,
  DAY_CLOSED,
  dayCopy,
  type DeliveryDoc,
  filedKindOf,
  type Language,
  madeOn,
  photoAddressRequestOf,
  type PhotoSource,
  PROOF_MAX,
  toCollectOf,
} from '@credo/shared';
import { Radio, Stack } from '@mantine/core';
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
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { Text } from '@mantine/core';
import { putDelivery, putDoc } from '../../copies';
import { usePressActs, usePressColours, useStatusWords } from '../../flow';
import { DeliveryMoves } from '../../parts/StatusMoves';
import { DeliveryCorrected } from '../../parts/CorrectedNotice';
import { dayOf, minuteOf, shortDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { CallAndMap } from '../../parts/CallAndMap';
import { FilledCustomer, useContactFix } from '../../parts/CustomerContact';
import { NotThere } from '../../parts/NotThere';
import { deliveryReasons } from '../../parts/OrderParts';
import { ProofPhotos } from '../../parts/ProofPhotos';
import { CustomerCard, NoteHead, StatusBox } from '../../parts/DeliveryNote';
import { myDeliveriesBack } from './MyDeliveriesPage';
import { numberOf, useCollectWords } from '../../number';
import type { PageProps } from '../../page';
import { useDelivery } from '../../sees';
import { useSave } from '../../useSave';
import { beganLookup, beganRead, placeBy, wordsBy } from '../../photo';
import { stampLines } from '../../stamp';
import type { Picture, PlaceReading } from '../../photoTypes';
import { CAMERA_QUERY, ICON_SIZES, TYPE, WIDTHS } from '../../design-system/tokens';
import { BarPress } from '../../components/atoms/BarPress';
import { OpenPress } from '../../components/atoms/OpenPress';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import type { MenuAct } from '../../components/atoms/ActionMenu';
import { CopyFailed } from '../../parts/CopyAge';
import { PageShell } from '../../parts/PageShell';
import { AmountBox } from '../../components/atoms/AmountBox';
import { ChoiceCard } from '../../components/molecules/ChoiceCard';
import { FormMessage } from '../../components/molecules/FormMessage';
import { HeldPhotos } from '../../components/atoms/HeldPhotos';
import { LineRows } from '../../components/atoms/LineRows';
import { CameraView } from '../../components/organisms/CameraView';
import { BottomBar } from '../../components/organisms/BottomBar';
import { SaveMessage } from '../../components/organisms/SaveMessage';
import { useCodesNow } from '../../codeNow';
import { useMatches } from '../../useMatches';
import { newId } from '../../ids';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import classes from './MyDeliveryPage.module.css';

/** A photo the driver holds before reporting the delivery: made small, with the phone's clock when it reached the page, how it was made and the place read for it where it was the camera's. */
type Held = {
  id: string;
  picture: string;
  takenAt: number;
  source: PhotoSource;
  place: PlaceReading | null;
  /** The place in words, where a lookup of the fix gave them in time. */
  placeWords: string | null;
};

/**
 * One of the driver's requests opened on the phone: the customer, the goods and the money to
 * collect, and for a waiting one a single button, Delivered, which on a phone opens the app's own camera (no way to an
 * old picture; where it is refused or missing, the phone's own camera app by the file input, marked a file's) and from
 * 768 the file input. The photo is made small and shown before it is sent, to send or to take again; a send that
 * fails keeps it. The place is read once while the camera is open and goes with a shot of it, never with a file's.
 * The office having cancelled the request first, the driver reads so and nothing is delivered.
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
  ) : (
    <MyDeliveryOf page={page} id={id} />
  );
}

/** The page of a delivery whose id is one, the day it was made read from it. */
function MyDeliveryOf({ page, id }: { page: PageProps; id: string }) {
  const { api } = page;
  const { t, i18n } = useTranslation();
  const collectWords = useCollectWords();
  const client = useQueryClient();
  const copy = useDelivery(page, { id }, { own: true });
  const phone = usePhone();
  /** Whether the device is a phone (by touch and its shorter side), whichever way it is held: it takes the picture with the app's own camera. */
  const hasCamera = useMatches(null, CAMERA_QUERY);
  // A pull from the page's top reads the request again with what is drawn kept, while the page is read.
  const pulling = usePullMark(copy.check, phone, t('common.copyRefresh'));
  const language = i18n.language as Language;
  /** The photos as they will be sent, in the order taken: each made small and kept until they are sent. Each
   * has its own id, so a send cut half way and pressed again overwrites each photo, never a second copy. */
  const [photos, setPhotos] = useState<Held[]>([]);
  /** The photo drawn whole, by its id; none named, the newest. */
  const [chosen, setChosen] = useState<string | null>(null);
  const photo = photos.find(({ id: one }) => one === chosen) ?? photos.at(-1) ?? null;
  const [problem, setProblem] = useState<'unusable' | null>(null);
  /** The day the delivery was for when the page first showed it: a waiting delivery that is for another day now was
   * moved by the office, whether this phone met the move by its own minute's ask or a press was refused for it. */
  const [shownFor, setShownFor] = useState<string | null>(null);
  const { busy, detail, outcome, run } = useSave<never>(page);
  // "Không giao được": its own save, so the photo's message is not shared with it
  const failing = useSave<DeliveryDoc>(page);
  const camera = useRef<HTMLInputElement>(null);
  /** Whether the app's own camera is open. */
  const [cameraOpen, setCameraOpen] = useState(false);
  /** The read of the place begun as the camera opened. */
  const reading = useRef<Promise<PlaceReading> | null>(null);
  /** The lookup of the place's words, begun the moment its fix came. */
  const looking = useRef<Promise<string | null> | null>(null);
  /** Whether "Không giao được" is open with its reasons, and the one chosen. */
  const [failOpen, setFailOpen] = useState(false);
  const [reason, setReason] = useState('');
  const { doc } = copy;
  const request = doc?.record;
  // The reasons are open only while the delivery still waits: sent, or cancelled by the office meanwhile, the goods show again.
  const reasonsOpen = failOpen && request?.state === 'waiting';
  if (request !== undefined && shownFor === null) setShownFor(request.day);
  const movedTo = request?.state === 'waiting' && request.day !== shownFor ? request.day : null;
  const codes = useCodesNow(page, ['products']);
  const words = useStatusWords(page);
  // “Báo đã giao”: the act the company named for the delivered step, else credo's words
  const deliverAct = usePressActs(page)('request', 'deliver') ?? t('myDeliveries.send');
  const deliverColour = usePressColours(page)('request', 'deliver');

  /** A picture to keep, made small: a file chosen, or the camera's frame (its place read as the shutter is pressed). */
  async function choose(picture: Picture | undefined, source: PhotoSource = 'file') {
    if (!picture) return;
    setProblem(null);
    try {
      // The frame is drawn at once, before the place is waited for, so the camera may stop.
      const at = page.now?.() ?? Date.now();
      // The place at the shutter, then its words a little longer; the stamp on the picture is written from both.
      const found = (async () => {
        const place = source === 'camera' ? await placeBy(reading.current) : null;
        const words = place !== null && 'place' in place ? await wordsBy(looking.current) : null;
        return { place, words };
      })();
      const stamp = found.then(({ place, words }) =>
        stampLines({
          say: (key, values) => t(key, values),
          number: request!.number,
          driver: request!.driver,
          at,
          source,
          place,
          words,
        }),
      );
      const shrinking = page.shrink(picture, stamp);
      const { place, words } = await found;
      const small = await shrinking;
      const added = { id: newId(), picture: small, takenAt: at, source, place, placeWords: words };
      setPhotos((were) => (were.length >= PROOF_MAX ? were : [...were, added]));
      setChosen(added.id);
    } catch {
      setProblem('unusable');
    }
  }

  /** Delivered, or Take another: on a phone (by its device, held either way) the app's own camera opens and the place is asked for; else the file input. */
  function takePicture() {
    if (!hasCamera) {
      camera.current?.click();
      return;
    }
    reading.current = beganRead(page.place);
    // the lookup of the place's words begins the moment the fix comes, so the words are usually there at the shutter
    looking.current = beganLookup(reading.current, page.placeWords, language);
    setCameraOpen(true);
  }

  /** The phone's own camera app, by the file input, where the app's own camera is refused or missing. */
  function useFile() {
    setCameraOpen(false);
    camera.current?.click();
  }

  async function send(version: string) {
    setProblem(null);
    // A newer record is not this save's conflict: the page shows it, whichever call met it. One no longer waiting
    // drops the photo; one that waits on another day (the office moved it) keeps it, to be sent again over that day,
    // the day said over the press (`movedTo`).
    const sent = await run(async () => {
      // The photo first: an address is asked for, the picture goes to it, then the request is marked
      // delivered. A stop between leaves the request waiting, and Send again asks afresh.
      for (const one of photos) {
        const { place, placeWords } = one;
        const asked = await api.askPhotoAddress(id, {
          ...photoAddressRequestOf(one.picture),
          id: one.id,
          takenAt: one.takenAt,
          source: one.source,
          // a shot's place, or why it has none; a file's has neither
          ...(place === null
            ? {}
            : 'place' in place
              ? { place: place.place, ...(placeWords === null ? {} : { placeWords }) }
              : { placeMissing: place.missing }),
        });
        if (asked.kind === 'conflict') return { kind: 'moved' as const, current: asked.current };
        await api.putPhoto(asked.url, one.picture);
      }
      const result = await api.deliver(id, { version, photos: photos.map(({ id: one }) => one) });
      return result.kind === 'done' ? result : { kind: 'moved' as const, current: result.current };
    });
    if (sent === null) return;
    if (sent.kind === 'done') putDelivery(client, sent.doc);
    else
      putDoc(client, dayCopy('deliveries', madeOn(sent.current.record.id) as string), sent.current);
    // Sent, or refused because the request is no longer waiting: the photos are not needed now.
    if (sent.kind === 'moved' && sent.current.record.state === 'waiting') return;
    setPhotos([]);
  }

  /** A photo let go before the delivery is reported: the one drawn whole falls back to the newest. */
  function remove(photoId: string) {
    setPhotos((were) => were.filter(({ id: one }) => one !== photoId));
    setChosen(null);
  }

  /** The delivery could not be made: cancelled with the reason, its order freed for the office to give again. */
  async function fail(version: string, reason?: string) {
    const result = await failing.run(() => api.failDelivery(id, { version, reason: reason! }));
    if (result) putDelivery(client, result.doc);
  }

  const today = page.today();
  const reasons = deliveryReasons(t);
  const dayWords = (day: string) => {
    const date = shortDay(day);
    return day === today
      ? t('myDeliveries.forToday', { date })
      : day === addDays(today, 1)
        ? t('myDeliveries.forTomorrow', { date })
        : day === addDays(today, -1)
          ? t('myDeliveries.forYesterday', { date })
          : t('myDeliveries.forOtherDay', { date });
  };
  // The list as the driver left it, every way back to it.
  const list = myDeliveriesBack(page.lists);
  const back = (
    <Link to={list} className={classes.back} aria-label={t('myDeliveries.back')}>
      <IconArrowLeft size={ICON_SIZES.bar} aria-hidden />
    </Link>
  );
  const fix = useContactFix(page, request?.customer, request?.state === 'waiting');
  const menu: MenuAct[] = [
    {
      label: t('orders.menuCopy'),
      icon: <IconCopy size={ICON_SIZES.field} />,
      onClick: () => void navigator.clipboard?.writeText(request!.number),
    },
    ...(fix.act === null ? [] : [fix.act]),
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
            words: t('orders.forDay', { day: dayWords(request.day) }),
            parent: t('nav.myDeliveries'),
          }}
          head={
            <div className={classes.head}>
              <NoteHead
                request={request}
                today={today}
                dayWords={dayWords(request.day)}
                badge={
                  <StatusBadge
                    status={request.state}
                    word={words.of('request', request)}
                    stepColour={words.colourOf('request', request)}
                    stepIcon={words.iconOf('request', request)}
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
            {request.state === 'cancelled' && (
              <StatusBox
                state="cancelled"
                colour={words.colourOf('request', request)}
                icon={words.iconOf('request', request)}
                title={t('myDeliveries.cancelledTitle')}
                line={
                  request.cancelReason === undefined
                    ? ''
                    : t('orders.cancelledWhy', { reason: request.cancelReason })
                }
                role="alert"
              />
            )}
            {request.state === 'delivered' && (
              <StatusBox
                state="delivered"
                colour={words.colourOf('request', request)}
                icon={words.iconOf('request', request)}
                title={
                  request.deliveredAt === undefined
                    ? t('orders.state.delivered')
                    : request.markedBy
                      ? t('orders.markedDelivered', {
                          name: request.markedBy.name,
                          time: minuteOf(request.deliveredAt, language),
                          day: dayOf(request.deliveredAt, language),
                        })
                      : t('myDeliveries.doneAt', { time: minuteOf(request.deliveredAt, language) })
                }
                line={t('myDeliveries.done')}
              />
            )}
            <DeliveryCorrected
              key={`corrected:${doc!.v}`}
              page={page}
              doc={doc!}
              onDone={(saved) => putDelivery(client, saved)}
              onTheirs={(current) =>
                putDoc(client, dayCopy('deliveries', madeOn(current.record.id) as string), current)
              }
            />
            {request.state === 'delivered' && request.markedBy === undefined && (
              <ProofPhotos page={page} id={request.id} />
            )}
            {request.state === 'waiting' && (
              <>
                {/* The camera, opened by the bar's press; the picture it gives is chosen here. */}
                <input
                  ref={camera}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  aria-label={t('myDeliveries.photoField')}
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
                    onRemove={remove}
                    alt={t('myDeliveries.photoAlt')}
                    thumb={(n) => t('myDeliveries.photoThumb', { n })}
                    remove={t('myDeliveries.removePhoto')}
                    caption={t('myDeliveries.photoCount', { count: photos.length, max: PROOF_MAX })}
                  />
                )}
                {movedTo !== null && (
                  <FormMessage kind="warning">
                    {t('myDeliveries.dayMoved', {
                      day: dayWords(movedTo),
                      button: deliverAct,
                    })}
                  </FormMessage>
                )}
                {outcome !== null &&
                  (detail === DAY_CLOSED ? (
                    <FormMessage kind="error">{t('myDeliveries.dayClosed')}</FormMessage>
                  ) : (
                    <StatusBox
                      state="cancelled"
                      colour={undefined}
                      icon={undefined}
                      glyph={<IconAlertTriangle size={ICON_SIZES.button} aria-hidden />}
                      title={t('myDeliveries.unsent')}
                      line={t('myDeliveries.unsentText')}
                      role="alert"
                    />
                  ))}
              </>
            )}
            <FilledCustomer page={page} customer={request.customer}>
              {(customer) => (
                <CustomerCard
                  page={page}
                  customer={customer}
                  acts={<CallAndMap customer={customer} onAdd={fix.act?.onClick} />}
                />
              )}
            </FilledCustomer>
            {request.total !== undefined && (
              <AmountBox
                label={t('myDeliveries.collectLabel')}
                amount={collectWords(toCollectOf(request))!}
              />
            )}
            {!reasonsOpen && (
              <>
                <h2 className={classes.goodsTitle}>{t('myDeliveries.goods')}</h2>
                <LineRows
                  rows={request.lines.map((line) => ({
                    key: line.productId,
                    name: line.name,
                    line: codes('products', { id: line.productId, code: line.code }),
                    figure: `${numberOf(line.quantity, language)} ${line.unit}`,
                  }))}
                />
                {request.note !== undefined && (
                  <Stack gap={2}>
                    <Text {...TYPE.caption}>{t('myDeliveries.officeNote')}</Text>
                    <Text>{request.note}</Text>
                  </Stack>
                )}
                <DeliveryMoves
                  key={`moves:${doc!.v}`}
                  page={page}
                  doc={doc!}
                  onDone={(saved) => putDelivery(client, saved)}
                  onTheirs={(current) =>
                    putDoc(
                      client,
                      dayCopy('deliveries', madeOn(current.record.id) as string),
                      current,
                    )
                  }
                />
              </>
            )}
            {request.state === 'waiting' && (
              <>
                <OpenPress
                  stepColour="danger"
                  icon={<IconCircleX size={ICON_SIZES.button} aria-hidden />}
                  open={reasonsOpen}
                  onToggle={() => setFailOpen(!failOpen)}
                >
                  {t('myDeliveries.fail')}
                </OpenPress>
                {reasonsOpen && (
                  <>
                    <Radio.Group
                      aria-label={t('orders.cancelWhy')}
                      value={reason}
                      onChange={setReason}
                    >
                      <Stack gap="xs">
                        {reasons.map((one) => (
                          <ChoiceCard key={one} value={one} on={one === reason}>
                            {one}
                          </ChoiceCard>
                        ))}
                      </Stack>
                    </Radio.Group>
                    <Text {...TYPE.caption}>{t('myDeliveries.failHelp')}</Text>
                  </>
                )}
                <SaveMessage
                  outcome={failing.outcome?.kind ?? null}
                  words={{
                    failed: t('myDeliveries.failFailed'),
                    forbidden: t('myDeliveries.failForbidden'),
                    conflict: t('orders.conflict'),
                    reload: t('orders.showTheirs'),
                  }}
                  onReload={() =>
                    failing.outcome?.kind === 'conflict' &&
                    failing.outcome.current &&
                    putDoc(
                      client,
                      dayCopy('deliveries', madeOn(failing.outcome.current.record.id) as string),
                      failing.outcome.current,
                    )
                  }
                />
              </>
            )}
            {cameraOpen && (
              <CameraView
                camera={page.camera}
                onShot={(frame) => {
                  setCameraOpen(false);
                  void choose(frame, 'camera');
                }}
                onClose={() => setCameraOpen(false)}
                onFile={useFile}
              />
            )}
          </div>
          <BottomBar column={WIDTHS.table}>
            {request.state !== 'waiting' ? (
              <>
                {back}
                <BarPress
                  tone="main"
                  to={list}
                  icon={<IconList size={ICON_SIZES.bar} aria-hidden />}
                >
                  {t('myDeliveries.toList')}
                </BarPress>
              </>
            ) : reasonsOpen ? (
              <>
                {back}
                <BarPress
                  tone="danger"
                  icon={<IconCircleX size={ICON_SIZES.bar} aria-hidden />}
                  disabled={reason === '' || failing.busy}
                  onClick={() => void fail(doc!.v, reason)}
                >
                  {t('myDeliveries.failMain')}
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
                {photos.length < PROOF_MAX && (
                  <BarPress
                    tone="plain"
                    icon={<IconCamera size={ICON_SIZES.bar} aria-hidden />}
                    onClick={takePicture}
                    auto
                  >
                    {t('myDeliveries.addPhoto')}
                  </BarPress>
                )}
                <BarPress
                  tone="success"
                  stepColour={deliverColour}
                  icon={
                    outcome !== null && detail !== DAY_CLOSED ? (
                      <IconRefresh size={ICON_SIZES.bar} aria-hidden />
                    ) : (
                      <IconCheck size={ICON_SIZES.bar} aria-hidden />
                    )
                  }
                  disabled={busy}
                  onClick={() => void send(doc!.v)}
                >
                  {outcome !== null && detail !== DAY_CLOSED
                    ? t('myDeliveries.resend')
                    : deliverAct}
                </BarPress>
              </>
            )}
          </BottomBar>
        </PageShell>
      )}
    </Loaded>
  );
}
