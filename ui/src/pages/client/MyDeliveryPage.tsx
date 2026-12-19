import {
  DAY_CLOSED,
  dayCopy,
  type DeliveryDoc,
  filedKindOf,
  type Language,
  madeOn,
  photoAddressRequestOf,
  type PhotoSource,
} from '@credo/shared';
import { Image, Stack, Text, Title } from '@mantine/core';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { putDelivery, putDoc } from '../../copies';
import { usePressActs, usePressColours, usePressIcons, useStatusWords } from '../../flow';
import { DeliveryMoves } from '../../parts/StatusMoves';
import { DeliveryCorrected } from '../../parts/CorrectedNotice';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { ContactBlock } from '../../parts/CustomerContact';
import { NotThere } from '../../parts/NotThere';
import {
  CancelPanel,
  deliveryReasons,
  LinesTable,
  NoteLine,
  ProofPhoto,
} from '../../parts/OrderParts';
import { useMoney } from '../../number';
import type { PageProps } from '../../page';
import { seesPrices, useDelivery } from '../../sees';
import { useSave } from '../../useSave';
import { beganRead, placeBy } from '../../photo';
import type { Picture, PlaceReading } from '../../photoTypes';
import { CAMERA_QUERY, TYPE, WEIGHTS } from '../../design-system/tokens';
import { ActionButton } from '../../components/atoms/ActionButton';
import { CopyFailed } from '../../parts/CopyAge';
import { PageShell } from '../../parts/PageShell';
import { FormMessage } from '../../components/molecules/FormMessage';
import { CameraView } from '../../components/organisms/CameraView';
import { Panel } from '../../components/organisms/Panel';
import { SaveMessage } from '../../components/organisms/SaveMessage';
import { SectionCard } from '../../components/organisms/SectionCard';
import { useCodesNow } from '../../codeNow';
import { useMatches } from '../../useMatches';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import classes from './MyDeliveryPage.module.css';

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
  const prices = seesPrices(page.user);
  const client = useQueryClient();
  const copy = useDelivery(page, { id }, { own: true });
  const phone = usePhone();
  /** Whether the device is a phone (by touch and its shorter side), whichever way it is held: it takes the picture with the app's own camera. */
  const hasCamera = useMatches(null, CAMERA_QUERY);
  // A pull from the page's top reads the request again with what is drawn kept, while the page is read.
  const pulling = usePullMark(copy.check, phone, t('common.copyRefresh'));
  const language = i18n.language as Language;
  /** The photo as it will be sent: made small, kept until it is sent. */
  const [photo, setPhoto] = useState<string | null>(null);
  const [problem, setProblem] = useState<'unusable' | null>(null);
  /** The day the delivery was for when the page first showed it: a waiting delivery that is for another day now was
   * moved by the office, whether this phone met the move by its own minute's ask or a press was refused for it. */
  const [shownFor, setShownFor] = useState<string | null>(null);
  const { busy, detail, outcome, run } = useSave<never>(page);
  // "Không giao được": its own save, so the photo's message is not shared with it
  const failing = useSave<DeliveryDoc>(page);
  const camera = useRef<HTMLInputElement>(null);
  /** The clock of this phone when the picture reached the page: the time the photo is kept as taken at. */
  const takenAt = useRef(0);
  /** Whether the app's own camera is open. */
  const [cameraOpen, setCameraOpen] = useState(false);
  /** The read of the place begun as the camera opened. */
  const reading = useRef<Promise<PlaceReading> | null>(null);
  /** How the photo kept was made, and the place read for it where it was the camera's. */
  const made = useRef<{ source: PhotoSource; place: PlaceReading | null }>({
    source: 'file',
    place: null,
  });
  const presses = useRef<HTMLDivElement>(null);
  const { doc } = copy;
  const request = doc?.record;
  if (request !== undefined && shownFor === null) setShownFor(request.day);
  const movedTo = request?.state === 'waiting' && request.day !== shownFor ? request.day : null;
  const codes = useCodesNow(page, ['products']);
  const words = useStatusWords(page);
  // “Báo đã giao”: the act the company named for the delivered step, else credo's words
  const deliverAct = usePressActs(page)('request', 'deliver') ?? t('myDeliveries.send');
  const deliverColour = usePressColours(page)('request', 'deliver');
  const deliverIcon = usePressIcons(page)('request', 'deliver');

  /** A picture to keep, made small: a file chosen, or the camera's frame (its place read as the shutter is pressed). */
  async function choose(picture: Picture | undefined, source: PhotoSource = 'file') {
    if (!picture) return;
    setProblem(null);
    try {
      // The frame is drawn at once, before the place is waited for, so the camera may stop.
      const shrinking = page.shrink(picture);
      const at = Date.now();
      const place = source === 'camera' ? await placeBy(reading.current) : null;
      const shrunk = await shrinking;
      made.current = { source, place };
      takenAt.current = at;
      setPhoto(shrunk);
    } catch {
      setProblem('unusable');
    }
  }

  /** Delivered, or Take again: on a phone (by its device, held either way) the app's own camera opens and the place is asked for; else the file input. */
  function takePicture() {
    if (!hasCamera) {
      camera.current?.click();
      return;
    }
    reading.current = beganRead(page.place);
    setCameraOpen(true);
  }

  /** The phone's own camera app, by the file input, where the app's own camera is refused or missing. */
  function useFile() {
    setCameraOpen(false);
    camera.current?.click();
  }

  /** The picture is as tall as it is only once loaded: then Send and Take again are brought above the phone's foot. */
  function showPresses() {
    presses.current?.scrollIntoView?.({ block: 'end' });
  }

  async function send(version: string) {
    setProblem(null);
    // A newer record is not this save's conflict: the page shows it, whichever call met it. One no longer waiting
    // drops the photo; one that waits on another day (the office moved it) keeps it, to be sent again over that day,
    // the day said over the press (`movedTo`).
    const sent = await run(async () => {
      // The photo first: an address is asked for, the picture goes to it, then the request is marked
      // delivered. A stop between leaves the request waiting, and Send again asks afresh.
      const { source, place } = made.current;
      const asked = await api.askPhotoAddress(id, {
        ...photoAddressRequestOf(photo!),
        takenAt: takenAt.current,
        source,
        // a shot's place, or why it has none; a file's has neither
        ...(place === null
          ? {}
          : 'place' in place
            ? { place: place.place }
            : { placeMissing: place.missing }),
      });
      if (asked.kind === 'conflict') return { kind: 'moved' as const, current: asked.current };
      await api.putPhoto(asked.url, photo!);
      const result = await api.deliver(id, { version });
      return result.kind === 'done' ? result : { kind: 'moved' as const, current: result.current };
    });
    if (sent === null) return;
    if (sent.kind === 'done') putDelivery(client, sent.doc);
    else
      putDoc(client, dayCopy('deliveries', madeOn(sent.current.record.id) as string), sent.current);
    // Sent, or refused because the request is no longer waiting: the photo is not needed now.
    if (sent.kind === 'moved' && sent.current.record.state === 'waiting') return;
    setPhoto(null);
  }

  /** The delivery could not be made: cancelled with the reason, its order freed for the office to give again. */
  async function fail(version: string, reason?: string) {
    const result = await failing.run(() => api.failDelivery(id, { version, reason: reason! }));
    if (result) putDelivery(client, result.doc);
  }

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
            words: t('orders.forDay', { day: shownDay(request.day, language) }),
            parent: t('nav.myDeliveries'),
          }}
          recordStatus={request.state}
          recordWord={words.of('request', request)}
          recordColour={words.colourOf('request', request)}
          recordIcon={words.iconOf('request', request)}
          status="ready"
          onRetry={copy.reload}
        >
          {pulling}
          <CopyFailed failed={copy.checkFailed} />
          {request.state === 'cancelled' && (
            <FormMessage kind="error">
              {request.cancelReason === undefined
                ? t('myDeliveries.cancelled')
                : t('orders.failedWhy', { reason: request.cancelReason })}
            </FormMessage>
          )}
          {request.state === 'delivered' && (
            <FormMessage kind="success">{t('myDeliveries.done')}</FormMessage>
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
          <NoteLine note={request.note} />
          {phone ? (
            <>
              <SectionCard record title={t('orders.customer')}>
                <ContactBlock
                  page={page}
                  customer={request.customer}
                  fill={request.state === 'waiting'}
                  act={request.state === 'waiting'}
                />
              </SectionCard>
              <SectionCard record title={t('orders.lines')}>
                <LinesTable
                  lines={request.lines}
                  total={request.total}
                  codes={codes}
                  prices={prices}
                  totalShown
                />
              </SectionCard>
            </>
          ) : (
            <>
              <Panel>
                <Stack gap="sm">
                  <Text>{t('orders.forDay', { day: shownDay(request.day, language) })}</Text>
                  <ContactBlock
                    page={page}
                    customer={request.customer}
                    fill={request.state === 'waiting'}
                    act={request.state === 'waiting'}
                  />
                </Stack>
              </Panel>
              <LinesTable
                lines={request.lines}
                total={request.total}
                codes={codes}
                prices={prices}
                totalShown
              />
            </>
          )}
          <Text fw={WEIGHTS.title} size="lg">
            {t('orders.collect', { total: money(request.total) })}
          </Text>
          {request.state === 'delivered' && <ProofPhoto page={page} id={request.id} />}
          <DeliveryMoves
            key={`moves:${doc!.v}`}
            page={page}
            doc={doc!}
            onDone={(saved) => putDelivery(client, saved)}
            onTheirs={(current) =>
              putDoc(client, dayCopy('deliveries', madeOn(current.record.id) as string), current)
            }
          />
          {request.state === 'waiting' && (
            <Stack gap="sm" data-open-form={photo === null ? undefined : true}>
              {/* The camera, opened by the buttons below; the picture it gives is chosen here. */}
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
              {movedTo !== null && (
                <FormMessage kind="warning">
                  {t('myDeliveries.dayMoved', {
                    day: shownDay(movedTo, language),
                    button: deliverAct,
                  })}
                </FormMessage>
              )}
              {outcome !== null && (
                <FormMessage kind="error">
                  {detail === DAY_CLOSED
                    ? t('myDeliveries.dayClosed')
                    : t('myDeliveries.sendFailed', { button: deliverAct })}
                </FormMessage>
              )}
              {photo === null ? (
                <ActionButton meaning="main" wide={phone} onClick={takePicture}>
                  {t('myDeliveries.deliver')}
                </ActionButton>
              ) : (
                <>
                  <Title order={3} {...TYPE.rowTitle}>
                    {t('myDeliveries.photoTitle')}
                  </Title>
                  {/* Whole, never cropped, at most 280 px or half the screen's height (a short screen's), centred. */}
                  <Image
                    src={photo}
                    alt={t('myDeliveries.photoAlt')}
                    radius="md"
                    mah="min(280px, 50dvh)"
                    maw="100%"
                    w="auto"
                    fit="contain"
                    style={{ alignSelf: 'center' }}
                    onLoad={showPresses}
                  />
                  <Stack gap="sm" ref={presses} className={classes.presses}>
                    <ActionButton
                      meaning="main"
                      wide={phone}
                      actColour={deliverColour}
                      actIcon={deliverIcon}
                      busy={busy}
                      onClick={() => void send(doc!.v)}
                    >
                      {deliverAct}
                    </ActionButton>
                    <ActionButton meaning="other" wide={phone} onClick={takePicture}>
                      {t('myDeliveries.again')}
                    </ActionButton>
                  </Stack>
                </>
              )}
            </Stack>
          )}
          {request.state === 'waiting' && (
            <>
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
              <CancelPanel
                title={t('myDeliveries.fail')}
                text={t('myDeliveries.failText')}
                confirm={t('myDeliveries.failConfirm')}
                busy={failing.busy}
                reasons={deliveryReasons(t)}
                onCancel={(reason) => void fail(doc!.v, reason)}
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
        </PageShell>
      )}
    </Loaded>
  );
}
