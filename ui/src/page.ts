import {
  type ClientListItem,
  type Language,
  PAGE_BEHIND,
  type Point,
  type UserView,
} from '@credo/shared';
import { hashKey, type QueryKey, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { type Api, ApiError } from './api';
import type { ColumnWidths, ShownColumns } from './device';
import type { HeldPhotoStore, OrderPhotoStore } from './heldPhotos';
import type { ListKeep } from './listKeep';
import type { TypedOrderStore } from './typedOrders';
import type { SeenChangeStore } from './seenChanges';
import type { Found } from './placeHits';
import type { Camera, Picture, PlaceReader, PlaceWords, Stamp } from './photoTypes';

/** The device's map, handed down as the lookup of a place's words is. */
export type Maps = {
  /** The place of a written address, or none: one press, never while typing. */
  find: (address: string, near: Point | undefined, language: Language) => Promise<Found | null>;
  /** Draws the map in `box`; `moved` is told the middle after each move. Rejects where it cannot be drawn. */
  draw: (
    box: HTMLElement,
    at: Point,
    zoom: number,
    moved: (at: Point, zoom: number) => void,
  ) => Promise<{ stop: () => void; move: (to: Point, zoom: number) => void }>;
};

/** What the paper says of the shop, as the settings and the branding hold it, and the language the paper is written in: the company's default one, since the customer reads it. */
export type SlipShop = {
  name: string;
  logo: string | null;
  address?: string | undefined;
  phone?: string | undefined;
  language: Language;
};

/** What every page of the staff area is given. */
export type PageProps = {
  api: Api;
  user: UserView;
  onSignedOut: () => void;
  /** A 403 means what the person may do changed: the app reads who they are again. */
  onForbidden: () => void;
  /** A 412 marked `page-behind` means this page is older than the back end's forms: the app shows its bar. None where the page is shown without the app. */
  onBehind?: () => void;
  /** Whether credo shows the company its Staff settings group: none where the page is shown without the settings (taken as shown). */
  staffSetupShown?: boolean;
  /** Whether credo shows the company its steps ("Quy trình đơn hàng"): none where the page is shown without the settings (taken as shown). */
  stepsShown?: boolean;
  /** The languages the company uses, which the statuses page draws one name box for (one language) or two (both); none where the page is shown without the app. */
  languages?: readonly Language[];
  /** Whether the company requires a price (`pricesOn` of the settings): it decides only whether a price box is required; none where the page is shown without the app (taken as required). */
  pricesRequired?: boolean;
  /** Whether the company manages inventory (`stockOn` of the settings): off, no product shows a tick, a figure or a stock column; none where the page is shown without the app (taken as kept). */
  stockKept?: boolean;
  /** Whether the company's office reconciles and closes drivers' days (`reconcileOn` of the settings): off, no screen shows a close or a closed day; none where the page is shown without the app (taken as reconciled). */
  reconciles?: boolean;
  /** The company's saved reasons for a delivery not made (`failReasons` of the settings): none where it saved no list, or the page is shown without the app (the standard ones are offered). */
  failReasons?: readonly string[] | undefined;
  /** The company's saved reasons for an order's cancel, as `failReasons`. */
  cancelReasons?: readonly string[] | undefined;
  /** The company's ready numbers of a quantity, from the smallest (`quantityPicksOf` of the settings): none where it saved none, or the page is shown without the app. */
  quantityPicks?: readonly number[] | undefined;
  /** Whether a person on a phone may say words in place of typing them (`speaksToType` of the settings); none where the page is shown without the app (as off). */
  speaks?: boolean;
  /** Whether a person on a phone may say what the customer sent (`speaksMessage` of the settings); none as off. */
  speaksMessage?: boolean;
  /** Whether a row of the orders' list says the goods and the delivery day (`saysGoods` of the settings); none as off. */
  rowGoods?: boolean;
  /** Whether a delivery not delivered may go to another driver (`changesDriver` of the settings); none as off. */
  changesDriver?: boolean;
  /** Whether an order past its planned delivery day with no driver is late (`owesLate` of the settings); none where the page is shown without the app (as off). */
  owedLate?: boolean;
  /** Whether changing a confirmed order's products takes it back a step (`repacksOnCorrect` of the settings); none as off. */
  repackOnCorrect?: boolean;
  /** Whether a customer may have a usual delivery address (`keepsUsualPlaces` of the settings); none as off. */
  usualPlaces?: boolean;
  /** Whether staff may write memos on an order (`keepsMemos` of the settings); none as off. */
  memos?: boolean;
  /** Whether a new order's form opens with delivery set to tomorrow (`deliversTomorrow` of the settings); none as off. */
  deliverTomorrow?: boolean;
  /** Whether a new order offers the customer's last one (`offersOrderAgain` of the settings); none as off. */
  orderAgain?: boolean;
  /** Whether a walk-in buyer needs no name (`walksInUnnamed` of the settings); none as off. */
  walkInNoName?: boolean;
  /** The company's own language: a name the app writes into a record is said in it. */
  companyLanguage?: Language;
  /** Which changes of their notes this person has opened on this device, where the company marks a changed note for its driver (`marksChanged` of the settings); none while off, or where the page is shown without the app (no mark). */
  seen?: SeenChangeStore | undefined;
  /** Which cancelled notes this person has opened on this device, for a driver who takes the goods first (the line's
   * `left.first`); none where the page is shown without the app (nothing is told). */
  told?: SeenChangeStore | undefined;
  /** Whether customers may follow their orders by a private link (`trackingOn` of the settings); none as off. */
  tracks?: boolean;
  /** Whether an order may be written with no products (`ordersByMessage` of the settings); none as off. */
  byMessage?: boolean;
  /** What the paper slip says of the shop, where the company prints one (`slipOn` of the settings); none while off, or where the page is shown without the app. */
  slip?: SlipShop | undefined;
  /** The shop's own point (`shopPlace` of the settings), where a driver's round starts: none where the company saved none, and then no note is put in order or numbered. */
  shop?: Point | undefined;
  /** The way to the map of this device; none where the page is shown without one (no pin is offered). */
  maps?: Maps;
  /** Reads the settings again, where a refusal says they moved under the open app; none where the page is shown without the app. */
  readSettings?: () => Promise<void>;
  /** Saves the company's answer to whether it manages selling prices, true when it was kept; present only while no choice is made and the person may change the settings, none otherwise (nothing is asked). */
  choosePrices?: (on: boolean) => Promise<boolean>;
  /** The company's name, which the invitation's message names; none where the page is shown without the settings. */
  company?: string;
  /** The office's day now, `YYYY-MM-DD`: the day a new order is filed under. */
  today: () => string;
  /** The clock a photo's stamp is written from: the browser's own, or a scene's fixed one. */
  now?: () => number;
  /** A photo chosen or taken (a file, or the camera view's frame), made small enough to send: the browser's canvas on a phone. */
  shrink: (picture: Picture, stamp?: Promise<Stamp>) => Promise<string>;
  /** The way to the device's camera, for the page that takes a photo live; none where the page is shown without one (taken as no camera). */
  camera?: Camera;
  /** The way to the device's place, read once while the camera is open; none where the page is shown without one (a photo then goes without a place). */
  place?: PlaceReader;
  /** The way to the words of a place (the phone's lookup, once its fix has come); none where the page is shown without one (a photo then shows the coordinates). */
  placeWords?: PlaceWords;
  /** Makes a picture of what a customer sent small enough to send and large enough to read. */
  shrinkOrderPhoto?: (file: File) => Promise<string>;
  /** This person's photos of what customers sent, not sent yet: kept on the device, or as long as the page. */
  orderPhotos?: OrderPhotoStore;
  /** This person's delivery photos not sent yet, kept on the device; none where the page is shown without a store (the photos then last as long as the page). */
  held?: HeldPhotoStore;
  /** What this person typed on orders and has not saved, kept on the device; none where the page is shown without a store (it then lasts as long as the page). */
  typed?: TypedOrderStore;
  /** What the lists remember of their narrowing for this person; none where the page is shown without a device. */
  lists?: ListKeep;
  /** A table's column widths on this device, by the table's name; none where the page is shown without a device. */
  columnWidths?: (table: string) => ColumnWidths;
  /** The columns this person chose for a table, by the table's name, kept on this device; none where the page is shown without a device. */
  shownColumns?: (table: string) => ShownColumns;
};

/** What every page of the operator's console is given. */
export type OperatorPageProps = {
  api: Api;
  onSignedOut: () => void;
  /** The way to the map of this device, as `PageProps` has it. */
  maps?: Maps;
  /** A table's column widths on this device, by the table's name; none where the page is shown without a device. */
  columnWidths?: (table: string) => ColumnWidths;
};

/** What the form of one client's page is given by `ClientPage`: the client from the list, the record its
 * read answered, `put` to keep a newer one (what a save answered) and `check` to read it again with what is
 * drawn kept (a conflict's reload). */
export type ClientFormProps<Doc> = {
  api: Api;
  client: ClientListItem;
  doc: Doc;
  put: (doc: Doc) => void;
  check: () => Promise<Read<Doc>>;
  onSignedOut: () => void;
};

/** What a check answers: the data it read, or null where the read failed. The caller that needs the newer record takes it from here, and never from the next render. */
export type Read<T> = { data: T } | null;

/** What a refusal needs of its page: a 401 signs out, and a 403, where the page has one to answer,
 * reads who the person is again. */
export type Refusal = Pick<PageProps, 'onSignedOut'> &
  Partial<Pick<PageProps, 'onForbidden' | 'onBehind'>>;

/** What a 403 means on a page's own save: the BFF refuses this person the act, whatever the page was
 * doing. Only that. `changePassword` in `api.ts` reads its 403 as the current password being wrong and
 * never throws it, so it does not come here. `newOperatorLink`'s 403 (oneself) is thrown as any other
 * refusal, and the operator-link dialog's `give` passes it through `refusal` with no `onForbidden`: it
 * is answered as `'forbidden'` and does nothing more, the dialog saying the link failed.
 * Reader-held: a predicate is a value, so nothing but review stops another copy of this check. */
function isForbidden(error: unknown) {
  return error instanceof ApiError && error.status === 403;
}

/** A 401: the person is signed out. */
function isSignedOut(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

/** A 412 that says the page is older than the back end's forms: nothing was saved. */
function isBehind(error: unknown) {
  return error instanceof ApiError && error.status === 412 && error.detail === PAGE_BEHIND;
}

/** The two kinds of refusal, the one place that says which errors are one: `refusal` answers them,
 * `useLoad` fails on them even where it holds data, and an import does not look for what landed after one. */
export function isRefused(error: unknown) {
  return isSignedOut(error) || isForbidden(error);
}

/** A refusal is the app's to answer, and names its kind for the page's own outcome, whatever the page was doing: a 401 signs the person out, and a
 * 403 reads `me` again, since what they may do has changed. The redraw replaces this page if it is
 * no longer theirs; if it still is, the page shows its failure and offers another try. */
export function refusal(
  error: unknown,
  { onSignedOut, onForbidden, onBehind }: Refusal,
): 'signedOut' | 'forbidden' | 'failed' {
  if (isSignedOut(error)) {
    onSignedOut();
    return 'signedOut';
  }
  if (isForbidden(error)) {
    onForbidden?.();
    return 'forbidden';
  }
  // The save failed like any other, and what was typed stays: the app's bar says why.
  if (isBehind(error)) onBehind?.();
  return 'failed';
}

/** A page's data as one state, read through the query client under `key`: the key names the read and
 * its arguments (`['employee', id]`), never an object. A page visited again draws the last data at
 * once while the read runs again; `reload` empties the read and runs it again, as a first visit, and `check` runs it again with what is drawn kept (a pull, a conflict's re-read), a failed one leaving `checkFailed`. `again` reads once more each time the window comes back into view (never on a timer, and none while it is away). */
export function useLoad<T>(
  key: QueryKey,
  load: () => Promise<T>,
  page: Refusal,
  {
    fresh = false,
    again = false,
    enabled = true,
  }: { fresh?: boolean; again?: boolean; enabled?: boolean } = {},
): {
  status: 'loading' | 'failed' | 'ready';
  data: T | null;
  /** The last read failed and the data drawn is the one before it. */
  checkFailed: boolean;
  /** The read is held back until the device is online again. */
  paused: boolean;
  /** Keeps a record a write answered under the read's own key, where the next visit reads it. */
  put: (doc: T) => void;
  reload: () => void;
  /** Reads again with the data drawn kept; ends when the read does, with what it read, or null when it failed (the data drawn is then the one before). The page draws it a moment later: a caller that needs the newer record takes it from this answer. */
  check: () => Promise<Read<T>>;
} {
  const client = useQueryClient();
  const hash = hashKey(key);
  // A read that is no use later, such as one's own passkey challenge, is not kept once its page leaves.
  useEffect(
    () => () => {
      if (fresh) client.removeQueries({ predicate: (held) => held.queryHash === hash });
    },
    [client, fresh, hash],
  );
  const query = useQuery({
    queryKey: key,
    enabled,
    // `again` reads once more each time the window comes back into view, and never while it is away.
    ...(again ? { refetchOnWindowFocus: true } : {}),
    queryFn: async () => {
      try {
        return await load();
      } catch (error) {
        // Once per failed read, whatever has left the page by the time it ends.
        refusal(error, page);
        throw error;
      }
    },
  });
  // A read that failed after one that held data keeps that data: only a refusal, or no data, fails.
  const held = query.data !== undefined;
  const status = held && !isRefused(query.error) ? 'ready' : query.isError ? 'failed' : 'loading';
  return {
    status,
    data: status === 'ready' ? (query.data as T) : null,
    checkFailed: query.isError && status === 'ready',
    paused: query.fetchStatus === 'paused',
    // A read already on its way would overwrite the record, so it is cancelled first.
    put: (doc: T) => {
      void client.cancelQueries({ queryKey: key, exact: true }).then(() => {
        client.setQueryData(key, doc);
      });
    },
    reload: () => void client.resetQueries({ queryKey: key, exact: true }),
    check: async () => {
      await client.refetchQueries({ queryKey: key, exact: true });
      const state = client.getQueryState<T>(key);
      return state?.status === 'error' ? null : { data: state?.data as T };
    },
  };
}
