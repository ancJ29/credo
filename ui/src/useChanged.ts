import { changedSince, type DeliveryRequest } from '@credo/shared';
import { useEffect, useRef, useState } from 'react';
import type { PageProps } from './page';

/** What of each of a driver's notes changed since they last opened it on this device, for a list of them: none before
 * the device has answered, and none where the company marks none (`page.seen`). Read as the list opens, and again as
 * `open` changes: a quick view over the list, shut. */
export function useChangedNotes(page: PageProps, open = false) {
  const store = useRef(page.seen);
  const [seen, setSeen] = useState<Record<string, number>>();
  useEffect(() => {
    void store.current?.read().then(setSeen);
  }, [open]);
  return (request: DeliveryRequest) => seen && changedSince(request, seen[request.id] ?? 0);
}

/** Whether a note is one its driver is told of: cancelled, and not ended by them, by their report or their day's close. */
const toldOf = (request: DeliveryRequest) =>
  request.state === 'cancelled' && !request.failed && !request.byClose;

/** Which cancelled notes a driver has still to be told of: none before the device has answered, or where the page is
 * shown without one. Read as the list opens, and again as `open` changes. */
export function useToldNotes(page: PageProps, open = false) {
  const store = useRef(page.told);
  const [gone, setGone] = useState<readonly string[]>();
  useEffect(() => {
    void store.current?.gone().then(setGone);
  }, [open]);
  return (request: DeliveryRequest) =>
    gone !== undefined && toldOf(request) && !gone.includes(request.id);
}

/** The same of the one note in front of its driver, on its page or quick view, which is then seen. It is held against
 * what was seen as it was opened, so the mark stays until it is left. `page` is left out for anybody else. */
export function useOpenedNote(page: PageProps | undefined, request: DeliveryRequest | undefined) {
  const store = useRef(page?.seen);
  const first = useRef<{ id: string; seen: Promise<number> }>(undefined);
  const [before, setBefore] = useState<{ id: string; seen: number }>();
  const id = request?.id;
  const change = request?.corrected?.at;
  // a cancelled note opened is told no more
  const told = useRef(page?.told);
  // none where the page writes no cancelled note down, which may be known only once the company's line is read
  const tells = page?.told !== undefined;
  useEffect(() => {
    told.current = page?.told;
  });
  const gone = request && toldOf(request) ? request : undefined;
  const goneId = gone?.id;
  const goneDay = gone?.day;
  useEffect(() => {
    if (tells && goneId !== undefined) void told.current?.openGone(goneId, goneDay!);
  }, [tells, goneId, goneDay]);
  useEffect(() => {
    if (!store.current || id === undefined) return;
    const held = store.current.open(id, change);
    if (first.current?.id !== id) first.current = { id, seen: held };
    void first.current.seen.then((seen) => setBefore({ id, seen }));
  }, [id, change]);
  return request && before?.id === request.id ? changedSince(request, before.seen) : undefined;
}
