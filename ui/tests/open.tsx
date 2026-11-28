import { DEMO_EMPLOYEES } from '@credo/shared/demo';
import { type Mock, vi } from 'vitest';
import { type Api } from '../src/api';
import { App } from '../src/App';
import { sceneParts } from '../src/scene';
import type { KeyValue } from '../src/staffCopy';
import { drawApp } from './render';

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
  /** The company has turned on the email and QR sign-ins. */
  signIns?: boolean;
  /** A deploy half done: c-storage runs a newer build. */
  drift?: boolean;
  /** Nobody is signed in: a phone that opens a QR code's link. */
  out?: boolean;
  /** No one is allowed to deliver yet. */
  noDrivers?: boolean;
  /** A delivered request whose picture never arrived. */
  photoLost?: boolean;
  language?: 'en' | 'vi';
  /** Where the app keeps the staff copy; in memory only when none is given. */
  staffStore?: KeyValue;
  /** What makes a delivery's photo small: the scene's stand-in unless given. */
  shrink?: (file: File) => Promise<string>;
  /** Changes a call before the app draws, given the fake as it was before the spies. */
  override?: (api: Spied, original: Api) => void;
};

/** The fake with each call a spy. */
export type Spied = { [K in keyof Api]: Mock<Api[K]> };

/** The app on the fake, at `path`, already signed in as the root or as a data-set person (by
 * code); each call of the fake is a spy. */
export function openApp(
  path: string,
  {
    as,
    cue,
    operator,
    signIns,
    drift,
    out,
    noDrivers,
    photoLost,
    language = 'en',
    shrink,
    override,
    staffStore,
  }: Options = {},
) {
  const parts = sceneParts({
    as,
    cue,
    operator,
    signIns,
    drift,
    out,
    noDrivers,
    photoLost,
    language,
  });
  const { api, device, passkeys, build, today } = parts;
  const original = { ...api };
  for (const name of Object.keys(api) as (keyof Api)[]) vi.spyOn(api, name);
  const spied = api as unknown as Spied;
  override?.(spied, original);
  return {
    api: spied,
    device,
    passkeys,
    ...drawApp(
      <App
        api={api}
        device={device}
        passkeys={passkeys}
        build={build}
        today={today}
        shrink={shrink ?? parts.shrink}
        staffStore={staffStore}
        test
      />,
      path,
    ),
  };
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
