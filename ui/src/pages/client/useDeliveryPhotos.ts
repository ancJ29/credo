import {
  type DeliveryDoc,
  type DeliveryRequest,
  type Language,
  photoAddressRequestOf,
  type PhotoSource,
  PROOF_MAX,
} from '@credo/shared';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api';
import { putDelivery, showDelivery } from '../../copies';
import type { Held } from '../../heldPhotos';
import type { PageProps } from '../../page';
import type { useSave } from '../../useSave';
import { beganLookup, beganRead, placeBy, wordsBy } from '../../photo';
import { stampLines } from '../../stamp';
import type { Picture, PlaceReading } from '../../photoTypes';
import { CAMERA_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { newId } from '../../ids';

/** The photos of one delivery as the driver takes them, the camera that takes them, and what sends them: Delivered, a report that it could not be made, or, once it no longer waits, each photo by itself as it is kept. Each is kept on the device until it is sent or removed. */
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
  /** Photos went to a delivery that no longer waits: what it holds is read again. */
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
  /** The same list for a call under way, which must not read the one of the draw it began in. */
  const now = useRef<Held[]>([]);
  const hold = (next: Held[]) => {
    now.current = next;
    setPhotos(next);
  };
  /** The device's own keep of them, as the page was first given it. */
  const device = useRef(page.held);
  // What the device still holds of this delivery comes back with the page: after Back, a reload, a closed tab.
  useEffect(() => {
    let gone = false;
    void device.current?.read(id).then((stored) => {
      if (gone || stored.length === 0) return;
      const added = now.current.filter((one) => !stored.some((old) => old.id === one.id));
      hold([...stored, ...added]);
    });
    return () => {
      gone = true;
    };
  }, [id]);
  /** Whether the last send got no answer at all: only then is the network said to check. */
  const [unanswered, setUnanswered] = useState(false);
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
    const held = now.current;
    if (held.length >= PROOF_MAX || held.some(({ id: one }) => one === added.id)) return;
    hold([...held, added]);
    void device.current?.add(id, added);
    setChosen(added.id);
    // nothing else is left to report on one that no longer waits: the photo goes at once
    if (request !== undefined && request.state !== 'waiting') void attach(now.current);
  }

  /** Photos let go, from the page and from the device. */
  function drop(ids: readonly string[]) {
    hold(now.current.filter((one) => !ids.includes(one.id)));
    void device.current?.remove(id, ids);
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
  function letGo() {
    round.current++;
    setShot(null);
  }

  function closeCamera() {
    letGo();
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
          // the press is busy until the picture is made
          onUse: () => {
            keep(shot.held!);
            closeCamera();
          },
          onRetake: () => {
            letGo();
            beginPlace();
          },
        };

  /** Each photo sent to an address asked for it, then said to have arrived (`arrived` is told each); the newer record where the delivery takes none any more. A stop between leaves
   * the delivery as it was, and the same send again overwrites each photo. */
  async function upload(held: readonly Held[], arrived?: (photo: string) => void) {
    setUnanswered(false);
    for (const one of held) {
      const { place, placeWords } = one;
      const asked = await api.askPhotoAddress(id, {
        ...photoAddressRequestOf(one.picture),
        confirm: true,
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
      await api.photoSent(id, { id: one.id });
      arrived?.(one.id);
    }
    return null;
  }

  /** A send as `run` takes it, keeping whether it got no answer. */
  const sending =
    <Result>(call: () => Promise<Result>) =>
    async () => {
      try {
        return await call();
      } catch (error) {
        setUnanswered(error instanceof ApiError && error.status === null);
        throw error;
      }
    };

  /** The newer record a call met, put on the page. */
  const showTheirs = (current: DeliveryDoc) => showDelivery(client, current);

  /** The photos sent to a delivery that no longer waits, each let go as it arrives; the rest of a send that failed stay held, to be sent again. */
  async function attach(held: readonly Held[] = now.current) {
    const sent = await run(
      sending(async () => ({
        kind: 'sent' as const,
        moved: await upload(held, (photo) => drop([photo])),
      })),
    );
    if (sent?.moved) showTheirs(sent.moved);
    // some may have arrived before a failure, and a refusal may say the day is closed now
    onAttached();
  }

  async function send(version: string) {
    setProblem(null);
    const list = now.current;
    const ids = list.map(({ id: one }) => one);
    // A newer record is not this save's conflict: the page shows it, whichever call met it. One no longer waiting
    // has the photos that reached it; one that waits on another day (the office moved it) keeps them, to be sent again
    // over that day, the day said over the press (`movedTo`).
    const sent = await run(
      sending(async () => {
        // The photo first: an address is asked for, the picture goes to it, then the request is marked
        // delivered. A stop between leaves the request waiting, and Send again asks afresh.
        const theirs = await upload(list);
        if (theirs) return { kind: 'moved' as const, current: theirs, arrived: false };
        const result = await api.deliver(id, { version, photos: ids });
        return result.kind === 'done'
          ? result
          : { kind: 'moved' as const, current: result.current, arrived: true };
      }),
    );
    if (sent === null) return;
    if (sent.kind === 'done') putDelivery(client, sent.doc);
    else showTheirs(sent.current);
    // Kept while it still waits, and where a photo never went.
    if (sent.kind === 'moved' && (!sent.arrived || sent.current.record.state === 'waiting')) return;
    drop(ids);
  }

  /** A photo let go by the driver: the one drawn whole falls back to the newest. */
  function remove(photoId: string) {
    drop([photoId]);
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
    upload: () => sending(() => upload(now.current))(),
    /** The ids of the photos held now, as a report names them. */
    heldIds: () => now.current.map(({ id: one }) => one),
    clear: () => drop(now.current.map(({ id: one }) => one)),
    attach: () => attach(),
    unanswered,
    remove,
  };
}
