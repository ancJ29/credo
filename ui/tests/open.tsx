import { type Line, madeOn } from '@credo/shared';
import { DEMO_EMPLOYEES } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { type Mock, vi } from 'vitest';
import { type Api } from '../src/api';
import type { DeviceStore } from '../src/device';
import { App } from '../src/App';
import { DICTIONARIES } from '../src/i18n';
import type { Camera, Picture, PlaceReader, PlaceWords, Stamp } from '../src/photoTypes';
import { loadPages } from '../src/lazyPage';
import { sceneParts } from '../src/scene';
import type { KeyValue } from '../src/copies';
import { drawApp, type History } from './render';

// The console, Cài đặt and the imports are loaded when first opened; a test file that opens the app has their
// code read before its first test, so a page's first draw waits on nothing but its own data.
await loadPages();

/** A data-set person by code. */
export const person = (code: string) => {
  const found = DEMO_EMPLOYEES.find((candidate) => candidate.code === code);
  if (!found) throw new Error(`no ${code} in the data set`);
  return found;
};

type Options = {
  as?: string;
  cue?: string;
  /** Signed in as the operator, not as a person. */
  operator?: boolean;
  /** A deploy half done: c-storage runs a newer build. */
  drift?: boolean;
  /** Nobody is signed in: a phone that opens a QR code's link. */
  out?: boolean;
  /** No one is allowed to deliver yet. */
  noDrivers?: boolean;
  /** The company has no person yet. */
  noStaff?: boolean;
  /** The company has no customer, no product and no order yet. */
  empty?: boolean;
  /** A company as it is made, its owner alone, with the first setup in the state named. */
  firstSetup?: 'open' | 'off' | 'begun';
  /** A delivered request whose picture never arrived. */
  photoLost?: boolean;
  /** The company runs the second config: its own statuses and the rule between an order and its delivery. */
  ownStatuses?: boolean | 'hand' | 'prepared' | 'warehouse' | 'turns';
  /** The company saved a line with no steps of its own and no words: credo's words alone on every press. */
  plain?: true;
  /** A plain company, and the draft the address names confirmed before the page reads it: a confirmed order with no driver yet. */
  confirmed?: true;
  /** The company chose prices optional (`off`), and holds the first product's price alone (`some`) or none (`none`). */
  prices?: 'off' | 'some' | 'none';
  /** The company turned inventory off. */
  stock?: 'off';
  /** The company turned reconciling off. */
  reconcile?: 'off';
  language?: 'en' | 'vi';
  /** The phone's today, when it is not the data set's: a later day leaves the data set's own as earlier ones. A function is read at each use, so a test can move the date under the page. */
  today?: string | (() => string);
  /** Where the app keeps the staff copy; in memory only when none is given. */
  copyStore?: KeyValue;
  /** Where a driver's photos not sent yet are kept; in the page alone when none is given. */
  heldStore?: KeyValue;
  /** The clock a photo's stamp is written from: the browser's own unless given. */
  now?: () => number;
  /** What makes a delivery's photo small: the scene's stand-in unless given. */
  shrink?: (picture: Picture, stamp?: Promise<Stamp>) => Promise<string>;
  /** The way to the camera: the scene's still picture unless given. */
  camera?: Camera;
  /** The way to the place: the scene's fixed point unless given. */
  place?: PlaceReader;
  /** The way to the words of the place: the scene's fixed street unless given (`null`: none), never OpenStreetMap. */
  placeWords?: PlaceWords | null;
  /** Changes a call before the app draws, given the fake as it was before the spies. */
  override?: (api: Spied, original: Api, device: DeviceStore) => void;
  /** Drawn beside the app inside its router, e.g. a button that moves the address as the browser's history does. */
  beside?: ReactNode;
  /** Whether the site serves another page than this one: none, as the real page alone gives it. */
  pageIsOld?: () => Promise<boolean>;
  /** The browser's history in place of one in memory (`drawApp`). */
  history?: History;
};

/** A press of the root's made meanwhile, as from her own device, for what the page's own person may
 * not do. The fake reads who is signed in as a call starts, so the person is back before the page
 * reads anything. */
export function byRoot<Sent>(device: DeviceStore, press: () => Sent): Sent {
  const mine = device.authId()!;
  device.setAuthId('fake.session');
  try {
    return press();
  } finally {
    device.setAuthId(mine);
  }
}

/** The fake with each call a spy. */
export type Spied = { [K in keyof Api]: Mock<Api[K]> };

/** The app on the fake, at `path`, already signed in as the root or as a data-set person (by
 * code); each call of the fake is a spy. */
export function openApp(
  path: string | { pathname: string; state: unknown },
  {
    as,
    cue,
    operator,
    drift,
    out,
    noDrivers,
    noStaff,
    empty,
    firstSetup,
    photoLost,
    ownStatuses,
    plain,
    confirmed,
    prices,
    stock,
    reconcile,
    language = 'en',
    today: phoneToday,
    now,
    shrink,
    camera,
    place,
    placeWords,
    override,
    copyStore,
    heldStore,
    beside,
    pageIsOld,
    history,
  }: Options = {},
) {
  const parts = sceneParts({
    as,
    cue,
    operator,
    drift,
    out,
    noDrivers,
    noStaff,
    empty,
    firstSetup,
    photoLost,
    ownStatuses,
    prices,
    stock,
    reconcile,
    language,
  });
  const { api, device, passkeys, build } = parts;
  const today =
    phoneToday === undefined
      ? parts.today
      : typeof phoneToday === 'function'
        ? phoneToday
        : () => phoneToday;
  const original = { ...api };
  for (const name of Object.keys(api) as (keyof Api)[]) vi.spyOn(api, name);
  const spied = api as unknown as Spied;
  override?.(spied, original, device);
  if (plain || confirmed) {
    void byRoot(device, () => original.saveFlowSetup({ line: { steps: [] }, version: null }));
  }
  const named = typeof path === 'string' ? /^\/orders\/(O[0-9A-Za-z]+)/.exec(path)?.[1] : undefined;
  if (confirmed && named) void confirmDraft(original, named);
  return {
    api: spied,
    device,
    passkeys,
    ...drawApp(
      <>
        {beside}
        <App
          api={api}
          device={device}
          passkeys={passkeys}
          build={build}
          today={today}
          now={now}
          shrink={shrink ?? parts.shrink}
          shrinkOrderPhoto={parts.shrinkOrderPhoto}
          camera={camera ?? parts.camera}
          place={place ?? parts.place}
          placeWords={placeWords === null ? undefined : (placeWords ?? parts.placeWords)}
          copyStore={copyStore}
          heldStore={heldStore}
          pageIsOld={pageIsOld}
          test
        />
      </>,
      path,
      history,
    ),
  };
}

/** The press a draft's writer makes, made ahead of the page. */
async function confirmDraft(api: Api, id: string) {
  const read = await api.ordersCopy(madeOn(id)!, '');
  const held = read.changed ? read.data.records.find(({ record }) => record.id === id) : undefined;
  if (held?.record.state === 'draft') await api.confirmOrder(id, { version: held.v });
}

type CopyData = Extract<Awaited<ReturnType<Api['staffCopy']>>, { changed: true }>['data'];

/** The staff copy as the fake answers it, changed before the page reads it: `change` is given the
 * setup and the people of every whole answer, and a "no change" answer goes through as it is. */
export function changeCopy(spied: Spied, original: Api, change: (data: CopyData) => CopyData) {
  spied.staffCopy.mockImplementation(async (version) => {
    const read = await original.staffCopy(version);
    return read.changed ? { ...read, data: change(read.data) } : read;
  });
}

/** The setup as a page reads it, changed: by the copy and by the setup read both, since a page
 * that has no copy (the add page) reads the setup by itself. */
export function changeSetup(
  spied: Spied,
  original: Api,
  change: (setup: CopyData['setup']) => CopyData['setup'],
) {
  changeCopy(spied, original, (data) => ({ ...data, setup: change(data.setup) }));
  spied.getStaffSetup.mockImplementation(async () => {
    const read = await original.getStaffSetup();
    return { ...read, setup: change(read.setup) };
  });
}

/** Every person as the copy holds them, changed. */
export function changePeople(
  spied: Spied,
  original: Api,
  change: (
    employee: CopyData['people'][number]['employee'],
  ) => CopyData['people'][number]['employee'],
) {
  changeCopy(spied, original, (data) => ({
    ...data,
    people: data.people.map((held) => ({ ...held, employee: change(held.employee) })),
  }));
}

/** The address of a person's page that opens already editing, as the list's row and quick view will: the router's state says `edit`. */
export const editing = (path: string) => ({ pathname: path, state: { edit: true } });

/** Opens a person's page to editing in place, as a press of its "Edit" does: the details become boxes. */
export async function startEditing(language: 'en' | 'vi' = 'en') {
  await userEvent.click(
    await screen.findByRole('button', { name: DICTIONARIES[language].person.edit }),
  );
}

/** A person's page opened from the list as a person opens it: the name pressed, which opens the quick view, then its foot's full page. */
export async function openFromList(name: string, language: 'en' | 'vi' = 'en') {
  await userEvent.click((await screen.findAllByRole('button', { name }))[0]);
  await userEvent.click(
    await screen.findByRole('button', { name: DICTIONARIES[language].staff.openFull }),
  );
}

/** The company saved this line before the page reads it: for a company that saved none yet. */
export const saves = (line: Line) => (_spied: Spied, original: Api, device: DeviceStore) =>
  void byRoot(device, () => original.saveFlowSetup({ line, version: null }));
