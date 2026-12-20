import {
  addDays,
  DAY_CLOSED,
  dayCopy,
  type DeliveryDoc,
  filedKindOf,
  type FlowColour,
  type Language,
  madeOn,
  normalisePhone,
  photoAddressRequestOf,
  type PhotoSource,
  PROOF_MAX,
} from '@credo/shared';
import { Button, Group, Radio, Stack, Text } from '@mantine/core';
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconCamera,
  IconCheck,
  IconChevronDown,
  IconChevronUp,
  IconCircleX,
  IconCopy,
  IconList,
  IconMapPin,
  IconPhone,
  IconRefresh,
  IconX,
} from '@tabler/icons-react';
import { type CSSProperties, type ReactNode, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { putDelivery, putDoc } from '../../copies';
import { usePressActs, usePressColours, useStatusWords } from '../../flow';
import { DeliveryMoves } from '../../parts/StatusMoves';
import { DeliveryCorrected } from '../../parts/CorrectedNotice';
import { minuteOf } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { ContactBlock, FilledCustomer } from '../../parts/CustomerContact';
import { NotThere } from '../../parts/NotThere';
import {
  addressOf,
  deliveryReasons,
  mapTarget,
  mapUrlOf,
  ProofPhotos,
} from '../../parts/OrderParts';
import { CustomerCard, NoteHead, StatusBox } from './DeliveryNote';
import { numberOf, useMoney } from '../../number';
import type { PageProps } from '../../page';
import { useDelivery } from '../../sees';
import { useSave } from '../../useSave';
import { beganLookup, beganRead, placeBy, wordsBy } from '../../photo';
import { stampLines } from '../../stamp';
import type { Picture, PlaceReading } from '../../photoTypes';
import { CAMERA_QUERY, flowTone, ICON_SIZES, STATUS_BUTTON } from '../../design-system/tokens';
import { StatusBadge } from '../../components/atoms/StatusBadge';
import { ActionButton } from '../../components/atoms/ActionButton';
import type { MenuAct } from '../../components/atoms/ActionMenu';
import { CopyFailed } from '../../parts/CopyAge';
import { PageShell } from '../../parts/PageShell';
import { FormMessage } from '../../components/molecules/FormMessage';
import { CameraView } from '../../components/organisms/CameraView';
import { BottomBar } from '../../components/organisms/BottomBar';
import { SaveMessage } from '../../components/organisms/SaveMessage';
import { useCodesNow } from '../../codeNow';
import { textIn } from '../../listSheet';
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
    <NotThere back={{ href: '/my-deliveries', children: t('myDeliveries.back') }}>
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
  const money = useMoney();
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
      const at = Date.now();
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
    const date = `${day.slice(8)}/${day.slice(5, 7)}`;
    return day === today
      ? t('myDeliveries.forToday', { date })
      : day === addDays(today, 1)
        ? t('myDeliveries.forTomorrow', { date })
        : day === addDays(today, -1)
          ? t('myDeliveries.forYesterday', { date })
          : t('myDeliveries.forOtherDay', { date });
  };
  const back = (
    <Link to="/my-deliveries" className={classes.back} aria-label={t('myDeliveries.back')}>
      <IconArrowLeft size={22} aria-hidden />
    </Link>
  );
  const menu: MenuAct[] = [
    {
      label: t('orders.menuCopy'),
      icon: <IconCopy size={ICON_SIZES.field} />,
      onClick: () => void navigator.clipboard?.writeText(request!.number),
    },
  ];

  return (
    <Loaded status={copy.status} onRetry={copy.reload}>
      {request === undefined ? (
        <NotThere back={{ href: '/my-deliveries', children: t('myDeliveries.back') }}>
          {t('orders.requestNotThere')}
        </NotThere>
      ) : (
        <PageShell
          title={t('orders.requestTitle', { number: request.number })}
          back={{ href: '/my-deliveries', children: t('myDeliveries.back') }}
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
              />
            </div>
          }
          status="ready"
          onRetry={copy.reload}
        >
          <div className={classes.page}>
            {pulling}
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
            {request.state === 'delivered' && <ProofPhotos page={page} id={request.id} bare />}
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
                  style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
                  onChange={(event) => void choose(event.currentTarget.files?.[0])}
                />
                {problem === 'unusable' && (
                  <FormMessage kind="error">{t('myDeliveries.unusable')}</FormMessage>
                )}
                {photo !== null && (
                  <>
                    <div className={classes.shown}>
                      <img
                        className={classes.photo}
                        src={photo.picture}
                        alt={t('myDeliveries.photoAlt')}
                      />
                      <button
                        type="button"
                        className={classes.remove}
                        aria-label={t('myDeliveries.removePhoto')}
                        onClick={() => remove(photo.id)}
                      >
                        <IconX size={20} aria-hidden />
                      </button>
                    </div>
                    {photos.length > 1 && (
                      <div className={classes.thumbs}>
                        {photos.map(
                          (one, at) =>
                            one.id !== photo.id && (
                              <div key={one.id} className={classes.thumb}>
                                <button
                                  type="button"
                                  className={classes.thumbShow}
                                  onClick={() => setChosen(one.id)}
                                >
                                  <img
                                    src={one.picture}
                                    alt={t('myDeliveries.photoThumb', { n: at + 1 })}
                                  />
                                </button>
                                <button
                                  type="button"
                                  className={classes.thumbRemove}
                                  aria-label={t('myDeliveries.removePhoto')}
                                  onClick={() => remove(one.id)}
                                >
                                  <IconX size={16} aria-hidden />
                                </button>
                              </div>
                            ),
                        )}
                      </div>
                    )}
                    <p className={classes.caption}>
                      {`${t('myDeliveries.photoCount', { count: photos.length, max: PROOF_MAX })} · ${t('myDeliveries.photoReview')}`}
                    </p>
                  </>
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
                      glyph={<IconAlertTriangle size={18} aria-hidden />}
                      title={t('myDeliveries.unsent')}
                      line={t('myDeliveries.unsentText')}
                      role="alert"
                    />
                  ))}
              </>
            )}
            <FilledCustomer page={page} customer={request.customer}>
              {(customer) => {
                const number = textIn(customer.extra['phone']);
                const address = addressOf({ customer } as typeof request);
                const target = mapTarget(mapUrlOf({ customer }), address);
                return (
                  <CustomerCard
                    page={page}
                    customer={customer}
                    acts={
                      <div className={classes.pair}>
                        <ActionButton
                          meaning="other"
                          wide
                          icon={<IconPhone size={ICON_SIZES.button} />}
                          disabled={number === ''}
                          {...(number === '' ? {} : { href: `tel:${normalisePhone(number)}` })}
                        >
                          {t('myDeliveries.call')}
                        </ActionButton>
                        <ActionButton
                          meaning="other"
                          wide
                          icon={<IconMapPin size={ICON_SIZES.button} />}
                          disabled={target === ''}
                          {...(target === '' ? {} : { href: target })}
                        >
                          {t('myDeliveries.mapButton')}
                        </ActionButton>
                      </div>
                    }
                  />
                );
              }}
            </FilledCustomer>
            {request.state === 'waiting' &&
              (textIn(request.customer.extra['phone']) === '' ||
                textIn(request.customer.extra['address']) === '') && (
                // A copy lacking its phone or address: the act to add them, under the customer's lines.
                <ContactBlock
                  page={page}
                  customer={request.customer}
                  act
                  aside={request.customer}
                />
              )}
            <div className={classes.collect}>
              <span className={classes.collectLabel}>{t('myDeliveries.collectLabel')}</span>
              <span className={classes.collectAmount}>
                {request.total > 0 ? money(request.total) : t('myDeliveries.noCollect')}
              </span>
            </div>
            {!failOpen && (
              <>
                <h2 className={classes.goodsTitle}>{t('myDeliveries.goods')}</h2>
                <div className={classes.goods}>
                  {request.lines.map((line) => (
                    <div key={line.productId} className={classes.line}>
                      <div>
                        <span className={classes.lineName}>{line.name}</span>
                        <span className={classes.lineCode}>
                          {codes('products', { id: line.productId, code: line.code })}
                        </span>
                      </div>
                      <span className={classes.lineQty}>
                        {`${numberOf(line.quantity, language)} ${line.unit}`}
                      </span>
                    </div>
                  ))}
                </div>
                {request.note !== undefined && (
                  <div className={classes.office}>
                    <p className={classes.officeTitle}>{t('myDeliveries.officeNote')}</p>
                    <p className={classes.officeText}>{request.note}</p>
                  </div>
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
                <button
                  type="button"
                  className={classes.failRow}
                  style={{ '--fail': flowTone('danger')?.solid } as CSSProperties}
                  aria-expanded={failOpen}
                  onClick={() => setFailOpen(!failOpen)}
                >
                  <IconCircleX size={18} aria-hidden />
                  <span>{t('myDeliveries.fail')}</span>
                  {failOpen ? (
                    <IconChevronUp size={18} aria-hidden />
                  ) : (
                    <IconChevronDown size={18} aria-hidden />
                  )}
                </button>
                {failOpen && (
                  <>
                    <Radio.Group
                      aria-label={t('orders.cancelWhy')}
                      value={reason}
                      onChange={setReason}
                    >
                      <Stack gap={6}>
                        {reasons.map((one) => (
                          <Radio.Card key={one} value={one} className={classes.reason}>
                            <Group wrap="nowrap" gap="sm" align="center">
                              <Radio.Indicator size={22} />
                              <Text>{one}</Text>
                            </Group>
                          </Radio.Card>
                        ))}
                      </Stack>
                    </Radio.Group>
                    <p className={classes.help}>{t('myDeliveries.failHelp')}</p>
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
          <BottomBar>
            {request.state !== 'waiting' ? (
              <>
                {back}
                <Press tone="main" to="/my-deliveries" icon={<IconList size={20} aria-hidden />}>
                  {t('myDeliveries.toList')}
                </Press>
              </>
            ) : failOpen ? (
              <>
                {back}
                <Press
                  tone="danger"
                  icon={<IconCircleX size={20} aria-hidden />}
                  disabled={reason === '' || failing.busy}
                  onClick={() => void fail(doc!.v, reason)}
                >
                  {t('myDeliveries.failMain')}
                </Press>
              </>
            ) : photos.length === 0 ? (
              <>
                {back}
                <Press
                  tone="main"
                  icon={<IconCamera size={20} aria-hidden />}
                  onClick={takePicture}
                >
                  {t('myDeliveries.deliver')}
                </Press>
              </>
            ) : (
              <>
                {photos.length < PROOF_MAX && (
                  <Press
                    tone="plain"
                    icon={<IconCamera size={20} aria-hidden />}
                    onClick={takePicture}
                    auto
                  >
                    {t('myDeliveries.addPhoto')}
                  </Press>
                )}
                <Press
                  tone="success"
                  colour={deliverColour}
                  icon={
                    outcome !== null && detail !== DAY_CLOSED ? (
                      <IconRefresh size={20} aria-hidden />
                    ) : (
                      <IconCheck size={20} aria-hidden />
                    )
                  }
                  disabled={busy}
                  onClick={() => void send(doc!.v)}
                >
                  {outcome !== null && detail !== DAY_CLOSED
                    ? t('myDeliveries.resend')
                    : deliverAct}
                </Press>
              </>
            )}
          </BottomBar>
        </PageShell>
      )}
    </Loaded>
  );
}

/** A press of the bottom bar: 52 high, corners 12, words 16 at weight 700, the icon before them. `main` is the company's colour, `plain` the office's grey, `success` and `danger` the status colours' solids (`success` in the company's colour for the act where it gave one); a link where it has `to`; `auto` is as wide as its words, not the rest of the bar. */
function Press({
  tone,
  colour,
  icon,
  children,
  to,
  onClick,
  disabled,
  auto,
}: {
  tone: 'main' | 'plain' | 'success' | 'danger';
  colour?: FlowColour | undefined;
  icon: ReactNode;
  children: string;
  to?: string;
  onClick?: () => void;
  disabled?: boolean | undefined;
  auto?: boolean;
}) {
  const { plain, white } = STATUS_BUTTON;
  const solid = tone === 'success' || tone === 'danger' ? flowTone(colour ?? tone) : undefined;
  const style = {
    ...(tone === 'plain'
      ? { '--button-bg': plain.bg, '--button-hover': plain.hover, '--button-color': plain.text }
      : solid === undefined
        ? {}
        : { '--button-bg': solid.solid, '--button-hover': solid.hover, '--button-color': white }),
    ...(auto ? { width: 'auto' } : {}),
  } as CSSProperties;
  const shared = {
    className: classes.press,
    style,
    leftSection: icon,
    'data-tone': tone,
    disabled,
  } as const;
  return to === undefined ? (
    <Button onClick={onClick} {...shared}>
      {children}
    </Button>
  ) : (
    <Button component={Link} to={to} {...shared}>
      {children}
    </Button>
  );
}
