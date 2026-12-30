import { asksByMessage, MESSAGE_PHOTOS_MAX, type OrderDoc } from '@credo/shared';
import { useEffect, useRef, useState } from 'react';
import { newId } from '../ids';
import { photoStoreOf, shrinkOf } from '../orderPhotos';
import type { PageProps } from '../page';
import { isMissing, type Square } from './PhotoSquares';
import { useMessagePhotos } from './useMessagePhotos';

/** The switch "no products" and what the customer sent, their words and their photos, as the order form holds them.
 * Offered where the company takes such orders, or the order already is one or holds a message: everyone else's form is
 * as it was. */
export function useOrderMessage(
  page: PageProps,
  doc: OrderDoc | null,
  start: { noLines: boolean; message: string; photos: readonly string[] },
) {
  /** A company that takes no orders by message reads what the order holds, so what was typed on the device while it
   * did is left. */
  const given = page.byMessage === true;
  const [noLines, setNoLines] = useState(start.noLines);
  const [message, setMessage] = useState(given ? start.message : (doc?.record.message?.text ?? ''));
  const [photos, setPhotos] = useState<readonly string[]>(
    given ? start.photos : (doc?.record.message?.photos ?? []),
  );
  /** How many photos the box holds or is making: what the next one is counted against. */
  const count = useRef(photos.length);
  const inMaking = useRef(0);
  /** Counts the edits left behind: a photo still being made for one of them goes nowhere. */
  const edit = useRef(0);
  // a form that is gone can take no photo, so none is kept for it
  useEffect(
    () => () => {
      edit.current += 1;
    },
    [],
  );
  /** The photos being made small. */
  const [making, setMaking] = useState(0);
  const [unusable, setUnusable] = useState(false);
  const saved = doc?.record.message?.photos ?? [];
  const sent = useMessagePhotos(
    page,
    doc && saved.length > 0 ? { order: doc.record.id } : null,
    photos,
  );
  /** The switch is offered where the company takes such orders, or the order already is one: anywhere else its save
   * would be refused. */
  const switches = given || !asksByMessage({ noLines: true }, doc?.record);

  /** Pictures taken, chosen, pasted or dropped: each made small and kept on the device, up to the limit. */
  const add = async (files: readonly File[]) => {
    const taken = files.slice(0, Math.max(0, MESSAGE_PHOTOS_MAX - count.current));
    if (taken.length === 0) return;
    setUnusable(false);
    count.current += taken.length;
    inMaking.current += taken.length;
    setMaking((n) => n + taken.length);
    const mine = edit.current;
    const left = () => edit.current !== mine;
    // one after another, so that they stay in the order they were chosen
    for (const file of taken) {
      try {
        const picture = await shrinkOf(page)(file);
        if (left()) return;
        const id = newId();
        await photoStoreOf(page).put(id, picture);
        if (left()) return void photoStoreOf(page).remove(id);
        // a colleague's photos may have filled the box meanwhile
        if (count.current - inMaking.current < MESSAGE_PHOTOS_MAX) {
          setPhotos((held) => [...held, id]);
        } else {
          count.current -= 1;
          void photoStoreOf(page).remove(id);
        }
      } catch {
        if (left()) return;
        count.current -= 1;
        setUnusable(true);
      }
      inMaking.current -= 1;
      setMaking((n) => n - 1);
    }
  };
  const remove = (id: string) => {
    count.current -= 1;
    setPhotos((held) => held.filter((one) => one !== id));
    // one the saved order names stays on the device: the edit may still be let go
    if (!saved.includes(id)) void photoStoreOf(page).remove(id);
  };
  /** The edit is let go while the form stays: what is still being made for it is dropped. */
  const abandon = () => {
    edit.current += 1;
    count.current -= inMaking.current;
    inMaking.current = 0;
    setMaking(0);
  };
  /** The photos of a newer version of the order, taken into the box. */
  const follow = (next: readonly string[]) => {
    count.current = next.length + inMaking.current;
    setUnusable(false);
    setPhotos(next);
  };

  const squares: Square[] = [
    ...photos.map((id) => sent.squareOf(id)),
    ...Array.from({ length: making }, (_, n) => ({
      id: `making-${n}`,
      state: 'making' as const,
    })),
  ];

  return {
    noLines: switches && noLines,
    setNoLines,
    message,
    setMessage,
    photos,
    follow,
    add,
    remove,
    abandon,
    making,
    unusable,
    squares,
    /** A photo of the box is nowhere: the server has none, nor has this device. */
    gone: squares.some(isMissing),
    /** The addresses of the order's photos were not read. */
    failed: sent.failed,
    /** A save has photos to send from this device. */
    sends: photos.some((id) => sent.local[id] && !sent.urls[id]),
    again: sent.again,
    page,
    /** The saved draft these are of, and how many of its photos did not go from this device: a confirmed order names
     * none that did not. */
    orderId: doc?.record.state === 'draft' ? doc.record.id : undefined,
    /** What the order itself holds. */
    held: doc?.record.message,
    id: doc?.record.id,
    saved,
    unsent:
      sent.reading || sent.failed
        ? 0
        : saved.filter((id) => photos.includes(id) && sent.local[id] && !sent.urls[id]).length,
    switches,
    /** The part is drawn: the switch, or what the order holds. */
    offered: switches || doc?.record.message !== undefined,
  };
}
export type MessageState = ReturnType<typeof useOrderMessage>;
