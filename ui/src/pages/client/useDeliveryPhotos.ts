import {
  dayCopy,
  type DeliveryDoc,
  type DeliveryRequest,
  type Language,
  madeOn,
  photoAddressRequestOf,
  type PhotoSource,
  PROOF_MAX,
} from '@credo/shared';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { putDelivery, putDoc } from '../../copies';
import type { PageProps } from '../../page';
import type { useSave } from '../../useSave';
import { beganLookup, beganRead, placeBy, wordsBy } from '../../photo';
import { stampLines } from '../../stamp';
import type { Picture, PlaceReading } from '../../photoTypes';
import { CAMERA_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { newId } from '../../ids';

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

/** The photos of one delivery as the driver takes them, the camera that takes them, and what sends them: Delivered, a report that it could not be made, or, once it is cancelled, each photo by itself as it is kept. */
export function useDeliveryPhotos({
  page,
  id,
  request,
  run,
  onAttached,
}: {
  page: PageProps;
  id: string;
  request: DeliveryRequest | undefined;
  run: ReturnType<typeof useSave<never>>['run'];
  /** A cancelled delivery's photos went: what it holds is read again. */
  onAttached: () => void;
}) {
  const { api } = page;
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  /** Whether the device is a phone (by touch and its shorter side), whichever way it is held: it takes the picture with the app's own camera. */
  const hasCamera = useMatches(null, CAMERA_QUERY);
  const language = i18n.language as Language;
  /** The photos as they will be sent, in the order taken: each made small and kept until they are sent. Each
   * has its own id, so a send cut half way and pressed again overwrites each photo, never a second copy. */
  const [photos, setPhotos] = useState<Held[]>([]);
  /** The photo drawn whole, by its id; none named, the newest. */
  const [chosen, setChosen] = useState<string | null>(null);
  const photo = photos.find(({ id: one }) => one === chosen) ?? photos.at(-1) ?? null;
  const [problem, setProblem] = useState<'unusable' | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  /** Whether the app's own camera is open. */
  const [cameraOpen, setCameraOpen] = useState(false);
  /** The camera's picture held up before it is kept: null within while it is being made. */
  const [shot, setShot] = useState<{ held: Held | null } | null>(null);
  /** Moved on by each shutter, retake and close: a picture made for an earlier one is dropped. */
  const round = useRef(0);
  /** The read of the place begun as the camera opened. */
  const reading = useRef<Promise<PlaceReading> | null>(null);
  /** The lookup of the place's words, begun the moment its fix came. */
  const looking = useRef<Promise<string | null> | null>(null);
  /** A picture made small with its stamp: a file chosen, or the camera's frame (its place read as the shutter is pressed). */
  async function make(picture: Picture, source: PhotoSource): Promise<Held> {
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
    return { id: newId(), picture: small, takenAt: at, source, place, placeWords: words };
  }

  /** A picture among those to send, once, up to the limit. */
  function keep(added: Held) {
    setPhotos((were) =>
      were.length >= PROOF_MAX || were.some(({ id: one }) => one === added.id)
        ? were
        : [...were, added],
    );
    setChosen(added.id);
    // nothing else is left to report on a cancelled one: the photo goes at once
    if (request?.state === 'cancelled') void attach([...photos, added]);
  }

  /** A file chosen, kept at once: the phone's camera app has asked already. */
  async function choose(picture: Picture | undefined) {
    if (!picture) return;
    setProblem(null);
    try {
      keep(await make(picture, 'file'));
    } catch {
      setProblem('unusable');
    }
  }

  /** The shutter: the frame is made into a picture and held up, kept only at `use`. */
  async function shoot(frame: Picture) {
    const mine = ++round.current;
    setProblem(null);
    setShot({ held: null });
    try {
      const held = await make(frame, 'camera');
      if (round.current === mine) setShot({ held });
    } catch {
      if (round.current !== mine) return;
      closeCamera();
      setProblem('unusable');
    }
  }

  /** The picture held up is let go, with any still being made. */
  function drop() {
    round.current++;
    setShot(null);
  }

  function closeCamera() {
    drop();
    setCameraOpen(false);
  }

  /** The place asked for as a camera opens. */
  function beginPlace() {
    reading.current = beganRead(page.place);
    // the lookup of the place's words begins the moment the fix comes, so the words are usually there at the shutter
    looking.current = beganLookup(reading.current, page.placeWords, language);
  }

  /** Delivered, or Take another: on a phone (by its device, held either way) the app's own camera opens and the place is asked for; else the file input. */
  function takePicture() {
    if (!hasCamera) {
      camera.current?.click();
      return;
    }
    beginPlace();
    setCameraOpen(true);
  }

  /** The phone's own camera app, by the file input, where the app's own camera is refused or missing. */
  function useFile() {
    closeCamera();
    camera.current?.click();
  }

  /** What the camera view shows after the shutter. */
  const taken =
    shot === null
      ? undefined
      : {
          picture: shot.held?.picture ?? null,
          onUse: () => {
            if (shot.held === null) return;
            keep(shot.held);
            closeCamera();
          },
          onRetake: () => {
            drop();
            beginPlace();
          },
        };

  /** Each photo sent to an address asked for it; the newer record where the delivery takes none any more. A stop between leaves
   * the delivery as it was, and the same send again overwrites each photo. */
  async function upload(held: readonly Held[]) {
    for (const one of held) {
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
      if (asked.kind === 'conflict') return asked.current;
      await api.putPhoto(asked.url, one.picture);
    }
    return null;
  }

  /** The newer record a call met, put on the page. */
  const showTheirs = (current: DeliveryDoc) =>
    putDoc(client, dayCopy('deliveries', madeOn(current.record.id) as string), current);

  /** The photos sent to a delivery already cancelled; those of a send that failed stay held, to be sent again. */
  async function attach(held: readonly Held[] = photos) {
    const sent = await run(async () => ({ kind: 'sent' as const, moved: await upload(held) }));
    if (sent === null) return;
    if (sent.moved) showTheirs(sent.moved);
    setPhotos((were) => were.filter(({ id: one }) => !held.some((gone) => gone.id === one)));
    onAttached();
  }

  async function send(version: string) {
    setProblem(null);
    // A newer record is not this save's conflict: the page shows it, whichever call met it. One no longer waiting
    // drops the photo; one that waits on another day (the office moved it) keeps it, to be sent again over that day,
    // the day said over the press (`movedTo`).
    const sent = await run(async () => {
      // The photo first: an address is asked for, the picture goes to it, then the request is marked
      // delivered. A stop between leaves the request waiting, and Send again asks afresh.
      const theirs = await upload(photos);
      if (theirs) return { kind: 'moved' as const, current: theirs };
      const result = await api.deliver(id, { version, photos: photos.map(({ id: one }) => one) });
      return result.kind === 'done' ? result : { kind: 'moved' as const, current: result.current };
    });
    if (sent === null) return;
    if (sent.kind === 'done') putDelivery(client, sent.doc);
    else showTheirs(sent.current);
    // Sent, or refused because the request is no longer waiting: the photos are not needed now.
    if (sent.kind === 'moved' && sent.current.record.state === 'waiting') return;
    setPhotos([]);
  }

  /** A photo let go before the delivery is reported: the one drawn whole falls back to the newest. */
  function remove(photoId: string) {
    setPhotos((were) => were.filter(({ id: one }) => one !== photoId));
    setChosen(null);
  }

  return {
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
    upload: () => upload(photos),
    clear: () => setPhotos([]),
    attach: () => attach(),
    remove,
  };
}
