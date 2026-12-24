import {
  dayCopy,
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

/** The photos of one waiting delivery as the driver takes them, the camera that takes them, and the send that delivers with them. */
export function useDeliveryPhotos({
  page,
  id,
  request,
  run,
}: {
  page: PageProps;
  id: string;
  request: DeliveryRequest | undefined;
  run: ReturnType<typeof useSave<never>>['run'];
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
  /** The read of the place begun as the camera opened. */
  const reading = useRef<Promise<PlaceReading> | null>(null);
  /** The lookup of the place's words, begun the moment its fix came. */
  const looking = useRef<Promise<string | null> | null>(null);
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

  return {
    photos,
    photo,
    setChosen,
    problem,
    camera,
    cameraOpen,
    setCameraOpen,
    choose,
    takePicture,
    useFile,
    send,
    remove,
  };
}
