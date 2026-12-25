import { BARE_FLOW, type Language } from '@credo/shared';
import {
  DEMO_CODE,
  DEMO_EMPLOYEES,
  DEMO_PRESSES,
  DEMO_TURNS,
  ownFlowOf,
  DEMO_SERVICES,
  DEMO_TODAY,
  DEMO_WALK_PROOF,
} from '@credo/shared/demo';
import type { Camera, Picture, PlaceReader, PlaceWords } from './photoTypes';
import { createDeviceStore } from './device';
import { createFakeApi, createFakePasskeys, parseCue } from './fake';

/** What the walks page draws a scene with: the whole app, and the parts that put it on the fake. */
export { App } from './App';

const memory = (initial: Record<string, string>) => {
  const kept = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

/** The camera as the walks page and the tests have it: it opens at once on a still picture, the data set's drawn
 * one, and a shot of it gives that picture. */
const standInCamera: Camera = () =>
  Promise.resolve({ show: () => undefined, stop: () => undefined, still: DEMO_WALK_PROOF });

/** The place as the walks page and the tests have it: a fixed point, read at once. */
const standInPlace: PlaceReader = () =>
  Promise.resolve({ place: { lat: 10.7769, lng: 106.7009, accuracy: 20, at: 0 } });

/** The words of the place as the walks page and the tests have it: a fixed street, never a call to OpenStreetMap. */
const standInWords: PlaceWords = () => Promise.resolve('12 Nguyễn Huệ, Bến Nghé, Quận 1');

type SceneOptions = {
  /** The data-set person already signed in, by code: the root when it names none. */
  as?: string;
  /** One call and the status it answers once, as the address's `cue` names it. */
  cue?: string;
  /** Signed in as the operator, whose handle is kept apart from a client's. */
  operator?: boolean;
  /** A deploy half done: c-storage runs a newer build than the app and the BFF. */
  drift?: boolean;
  /** Nobody is signed in yet: a phone opening a QR code's link. */
  out?: boolean;
  /** No one is allowed to deliver yet. */
  noDrivers?: boolean;
  /** The company has no person yet. */
  noStaff?: boolean;
  /** The company has no customer, no product and no order yet. */
  empty?: boolean;
  /** A company as it is made, its owner alone, the first setup `open`, `off` (put off) or `begun`. */
  firstSetup?: 'open' | 'off' | 'begun';
  /** The company has QR code sign-in off, as its operator left it. */
  noQr?: boolean;
  /** A delivered request whose picture never arrived. */
  photoLost?: boolean;
  /** The company runs the second config: its own statuses and the rule between an order and its delivery. */
  ownStatuses?: boolean | 'hand' | 'prepared' | 'warehouse' | 'turns';
  /** The company runs credo's own confirm and give press: the legacy statuses without confirm-first. */
  bareFlow?: true;
  /** The company says who presses some steps (`DEMO_PRESSES`). */
  presses?: true;
  /** The company chose prices optional (`off`), and holds the first product's price alone (`some`) or none (`none`). */
  prices?: 'off' | 'some' | 'none';
  /** The company turned inventory off. */
  stock?: 'off';
  /** The company turned reconciling off. */
  reconcile?: 'off';
  language: Language;
};

/** The clock a scene's fake stamps with: the data set's day at ten, as its seeded notes read. */
const SCENE_NOW = Date.parse(`${DEMO_TODAY}T10:00:00Z`);

/** A delivery's photo as the walks page, `pnpm report` and the tests make it: the file as chosen, read
 * as it is into a data URL. The browser's canvas, which makes a real photo small, is not in jsdom, and a
 * `FileReader` would refuse a file made by another realm (`pnpm report` draws on a jsdom window in plain
 * Node), so the bytes are read from the file itself. */
const asChosen = async (picture: Picture) => {
  // the camera's frame is the picture the stand-in camera shows
  if (!(picture instanceof File)) return DEMO_WALK_PROOF;
  const file = picture;
  let binary = '';
  for (const byte of new Uint8Array(await file.arrayBuffer())) binary += String.fromCharCode(byte);
  return `data:${file.type};base64,${btoa(binary)}`;
};

/**
 * The fake `Api` and the device it answers for, on the demo company, already signed in as the
 * root, as a data-set person or as the operator (or not signed in at all) and speaking `language`:
 * what one scene, or one test of a page, is drawn from. Each call makes a fake of its own, seeded
 * afresh.
 */
export function sceneParts({
  as,
  cue,
  operator,
  drift,
  out,
  noDrivers,
  noStaff,
  empty,
  firstSetup,
  noQr,
  photoLost,
  ownStatuses,
  bareFlow,
  presses,
  prices,
  stock,
  reconcile,
  language,
}: SceneOptions) {
  const found = as === undefined ? null : DEMO_EMPLOYEES.find((person) => person.code === as);
  if (found === undefined) throw new Error(`no ${as} in the data set`);
  const device = createDeviceStore(
    memory({
      'credo.client': DEMO_CODE,
      'credo.language': language,
      ...(out ? {} : { 'credo.session': found ? `fake.session.${found.id}` : 'fake.session' }),
      ...(operator ? { 'credo.operator': 'fake.operator' } : {}),
    }),
  );
  const parsed = parseCue(cue ?? null);
  return {
    api: createFakeApi({
      device,
      cue: parsed,
      // what a scene stamps reads the demo's day at ten, never the clock it is drawn on: its words are an answer's fingerprint
      now: () => SCENE_NOW,
      drift,
      noDrivers,
      noStaff,
      empty,
      firstSetup,
      noQr,
      photoLost,
      prices,
      stock,
      reconcile,
      ...(presses
        ? { presses: DEMO_PRESSES }
        : ownStatuses === 'turns'
          ? { presses: DEMO_TURNS.presses }
          : {}),
      ...(ownStatuses ? { flow: ownFlowOf(ownStatuses) } : bareFlow ? { flow: BARE_FLOW } : {}),
    }),
    device,
    passkeys: createFakePasskeys({ cue: parsed }),
    /** The build the app says it was built from, as the data set holds it. */
    build: DEMO_SERVICES.build,
    /** The data set's today, whatever day the page is drawn on. */
    today: () => DEMO_TODAY,
    /** The clock the photo's stamp is written from: the same fixed one the fake stamps with. */
    now: () => SCENE_NOW,
    /** What makes a delivery's photo small: the file itself, as chosen. */
    shrink: asChosen,
    /** The camera is a still picture of the data set's: it opens at once and gives the same frame each time. */
    camera: standInCamera,
    /** The place is a fixed point, read at once. */
    place: standInPlace,
    /** The words of the place are a fixed street. */
    placeWords: standInWords,
  };
}
