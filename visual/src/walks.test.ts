// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { DEMO_CUSTOMERS, DEMO_EMPLOYEES, DEMO_PRODUCTS } from '@credo/shared/demo';
import { SCREENS } from '@credo/ui/mock';
import { describe, expect, it } from 'vitest';
import {
  DEVICE_WIDTH,
  PARTS,
  PEOPLE,
  resolveDrawn,
  SIGN_IN_LOOK,
  type Step,
  type Walk,
  WALKS,
} from './walks';
import { stepWords } from './scene';

const SPECS = new URL('../../walk/specs/', import.meta.url);
/** Every spec file under the specs folder at any depth, as a path inside it: Playwright finds a
 * spec in a sub-folder too, so a read of the top level alone misses it. */
const specFiles = () =>
  readdirSync(SPECS, { recursive: true, encoding: 'utf8' }).filter((name) =>
    name.endsWith('.spec.ts'),
  );
const read = (path: string) => readFileSync(new URL(`../../walk/${path}`, import.meta.url), 'utf8');

/** Piece 2's walks, which start at the staff setup whatever walks come before them. */
const piece2Walks = () => {
  const first = WALKS.findIndex((walk) => walk.id === 'admin-staff-setup');
  return WALKS.slice(first, first + 4);
};

describe('the walks', () => {
  it('The sign-in look question is the question of exactly the eight doors and of no other screen', () => {
    const DOORS = [
      '1-sign-in',
      '2-sign-in-refused',
      'op-1-sign-in',
      'pk-1-join',
      'pk-3-not-given',
      'pk-4-no-operator',
      'pk-5-link-dead',
      'phone-2-code-used',
    ];
    const asking = WALKS.flatMap((walk) => walk.screens)
      .filter((screen) => screen.question === SIGN_IN_LOOK)
      .map((screen) => screen.id);

    expect(asking.sort()).toEqual([...DOORS].sort());
  });

  it('Each walk screen names a state the mock draws', () => {
    const states = resolveDrawn(WALKS, SCREENS);

    expect(states.size).toBe(WALKS.flatMap((walk) => walk.screens).length);
    expect(states.get('admin-setup:8-save-conflict')!.id).toBe('conflict');
    expect(states.get('admin-setup:7-save-failed')!.id).toBe('save-failed');
    expect(states.get('admin-setup:1-sign-in')!.id).toBe('empty');
    expect(states.get('admin-setup:9-unknown-company')!.id).toBe('unknown');
    expect(states.get('admin-setup:13-preview')!.id).toBe('typed');
    expect(states.get('admin-setup:14-formatted-typed')!.id).toBe('formatted');
    expect(states.get('admin-setup:15-formatted-saved')!.id).toBe('formatted');
    expect(states.get('admin-setup:16-formatted-card')!.id).toBe('formatted');
    expect(states.get('admin-setup:21-logo-on-colour')!.id).toBe('logo-on-colour');
    expect(states.get('admin-setup:22-icons')!.id).toBe('icons');
    expect('scene' in states.get('operator-setup:op-4-code-taken')!).toBe(true);
    expect('scene' in states.get('admin-staff:staff-4-person')!).toBe(true);
    expect('scene' in states.get('admin-setup:1-sign-in')!).toBe(false);
  });

  it('A screen that exists at one width names its device, and its scene is drawn at that width', () => {
    const named = WALKS.flatMap((walk) => walk.screens).filter((screen) => screen.device);
    const states = resolveDrawn(WALKS, SCREENS);

    expect(named.map((screen) => [screen.id, screen.device])).toEqual([
      ['33-who-presses-departments', 'phone'],
      ['34-who-presses-people', 'phone'],
      ['op-23-settings-file-read', 'pc'],
      ['op-24-settings-file-refused', 'pc'],
      ['staff-45-chip-sheet', 'phone'],
      ['lists-9-more', 'phone'],
      ['orders-21-quick-view', 'pc'],
      ['driver-3-camera', 'phone'],
    ]);
    expect(states.get('admin-staff:staff-45-chip-sheet')).toMatchObject({ device: 'phone' });
    expect(states.get('admin-staff:staff-1-list')).not.toHaveProperty('device');
  });

  it('One it lacks stops the build, naming it', () => {
    const lacking = (screen: number, state: string): Walk[] => [
      {
        ...WALKS[0],
        screens: [{ ...WALKS[0].screens[0], id: 'x', mock: { screen, state }, scene: undefined }],
      },
    ];

    expect(() => resolveDrawn(lacking(3, 'no-such-state'), SCREENS)).toThrow(
      'walk admin-setup, screen x: the mock draws no state "3 no-such-state"',
    );
    expect(() => resolveDrawn(lacking(99, 'empty'), SCREENS)).toThrow('"99 empty"');
  });

  it('holds piece 1’s eight screens in the app frame’s numbers, screen 9 after them, the white frame’s 10 and 11, the sign-in wait’s 12, the preview’s 13, the formatted name’s 14 to 16, the sign-up’s four as 17 to 20, the logo for the coloured header’s 21, the icons’ 22, and the settings list’s, save bar’s, orders’ code and Staff page’s 23 to 26, the opened position’s 27, the statuses’ 28 and the customers’ own fields’ 29 in Settings and the delivery requests’ code’s 31 and the owner’s home’s 32, who may press’s 33 to 35 (30, the refused sign-up’s, is gone with the key that page needed)', () => {
    const screens = WALKS[0].screens;

    expect(screens.map((screen) => screen.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
      27, 28, 29, 31, 32, 33, 34, 35,
    ]);
    expect(screens.filter((screen) => screen.path === 'main').map((s) => s.number)).toEqual([
      1, 3, 4, 5, 10, 11, 13, 14, 15, 16, 17, 19, 21, 22, 23, 24, 25, 26, 27, 28, 29, 31, 32, 33,
      34, 35,
    ]);
    expect(screens.filter((screen) => screen.path === 'wrong').map((s) => s.number)).toEqual([
      2, 6, 7, 8, 9, 12, 18, 20,
    ]);
    // The sign-up's 18 is the cued 409, and no screen holds a refused sign-up any more.
    const taken = screens.find((screen) => screen.id === '18-sign-up-taken')!;
    expect(taken.scene).toMatchObject({ path: '/sign-up', cue: 'signUp:409' });
    expect(screens.some((screen) => screen.id === '30-sign-up-refused')).toBe(false);
    expect(read('specs/piece-1.spec.ts')).toContain("const SIGN_UP_CODE = 'gach-men-phu-quy';");
  });

  it('puts the operator’s walk after piece 1’s: thirty-seven screens, numbered 1 to 37, each a scene and none from the mock, the failures on the wrong path', () => {
    const walk = WALKS[1];

    expect(walk.id).toBe('operator-setup');
    expect(walk.screens.map((screen) => screen.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
      27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37,
    ]);
    expect(walk.screens.filter((s) => s.path === 'wrong').map((s) => s.id)).toEqual([
      'op-4-code-taken',
      'op-7-list-failed',
      'op-8-code-invalid',
      'op-9-make-failed',
      'op-19-methods-no-way-in',
      'op-20-methods-failed',
      'op-24-settings-file-refused',
    ]);
    expect(walk.screens.filter((s) => s.mock !== undefined)).toEqual([]);
    // The four of the company the walk made, as its owner meets it: a new company, Vietnamese alone.
    expect(walk.screens.filter((s) => s.scene?.firstSetup !== undefined).map((s) => s.id)).toEqual([
      'op-30-first-setup',
      'op-31-first-setup-filled',
      'op-32-first-setup-done',
      'op-33-staff-names',
    ]);
    expect(walk.screens.find((s) => s.id === 'op-18-door-without-qr')?.scene).toMatchObject({
      out: true,
      noQr: true,
    });
    expect(walk.screens.filter((s) => s.navigation).map((s) => s.id)).toEqual(['op-5-dashboard']);
    expect(PEOPLE[0].id).toBe(walk.person);
    expect(PEOPLE[0].device).toBe('pc');
  });

  it('shoots the dashboard, the coming-soon page and the failed list before the walk makes a client, or a stack’s dashboard lists a fourth', () => {
    const spec = read('specs/operator.spec.ts');
    const body = spec.slice(spec.indexOf('async function walk('));
    const firstMake = body.indexOf('press(words.operator.make)');

    expect(firstMake).toBeGreaterThan(0);
    for (const id of [
      'op-5-dashboard',
      'op-6-coming-soon',
      'op-7-list-failed',
      'op-11-waiting',
      'op-12-refuse-asked',
      'op-13-approved',
      'op-21-company',
      'op-22-settings-file',
      'op-23-settings-file-read',
      'op-24-settings-file-refused',
      'op-25-client-branding',
      'op-26-client-languages',
      'op-27-client-staff-setup',
      'op-28-settings-shown',
      'op-29-client-staff-unit',
      'op-14-staff-switches',
      'op-15-staff-switches-saved',
      'op-16-sign-in-methods',
      'op-17-sign-in-methods-saved',
      'op-18-door-without-qr',
      'op-19-methods-no-way-in',
      'op-20-methods-failed',
    ]) {
      const at = body.indexOf(`await at('${id}'`);
      expect(at, id).toBeGreaterThan(0);
      expect(at, id).toBeLessThan(firstMake);
    }
  });

  it('opens each operator scene signed in as the operator, but the sign-in, as the operator’s spec opens it', () => {
    const spec = read('specs/operator.spec.ts');
    const body = spec.slice(spec.indexOf('async function walk('));
    const parts = body.split(/await at\('([^']+)'/);
    const openings = new Map<string, string>();
    for (let index = 1; index < parts.length; index += 2) {
      openings.set(parts[index], parts[index - 1]);
    }
    // The four of the made company are opened by its link after the last make, one sign-in for all.
    const made = [
      'op-30-first-setup',
      'op-31-first-setup-filled',
      'op-32-first-setup-done',
      'op-33-staff-names',
    ];
    const screens = WALKS[1].screens.filter((screen) => !made.includes(screen.id));
    for (const id of made) {
      expect(body.indexOf(`await at('${id}'`), id).toBeGreaterThan(
        body.lastIndexOf('press(words.operator.make)'),
      );
    }

    // the spec shoots screens 5 to 7 before the walk makes a client, so the ids are compared
    // without their order
    expect([...openings.keys()].filter((id) => !made.includes(id)).sort()).toEqual(
      screens.map((screen) => screen.id).sort(),
    );
    for (const screen of screens) {
      const steps = openings.get(screen.id)!;
      const { path, operator, cue, as } = screen.scene!;
      // the last opening before the shot is the screen's own
      const opened = [...steps.matchAll(/await open\(page, language, \{([^}]*)\}\)/g)].at(-1)![1];
      const named = (key: string) =>
        [...opened.matchAll(new RegExp(`\\b${key}: '([^']+)'`, 'g'))].map((found) => found[1]);
      expect(named('path'), `${screen.id}: path`).toEqual([path]);
      expect(named('cue'), `${screen.id}: cue`).toEqual(cue === undefined ? [] : [cue]);
      expect(/\boperator: true\b/.test(opened), `${screen.id}: operator`).toBe(operator === true);
      expect(as, screen.id).toBeUndefined();
    }
  });

  it('puts the walk in the map’s people and parts, each person on a device with a width', () => {
    const walk = WALKS[0];

    expect(PEOPLE.map((person) => person.id)).toContain(walk.person);
    expect(PARTS.map((part) => part.id)).toContain(walk.part);
    expect(PEOPLE.find((person) => person.id === walk.person)!.device).toBe('pc');
    expect(DEVICE_WIDTH).toEqual({ pc: 1280, tablet: 768, phone: 390 });
  });

  it('names every screen of every walk as the walk specs do, which makes their base images', () => {
    const inSpecs = specFiles().flatMap((name) =>
      [...read(`specs/${name}`).matchAll(/await at\('([^']+)'/g)].map((m) => m[1]),
    );

    // Screens drawn from the fake alone, which a walk takes no picture of: the home differs between the fake's demo day and the stack's real day.
    // and who may press, whose lists no company of the walk has.
    const noBase = [
      '32-home',
      '33-who-presses-departments',
      '34-who-presses-people',
      '35-order-not-named',
    ];
    expect([...inSpecs, ...noBase].sort()).toEqual(
      WALKS.flatMap((walk) => walk.screens.map((screen) => screen.id)).sort(),
    );
  });

  it('runs every spec file in some project, and every project runs exactly one spec', async () => {
    // the config itself, loaded as Playwright loads it, not its text; the path is a variable so
    // this package's typecheck does not follow it into a package it has no Playwright in
    const path = new URL('../../walk/playwright.config.ts', import.meta.url).pathname;
    const config = (
      (await import(/* @vite-ignore */ path)) as {
        default: { projects: { name: string; testMatch?: string | string[] }[] };
      }
    ).default;
    const specs = specFiles();
    // a project with no testMatch runs every spec, as Playwright's default does
    const runs = (project: (typeof config.projects)[number], spec: string) =>
      project.testMatch === undefined || [project.testMatch].flat().includes(spec);

    expect(specs.length).toBeGreaterThan(0);
    // a spec that no project names runs nowhere, and the suite stays green
    for (const spec of specs) {
      expect(
        config.projects.filter((project) => runs(project, spec)).map((project) => project.name),
        `${spec}: the projects that run it`,
      ).not.toHaveLength(0);
    }
    // a project that runs two specs would write the second one's pictures into the first's folder
    for (const project of config.projects) {
      expect(
        specs.filter((spec) => runs(project, spec)),
        `${project.name}: the specs it runs`,
      ).toHaveLength(1);
    }
  });

  it('shoots every walk at the widths the report draws, the width in each image’s name', () => {
    // the widths are one declaration in `shared`: the walks' support re-exports it, never spells them
    expect(read('support.ts')).toContain("export { WIDTHS } from '@credo/shared';");
    expect(read('support.ts')).toContain('`${screen}-${language}-${width}.png`');
    for (const name of specFiles()) {
      expect(read(`specs/${name}`), name).toContain("from '../support'");
      expect(read(`specs/${name}`), name).toContain('Object.entries(WIDTHS)');
    }
  });

  it('parks the pointer and scrolls to the top before each shot, and settles on two equal shots pixel for pixel', () => {
    const support = read('support.ts');

    // the top of `shot`, in this order and nothing else between: the wait for any button loader (first,
    // since a loader still on the page is no state to park the pointer over), the wait for every image
    // on the page to have loaded (26), then the park and the scroll, so every picture is taken after all four
    expect(support).toMatch(
      /export async function shot\([^)]*\) \{\n(?: {2}\/\/[^\n]*\n)* {2}await expect\(\n {4}page\.locator\('\.mantine-Button-loader'\)\.filter\(\{ visible: true \}\),\n {4}`\$\{screen\}: a button's loader is still on the page`,\n {2}\)\.toHaveCount\(0\);\n(?: {2}\/\/[^\n]*\n)* {2}await page\.waitForFunction\(\(\) => \[\.\.\.document\.images\]\.every\(\(image\) => image\.complete\)\);\n {2}await page\.mouse\.move\(0, 0\);\n {2}await page\.evaluate\(\(\) => window\.scrollTo\(0, 0\)\);\n/,
    );
    // the raw reader decides "equal": no comparator that skips softened edges, no tolerance
    expect(support).toContain("from '@credo/scripts/pixels'");
    expect(support).toContain("if (difference.kind === 'equal') {");
    expect(support).not.toContain('toHaveScreenshot');
    expect(read('playwright.config.ts')).not.toMatch(/toHaveScreenshot|maxDiffPixels|threshold/);
    // a missing folder for the pictures names itself and who gives it
    expect(support).toContain("required('CREDO_SHOTS_DIR', 'walk/run.sh gives it the folder");
    // the browser draws every tile whole, so a picture has one state
    expect(read('playwright.config.ts')).toContain("'--disable-partial-raster'");
    // and every page is one tile, so the menu's gradient does not fall two ways from machine to machine
    for (const switchName of [
      '--default-tile-width=4096',
      '--default-tile-height=4096',
      '--max-untiled-layer-width=4096',
      '--max-untiled-layer-height=4096',
    ]) {
      expect(read('playwright.config.ts')).toContain(`'${switchName}'`);
    }
  });

  it('Each piece-2 scene’s person and cue are the ones its screen opens with in the walk spec', () => {
    const spec = read('specs/piece-2.spec.ts');
    const body = spec.slice(spec.indexOf('async function walk('));
    // each screen's steps, from the shot before it to its own: `await at('<id>'`
    const parts = body.split(/await at\('([^']+)'/);
    const openings = new Map<string, string>();
    for (let index = 1; index < parts.length; index += 2) {
      openings.set(parts[index], parts[index - 1]);
    }
    const screens = piece2Walks().flatMap((walk) => walk.screens);

    expect([...openings.keys()]).toEqual(screens.map((screen) => screen.id));
    // a screen the spec takes in the tab of the screen before it, since the fake forgets what a new
    // opening did: it opens nothing, and its scene is that screen's own, as the same person
    const continues = new Map([['office-11-history-by', 'office-2-add']]);
    for (const screen of screens) {
      const steps = openings.get(screen.id)!;
      const { as, cue } = screen.scene!;
      // equal, not only present: a screen given another person or another cue is a difference too
      const named = (key: string) =>
        [...steps.matchAll(new RegExp(`\\b${key}: '([^']+)'`, 'g'))].map((found) => found[1]);
      const before = continues.get(screen.id);
      if (before !== undefined) {
        const first = screens.find((each) => each.id === before)!.scene!;
        expect(named('as'), `${screen.id}: as`).toEqual([]);
        expect(named('cue'), `${screen.id}: cue`).toEqual([]);
        expect(steps, `${screen.id}: opens nothing`).not.toContain('await open(');
        expect([as, cue], screen.id).toEqual([first.as, first.cue]);
        expect(screen.scene!.steps!.slice(0, first.steps!.length), screen.id).toEqual(first.steps);
        continue;
      }
      expect(named('as'), `${screen.id}: as`).toEqual(as === undefined ? [] : [as]);
      expect(named('cue'), `${screen.id}: cue`).toEqual(cue === undefined ? [] : [cue]);
      // a phone that is signed out is a flag: set on both sides, or on neither
      const { out } = screen.scene!;
      expect(/\bout: true/.test(steps), `${screen.id}: out`).toBe(out === true);
    }
  });

  it('puts the passkeys walk after the operator’s: seven screens numbered 1 to 7, each a scene, the failures on the wrong path, for the operator on a PC', () => {
    const walk = WALKS[2];

    expect(walk.id).toBe('operator-passkeys');
    expect(walk.person).toBe('operator');
    expect(walk.screens.map((screen) => screen.number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(walk.screens.filter((s) => s.path === 'main').map((s) => s.id)).toEqual([
      'pk-1-join',
      'pk-2-passkeys',
      'pk-7-rename',
    ]);
    expect(walk.screens.filter((s) => s.path === 'wrong').map((s) => s.id)).toEqual([
      'pk-3-not-given',
      'pk-4-no-operator',
      'pk-5-link-dead',
      'pk-6-sign-in-ended',
    ]);
    expect(walk.screens.filter((s) => s.mock !== undefined || s.scene === undefined)).toEqual([]);
    expect(PARTS.map((part) => part.id)).toContain(walk.part);
  });

  it('C: puts the services walk after the passkeys: five screens, each a scene for the operator, the first the main path and the failures wrong', () => {
    const walk = WALKS[3];

    expect(walk.id).toBe('operator-services');
    expect(walk.person).toBe('operator');
    expect(walk.screens.map((screen) => screen.id)).toEqual([
      'sv-1-all-well',
      'sv-2-two-builds',
      'sv-3-storage-silent',
      'sv-4-bff-silent',
      'sv-5-unavailable',
    ]);
    expect(walk.screens.map((screen) => screen.path)).toEqual([
      'main',
      'wrong',
      'wrong',
      'wrong',
      'wrong',
    ]);
    expect(walk.screens.every((screen) => screen.scene !== undefined)).toBe(true);
    expect(PARTS.map((part) => part.id)).toContain(walk.part);
  });

  it('C: opens each services scene as the services spec opens it: its address, who is signed in, whether c-storage runs a newer build, and its cue', () => {
    const spec = read('specs/operator-services.spec.ts');
    const body = spec.slice(spec.indexOf('async function walk('));
    const parts = body.split(/await at\('([^']+)'/);
    const openings = new Map<string, string>();
    for (let index = 1; index < parts.length; index += 2) {
      openings.set(parts[index], parts[index - 1]);
    }

    for (const screen of WALKS[3].screens) {
      const { path, operator, drift, cue } = screen.scene!;
      const opened = [
        ...openings.get(screen.id)!.matchAll(/await open\(page, language, \{([^}]*)\}\)/gs),
      ].at(-1)![1];
      const named = (key: string) =>
        [...opened.matchAll(new RegExp(`\\b${key}: '([^']+)'`, 'g'))].map((found) => found[1]);
      expect(named('path'), `${screen.id}: path`).toEqual([path]);
      expect(named('cue'), `${screen.id}: cue`).toEqual(cue === undefined ? [] : [cue]);
      expect(/\boperator: true\b/.test(opened), `${screen.id}: operator`).toBe(operator === true);
      expect(/\bdrift: true\b/.test(opened), `${screen.id}: drift`).toBe(drift === true);
    }
  });

  it('types screen 24’s description as the piece 1 spec types it, whole', () => {
    const spec = read('specs/piece-1.spec.ts');
    const typed = /const NEW_DESCRIPTION = '([^']+)';/.exec(spec)![1];
    const screen = WALKS.flatMap((walk) => walk.screens).find((one) => one.id === '24-save-bar')!;
    const steps = screen.scene!.steps!;

    expect(steps).toEqual([{ fill: 'settings.description', text: typed }]);
  });

  it('opens each passkeys scene as the passkeys spec opens it: its address with the token in the fragment, who is signed in, and its cue', () => {
    const spec = read('specs/operator-passkeys.spec.ts');
    const body = spec.slice(spec.indexOf('async function walk('));
    const parts = body.split(/await at\('([^']+)'/);
    const openings = new Map<string, string>();
    for (let index = 1; index < parts.length; index += 2) {
      openings.set(parts[index], parts[index - 1]);
    }

    for (const screen of WALKS[2].screens) {
      const { path, operator, cue, as } = screen.scene!;
      const opened = [
        ...openings.get(screen.id)!.matchAll(/await open\(page, language, \{([^}]*)\}\)/g),
      ].at(-1)![1];
      const named = (key: string) =>
        [...opened.matchAll(new RegExp(`\\b${key}: '([^']+)'`, 'g'))].map((found) => found[1]);
      // the link's address is built from the data set's token, which the spec imports
      const address = path.startsWith('/operator/join#') ? 'JOIN_LINK' : path;
      const written = [...opened.matchAll(/\bpath: (?:'([^']+)'|(JOIN_LINK))/g)].map(
        (found) => found[1] ?? found[2],
      );
      expect(written, `${screen.id}: path`).toEqual([address]);
      expect(named('cue'), `${screen.id}: cue`).toEqual(cue === undefined ? [] : [cue]);
      expect(/\boperator: true\b/.test(opened), `${screen.id}: operator`).toBe(operator === true);
      expect(as, screen.id).toBeUndefined();
    }
  });

  it('D: puts the root password walk last: four screens, each a scene for the operator on a PC, the main path the page and the made password, the rule and the failure on the wrong path', () => {
    const walk = WALKS[12];

    expect(walk.id).toBe('operator-root-password');
    expect(walk.person).toBe('operator');
    expect(PARTS.map((part) => part.id)).toContain(walk.part);
    expect(walk.screens.map((screen) => [screen.id, screen.number, screen.path])).toEqual([
      ['rp-1-form', 1, 'main'],
      ['rp-2-rule', 2, 'wrong'],
      ['rp-3-made', 3, 'main'],
      ['rp-4-failed', 4, 'wrong'],
    ]);
    expect(walk.screens.every((screen) => screen.scene?.operator === true)).toBe(true);
    expect(walk.screens.map((screen) => screen.scene?.cue)).toEqual([
      undefined,
      undefined,
      undefined,
      'setRootPassword:503',
    ]);
    expect(WALKS.slice(0, 13)).toHaveLength(13);
  });

  it('D: opens screen 4 on the fake with the cue the scene names, and the stack’s spec stubs the same route', () => {
    const spec = read('specs/operator-root-password.spec.ts');

    expect(spec).toContain(`cue: '${WALKS[12].screens[3].scene!.cue}'`);
    expect(spec).toContain('/root-password`');
    expect(spec).toContain('status: 503');
  });

  it('puts the operators walk last: six screens numbered 1 to 6, each a scene for the operator, the list, the form, the link once, a colleague’s new link and their delete on the main path, the name taken on the wrong one', () => {
    const walk = WALKS[13];

    expect(walk.id).toBe('operator-team');
    expect(walk.person).toBe('operator');
    expect(PARTS.map((part) => part.id)).toContain(walk.part);
    expect(walk.screens.map((screen) => [screen.id, screen.number, screen.path])).toEqual([
      ['tm-1-list', 1, 'main'],
      ['tm-2-name', 2, 'main'],
      ['tm-3-added', 3, 'main'],
      ['tm-4-link', 4, 'main'],
      ['tm-5-delete', 5, 'main'],
      ['tm-6-taken', 6, 'wrong'],
    ]);
    expect(walk.screens.every((screen) => screen.scene?.operator === true)).toBe(true);
    expect(walk.screens.map((screen) => screen.scene?.path)).toEqual([
      '/operator/operators',
      '/operator/operators/new',
      '/operator/operators/new',
      '/operator/operators',
      '/operator/operators',
      '/operator/operators/new',
    ]);
    // the name taken is the invited operator's, typed in other capitals: no cue is needed
    expect(walk.screens.map((screen) => screen.scene?.cue)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(WALKS.slice(0, 14)).toHaveLength(14);
  });

  it('puts the client delete walk last: four screens, each a scene for the operator on the delete page, the page and the deleted list on the main path, the wrong code and the failure on the wrong one', () => {
    const walk = WALKS[14];

    expect(walk.id).toBe('operator-delete-client');
    expect(walk.person).toBe('operator');
    expect(PARTS.map((part) => part.id)).toContain(walk.part);
    expect(walk.screens.map((screen) => [screen.id, screen.number, screen.path])).toEqual([
      ['dc-1-page', 1, 'main'],
      ['dc-2-code', 2, 'wrong'],
      ['dc-3-failed', 3, 'wrong'],
      ['dc-4-gone', 4, 'main'],
    ]);
    expect(walk.screens.every((screen) => screen.scene?.operator === true)).toBe(true);
    expect(
      walk.screens.every((screen) => screen.scene?.path === '/operator/clients/hoa-sen/delete'),
    ).toBe(true);
    expect(walk.screens.map((screen) => screen.scene?.cue)).toEqual([
      undefined,
      undefined,
      'deleteClient:503',
      undefined,
    ]);
    expect(WALKS).toHaveLength(15);
    const spec = read('specs/operator-delete-client.spec.ts');
    expect(spec).toContain(`cue: '${walk.screens[2].scene!.cue}'`);
    expect(spec).toContain('status: 503');
  });

  it('puts piece 2’s groups A, B, C and D in four walks, sixty-five screens in all, each a scene and none from the mock', () => {
    const piece2 = piece2Walks();

    expect(piece2.map((walk) => [walk.id, walk.person, walk.part, walk.screens.length])).toEqual([
      ['admin-staff-setup', 'admin', 'setup', 2],
      ['admin-staff', 'admin', 'staff', 45],
      ['office-staff', 'office', 'staff', 12],
      ['phone-sign-in', 'driver', 'staff', 6],
    ]);
    const screens = piece2.flatMap((walk) => walk.screens);
    expect(screens).toHaveLength(65);
    expect(screens.filter((screen) => screen.mock !== undefined)).toEqual([]);
    expect(screens.filter((screen) => screen.scene === undefined)).toEqual([]);
    expect(new Set(screens.map((screen) => screen.id)).size).toBe(65);
    expect(piece2.map((walk) => walk.screens.map((screen) => screen.number))).toEqual([
      [1, 2],
      [
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
        26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 45, 44,
      ],
      // the person's own acts, screen 11, is shot right after the add, in its tab
      [1, 2, 11, 3, 4, 5, 6, 7, 8, 9, 10, 12],
      [1, 2, 3, 4, 5, 6],
    ]);
    expect(piece2[1].screens.filter((s) => s.path === 'wrong').map((s) => s.number)).toEqual([
      9, 10, 11, 16, 22, 28, 29, 36, 41,
    ]);
    expect(piece2[2].screens.filter((s) => s.path === 'wrong').map((s) => s.number)).toEqual([
      3, 4, 7,
    ]);
    expect(piece2[3].screens.filter((s) => s.path === 'wrong').map((s) => s.number)).toEqual([
      2, 5, 6,
    ]);
    expect(piece2[2].screens.filter((s) => s.navigation).map((s) => s.number)).toEqual([1, 5]);
    for (const walk of piece2) {
      expect(PEOPLE.map((person) => person.id)).toContain(walk.person);
      expect(PARTS.map((part) => part.id)).toContain(walk.part);
    }
  });

  it('puts B’s seven screens after A’s seventeen, the screens the plan names', () => {
    const [setup, staff, office] = piece2Walks().map((walk) => walk.screens.map((s) => s.id));

    expect(setup?.slice(1)).toEqual(['setup-2-fields']);
    expect(staff?.slice(11, 16)).toEqual([
      'staff-12-own-fields',
      'staff-13-photo',
      'staff-14-search',
      'staff-15-code-changed',
      'staff-16-field-refused',
    ]);
    expect(office?.slice(2, 3)).toEqual(['office-11-history-by']);
    expect(office?.slice(5, 6)).toEqual(['office-5-settings']);
  });

  it('puts C’s six screens after B’s, the screens the plan names, the phone’s walk being all C’s', () => {
    const [, staff, office, phone] = piece2Walks().map((walk) => walk.screens.map((s) => s.id));

    expect(staff?.slice(16, 18)).toEqual(['staff-17-email', 'staff-18-qr']);
    expect(office?.slice(6, 8)).toEqual(['office-6-password', 'office-7-password-wrong']);
    // the passkeys' three follow the password's two, each as the manager who holds two
    expect(office?.slice(8)).toEqual([
      'office-8-passkeys',
      'office-9-passkey-remove-asked',
      'office-10-passkey-removed',
      'office-12-profile',
    ]);
    expect(phone).toEqual([
      'phone-1-signed-in',
      'phone-2-code-used',
      'phone-3-scan',
      'phone-4-signed-in',
      'phone-5-scan-code-used',
      'phone-6-no-camera',
    ]);
    // the phone is signed out
    const scenes = new Map(WALKS.flatMap((walk) => walk.screens).map((s) => [s.id, s.scene]));
    expect(scenes.get('phone-1-signed-in')).toMatchObject({ out: true });
    expect(scenes.get('phone-2-code-used')).toMatchObject({ out: true });
    expect(scenes.get('phone-1-signed-in')?.path).toMatch(/^\/login\?client-code=demo&qr=/);
    expect(scenes.get('office-7-password-wrong')?.cue).toBe('changePassword:403');
  });

  it('puts D’s four screens after B’s, numbered 19 to 22 as the plan names them, the file without the name column on the wrong path, the switch back on as 23, the email sign-in as 24 and the passkey’s five appended as 25 to 29, and the person’s passkeys’ four as 30 to 33', () => {
    const staff = WALKS.find((walk) => walk.id === 'admin-staff')!.screens;

    expect(staff.slice(18).map((screen) => [screen.id, screen.number, screen.path])).toEqual([
      ['staff-19-import', 19, 'main'],
      ['staff-20-preview', 20, 'main'],
      ['staff-21-imported', 21, 'main'],
      ['staff-22-no-name', 22, 'wrong'],
      ['staff-23-back-on', 23, 'main'],
      ['staff-24-email-sign-in', 24, 'main'],
      ['staff-25-add-passkey', 25, 'main'],
      ['staff-26-passkey-added', 26, 'main'],
      ['staff-27-passkey-sign-in', 27, 'main'],
      ['staff-28-passkey-not-given', 28, 'wrong'],
      ['staff-29-passkey-refused', 29, 'wrong'],
      ['staff-30-no-passkey', 30, 'main'],
      ['staff-31-person-passkeys', 31, 'main'],
      ['staff-32-person-passkeys-asked', 32, 'main'],
      ['staff-33-person-passkeys-removed', 33, 'main'],
      ['staff-34-history', 34, 'main'],
      ['staff-35-no-personal', 35, 'main'],
      ['staff-36-code-taken', 36, 'wrong'],
      ['staff-37-editing', 37, 'main'],
      ['staff-38-quick-view', 38, 'main'],
      ['staff-39-row-menu', 39, 'main'],
      ['staff-40-switch-asks', 40, 'main'],
      ['staff-41-email-failed', 41, 'wrong'],
      ['staff-42-sorted', 42, 'main'],
      ['staff-43-filtered', 43, 'main'],
      ['staff-45-chip-sheet', 45, 'main'],
      ['staff-44-delete', 44, 'main'],
    ]);
    expect(staff[21].scene!.steps).toEqual([
      { attach: 'import.file', file: 'import-no-name' },
      { press: 'import.read' },
    ]);
  });

  it('names each step of a scene by words both languages’ dictionaries hold', () => {
    const words = (language: 'en' | 'vi', key: string) =>
      key
        .split('.')
        .reduce<unknown>(
          (at, part) => (at as Record<string, unknown>)?.[part],
          stepWords(language),
        );
    const keys = (step: Step) =>
      'press' in step
        ? [...(step.text ? [] : [step.press]), ...(step.within ? [step.within] : [])]
        : 'wait' in step
          ? [step.wait]
          : 'see' in step
            ? // a cell's own words (a name from the data) are in no dictionary
              step.text
              ? []
              : [step.see]
            : ['fill' in step ? step.fill : 'attach' in step ? step.attach : step.choose];
    const used = WALKS.flatMap((walk) => walk.screens)
      .flatMap((screen) => screen.scene?.steps ?? [])
      .flatMap(keys);

    expect(used.length).toBeGreaterThan(25);
    // a 'see' step carrying `text` is a cell's own words: one that is a key of either dictionary
    // (`nav.clients`) is a key given the flag by mistake, and escapes the check below. A literal
    // that merely looks like a key (`list.csv`, `binh.an`, `nav.clients2`) is not one.
    const isKey = (text: string) =>
      typeof words('en', text) === 'string' || typeof words('vi', text) === 'string';
    expect(['nav.clients', 'operator.rootCodeWrong'].map(isKey)).toEqual([true, true]);
    expect(['list.csv', 'binh.an', 'nav.clients2', 'Nav.clients', 'Bình An'].map(isKey)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    for (const step of WALKS.flatMap((walk) => walk.screens).flatMap(
      (screen) => screen.scene?.steps ?? [],
    )) {
      if ('see' in step && step.text) expect(isKey(step.see), step.see).toBe(false);
      if ('press' in step && step.text) expect(isKey(step.press), step.press).toBe(false);
    }
    for (const key of used) {
      expect(typeof words('en', key), key).toBe('string');
      expect(typeof words('vi', key), key).toBe('string');
    }
  });

  it('opens each scene as a person of the data set, by the code they hold, or as the root', () => {
    const codes = new Set(DEMO_EMPLOYEES.map((person) => person.code));
    const scenes = WALKS.flatMap((walk) => walk.screens).flatMap((s) => (s.scene ? [s.scene] : []));

    const everyScreen = WALKS.flatMap((walk) => walk.screens);
    expect(scenes).toHaveLength(everyScreen.filter((screen) => screen.mock === undefined).length);
    for (const scene of scenes) {
      if (scene.as !== undefined) expect(codes.has(scene.as), scene.as).toBe(true);
      expect(scene.path.startsWith('/'), scene.path).toBe(true);
    }
    expect(scenes.filter((scene) => scene.as !== undefined).map((scene) => scene.as)).toEqual([
      // the order seen by who is not named at its next step
      'EMP-0002',
      // the passkey's first three, as the person the root gave an email, and the fourth, who holds none
      ...Array<string>(4).fill('EMP-0002'),
      // the person's page as someone without the right to see personal information
      'EMP-0003',
      'EMP-0001',
      'EMP-0001',
      'EMP-0001',
      // what the person added did, read from their own page right after the add
      'EMP-0001',
      'EMP-0005',
      'EMP-0003',
      // the password's two, the manager's three passkey screens and her own profile
      ...Array<string>(6).fill('EMP-0001'),
      ...Array<string>(16).fill('EMP-0001'),
      // the five of a person of the warehouse, who reads and changes nothing
      ...Array<string>(5).fill('EMP-0004'),
      ...Array<string>(6).fill('EMP-0005'),
      ...Array<string>(9).fill('EMP-0001'),
    ]);
  });

  it('The walk spec’s screens equal the walks page’s list, piece 2’s and the operator’s as piece 1’s', () => {
    const shot = (name: string) =>
      [...read(`specs/${name}`).matchAll(/await at\('([^']+)'/g)].map((m) => m[1]);
    const piece2 = piece2Walks().flatMap((walk) => walk.screens.map((screen) => screen.id));

    expect(shot('piece-2.spec.ts')).toEqual(piece2);
    expect(shot('lists.spec.ts')).toEqual(WALKS[8].screens.map((screen) => screen.id));
    expect(shot('orders.spec.ts')).toEqual(WALKS[9].screens.map((screen) => screen.id));
    expect(shot('driver.spec.ts')).toEqual(WALKS[10].screens.map((screen) => screen.id));
    expect(shot('reconcile.spec.ts')).toEqual(WALKS[11].screens.map((screen) => screen.id));
    expect(shot('operator-passkeys.spec.ts')).toEqual(WALKS[2].screens.map((screen) => screen.id));
    expect(shot('operator-services.spec.ts')).toEqual(WALKS[3].screens.map((screen) => screen.id));
    expect(shot('operator-root-password.spec.ts')).toEqual(
      WALKS[12].screens.map((screen) => screen.id),
    );
    // the team spec shoots screen 6 before 5, since the delete is its last act: compared unordered
    expect(shot('operator-team.spec.ts').sort()).toEqual(
      WALKS[13].screens.map((screen) => screen.id).sort(),
    );
    expect(shot('operator-delete-client.spec.ts')).toEqual(
      WALKS[14].screens.map((screen) => screen.id),
    );
    // the operator's spec shoots screens 5 to 7 before screen 2, so its ids are compared unordered
    expect(shot('operator.spec.ts').sort()).toEqual(
      WALKS[1].screens.map((screen) => screen.id).sort(),
    );
    const config = read('playwright.config.ts');
    expect(config).toContain("name: 'fake'");
    expect(config).toContain("name: 'full'");
    expect(config).toContain("name: 'operator-fake'");
    expect(config).toContain("name: 'operator-full'");
    expect(config).toContain("name: 'passkeys-fake'");
    expect(config).toContain("name: 'passkeys-full'");
    expect(config).toContain("name: 'services-fake'");
    expect(config).toContain("name: 'services-full'");
    expect(config).toContain("name: 'root-password-fake'");
    expect(config).toContain("name: 'root-password-full'");
    expect(config).toContain("name: 'team-fake'");
    expect(config).toContain("name: 'team-full'");
    expect(config).toContain("name: 'delete-client-fake'");
    expect(config).toContain("name: 'delete-client-full'");
    // the chromium project names piece 1's spec and ignores nothing, so a new spec cannot run
    // inside piece 1's pass; no project lists an ignore at all
    expect(config).toContain("{ name: 'chromium', testMatch: 'piece-1.spec.ts' },");
    expect(config).not.toContain('testIgnore');
    expect(config).toContain("name: 'lists-fake'");
    expect(config).toContain("name: 'lists-full'");
    expect(config).toContain("testMatch: 'lists.spec.ts'");
    expect(config).toContain("name: 'orders-fake'");
    expect(config).toContain("name: 'orders-full'");
    expect(config).toContain("testMatch: 'orders.spec.ts'");
    expect(config).toContain("name: 'driver-fake'");
    expect(config).toContain("name: 'driver-full'");
    expect(config).toContain("testMatch: 'driver.spec.ts'");
    expect(config).toContain("name: 'reconcile-fake'");
    expect(config).toContain("name: 'reconcile-full'");
    expect(config).toContain("testMatch: 'reconcile.spec.ts'");
  });

  it('puts the customers and products from Excel in one walk of the admin’s set-up, twenty-three screens, each a scene and none from the mock, the file without the code column on the wrong path', () => {
    const walk = WALKS[8];

    expect(walk).toMatchObject({ id: 'admin-lists', person: 'admin', part: 'setup' });
    expect(walk.screens.map((screen) => [screen.id, screen.number, screen.path])).toEqual([
      ['lists-1-customers', 1, 'main'],
      ['lists-2-customers-import', 2, 'main'],
      ['lists-3-customers-preview', 3, 'main'],
      ['lists-4-customers-added', 4, 'main'],
      ['lists-5-no-code', 5, 'wrong'],
      ['lists-6-products', 6, 'main'],
      ['lists-7-products-preview', 7, 'main'],
      ['lists-8-products-added', 8, 'main'],
      ['lists-9-more', 9, 'main'],
      ['lists-10-customer', 10, 'main'],
      ['lists-11-customer-no-note', 11, 'main'],
      ['lists-12-product', 12, 'main'],
      ['lists-13-product-no-note', 13, 'main'],
      ['lists-14-customer-saved', 14, 'main'],
      ['lists-15-customer-conflict', 15, 'wrong'],
      ['lists-16-product-saved', 16, 'main'],
      ['lists-17-product-conflict', 17, 'wrong'],
      ['lists-18-customer-new', 18, 'main'],
      ['lists-19-code-taken', 19, 'wrong'],
      ['lists-20-product-new', 20, 'main'],
      ['lists-21-customer-added', 21, 'main'],
      ['lists-22-customers-search', 22, 'main'],
      ['lists-23-customer-delete-asked', 23, 'main'],
    ]);
    expect(walk.screens.filter((screen) => screen.scene === undefined)).toEqual([]);
    expect(walk.screens[4].scene!.steps).toEqual([
      { attach: 'import.file', file: 'customers-no-code' },
      { press: 'import.read' },
    ]);
  });

  it('Each lists screen opens in the walk spec at the address its scene names, as the root', () => {
    const spec = read('specs/lists.spec.ts');
    const parts = spec.slice(spec.indexOf('async function walk(')).split(/await at\('([^']+)'/);
    // a screen that goes on from the one before (the add after the preview) opens nothing itself
    const openings = new Map<string, string>();
    let before = '';
    for (let index = 1; index < parts.length; index += 2) {
      before += parts[index - 1];
      openings.set(parts[index], before);
    }

    for (const screen of WALKS[8].screens) {
      // a customer's or a product's page is reached from the list by the name's link: on the stack
      // the BFF mints the id, so the spec opens the list and clicks the data set's record by name
      const before = openings.get(screen.id)!;
      const opened = [...before.matchAll(/await open\(page, language, '([^']+)'(?:, '[^']+')?\)/g)];
      const customer = DEMO_CUSTOMERS.find((one) => screen.scene!.path === `/customers/${one.id}`);
      const product = DEMO_PRODUCTS.find((one) => screen.scene!.path === `/products/${one.id}`);
      const record = customer ?? product;
      if (record) {
        const noted = typeof record.extra['note'] === 'string' && record.extra['note'] !== '';
        const opener = customer ? 'openCustomer' : 'openProduct';
        const name = `${noted ? 'NOTED' : 'PLAIN'}_${customer ? 'CUSTOMER' : 'PRODUCT'}`;
        expect(
          before
            .slice(before.lastIndexOf(`await ${opener}(`))
            .startsWith(`await ${opener}(${name}.name`),
          screen.id,
        ).toBe(true);
        expect(before, screen.id).not.toContain('/customers/${');
        expect(before, screen.id).not.toContain('/products/${');
      } else {
        expect(opened.at(-1)?.[1], screen.id).toBe(screen.scene!.path);
      }
      expect(screen.scene!.as, screen.id).toBeUndefined();
      // only the two conflicts and the refused add are cued, and the spec opens each with the same cue
      expect(screen.scene!.cue, screen.id).toBe(
        {
          'lists-15-customer-conflict': 'saveCustomer:409',
          'lists-17-product-conflict': 'saveProduct:409',
          'lists-19-code-taken': 'addCustomer:409',
        }[screen.id],
      );
      if (screen.scene!.cue) expect(before, screen.id).toContain(`, '${screen.scene!.cue}');`);
    }
  });

  it('puts an order sent to a driver in one walk of the office’s orders, twenty-one screens, each a scene and none from the mock, the four failures on the wrong path', () => {
    const walk = WALKS[9];

    expect(walk).toMatchObject({ id: 'office-orders', person: 'office', part: 'orders' });
    expect(walk.screens.map((screen) => [screen.id, screen.number, screen.path])).toEqual([
      ['orders-1-list', 1, 'main'],
      ['orders-2-new', 2, 'main'],
      ['orders-3-confirm', 3, 'main'],
      ['orders-4-confirmed', 4, 'main'],
      ['orders-5-requests', 5, 'main'],
      ['orders-6-request', 6, 'main'],
      ['orders-7-cancelled', 7, 'main'],
      ['orders-8-conflict', 8, 'wrong'],
      ['orders-9-confirm-failed', 9, 'wrong'],
      ['orders-10-no-drivers', 10, 'wrong'],
      ['orders-11-fulfilled', 11, 'main'],
      ['orders-12-proof', 12, 'main'],
      ['orders-13-moved-price', 13, 'main'],
      ['orders-14-repriced', 14, 'main'],
      ['orders-15-photo-missing', 15, 'wrong'],
      ['orders-16-search', 16, 'main'],
      ['orders-17-products-read', 17, 'main'],
      ['orders-18-product-read', 18, 'main'],
      ['orders-19-order-read', 19, 'main'],
      ['orders-20-customers-refused', 20, 'wrong'],
      ['orders-21-quick-view', 21, 'main'],
    ]);
    expect(walk.screens.filter((screen) => screen.scene === undefined)).toEqual([]);
    // every screen is the office manager's, and the failures are cued or provoked as the spec does
    expect(walk.screens.map((screen) => screen.scene!.as)).toEqual([
      ...new Array<string>(16).fill('EMP-0001'),
      ...new Array<string>(5).fill('EMP-0004'),
    ]);
    expect(walk.screens.map((screen) => screen.scene!.cue)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      'saveOrder:409',
      'confirmOrder:503',
      ...new Array<undefined>(12).fill(undefined),
    ]);
    expect(walk.screens[9].scene!.noDrivers).toBe(true);
    expect(walk.screens[14].scene).toMatchObject({ photoLost: true });
    // the warehouse person's four read: a list, a page of a product, an order and an address the person may not open
    expect(walk.screens.slice(16).map((screen) => screen.scene!.path)).toEqual([
      '/products',
      `/products/${DEMO_PRODUCTS.find((one) => typeof one.extra['note'] === 'string' && one.extra['note'] !== '')!.id}`,
      expect.stringMatching(/^\/orders\/O\d{8}[0-9A-Z]{26}$/) as string,
      '/customers',
      '/orders',
    ]);
  });

  it('The driver’s walk: the phone’s eight screens, the first from the QR link with nobody signed in, the rest the data set’s driver, the failures cued as the spec cues them and on the wrong path', () => {
    const walk = WALKS[10];

    expect(walk).toMatchObject({ id: 'driver-deliveries', person: 'driver', part: 'delivery' });
    expect(walk.screens.map((screen) => [screen.id, screen.number, screen.path])).toEqual([
      ['driver-7-home', 7, 'main'],
      ['driver-1-today', 1, 'main'],
      ['driver-2-request', 2, 'main'],
      ['driver-3-camera', 3, 'main'],
      ['driver-3-photo', 3, 'main'],
      ['driver-4-delivered', 4, 'main'],
      ['driver-5-send-failed', 5, 'wrong'],
      ['driver-6-cancelled', 6, 'wrong'],
    ]);
    expect(walk.screens.filter((screen) => screen.scene === undefined)).toEqual([]);
    // the home is the QR link's landing, shot first: its scene is the first screen's
    expect(walk.screens[0].scene).toMatchObject({ out: true });
    expect(walk.screens[0].scene!.path).toContain(`qr=${DEMO_EMPLOYEES[4].id}.`);
    expect(walk.screens[1].scene).toMatchObject({ out: true });
    expect(walk.screens[1].scene!.path).toContain(`qr=${DEMO_EMPLOYEES[4].id}.`);
    expect(walk.screens.slice(2).map((screen) => screen.scene!.as)).toEqual(
      Array(6).fill('EMP-0005'),
    );
    expect(walk.screens.map((screen) => screen.scene!.cue)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      'deliver:503',
      'deliver:409',
    ]);
    // the camera opens on Delivered, at the phone's width alone and waited on until its picture is live
    expect(walk.screens[3]).toMatchObject({ id: 'driver-3-camera', device: 'phone' });
    expect(walk.screens[3].scene!.steps).toEqual([
      { press: 'myDeliveries.deliver' },
      { see: 'camera.live' },
    ]);
    // the photo is chosen as the camera's file (the scene's page is drawn wide, where Delivered opens the file chooser;
    // the browser's walk presses the shutter on a phone), then sent
    expect(walk.screens[4].scene!.steps).toEqual([
      { press: 'myDeliveries.deliver' },
      { attach: 'myDeliveries.photoField', file: 'photo' },
    ]);
    expect(walk.screens[5].scene!.steps!.at(-1)).toEqual({ press: 'myDeliveries.send' });
  });

  it('Each driver screen opens in the walk spec as its scene does: signed in by the QR link for the first, the cue the scene names for the others', () => {
    const spec = read('specs/driver.spec.ts');
    const parts = spec.slice(spec.indexOf('async function walk(')).split(/await at\('([^']+)'/);
    const before = new Map<string, string>();
    for (let index = 1; index < parts.length; index += 2)
      before.set(parts[index], parts[index - 1]);

    // the home is shot as the code lands, and the next screen goes on from that landing: a screen with no opening of its own stands on the last one
    let opened = '';
    for (const screen of WALKS[10].screens) {
      const { cue, out } = screen.scene!;
      const steps = before.get(screen.id)!;
      opened = [...steps.matchAll(/(?:opened|open)\(([^)]*)\)/g)].at(-1)?.[1] ?? opened;
      expect(opened.includes(`cue: '${cue}'`), `${screen.id}: cue`).toBe(cue !== undefined);
      expect(opened.includes('qr: true'), `${screen.id}: qr`).toBe(out === true);
    }
    expect(spec).toContain('await page.clock.setFixedTime(CLOCK);');
  });

  it('Each orders screen opens in the walk spec as its scene does: the cue, the right taken from the drivers, and the clock at the data set’s today', () => {
    const spec = read('specs/orders.spec.ts');
    const parts = spec.slice(spec.indexOf('async function walk(')).split(/await at\('([^']+)'/);
    const before = new Map<string, string>();
    for (let index = 1; index < parts.length; index += 2)
      before.set(parts[index], parts[index - 1]);

    for (const screen of WALKS[9].screens) {
      const { cue, noDrivers, photoLost } = screen.scene!;
      const steps = before.get(screen.id)!;
      const opened = [...steps.matchAll(/(?:listed|open)\(([^)]*)\)/g)].at(-1)?.[1] ?? '';
      expect(opened.includes(`cue: '${cue}'`), `${screen.id}: cue`).toBe(cue !== undefined);
      expect(opened.includes('noDrivers: true'), `${screen.id}: noDrivers`).toBe(
        noDrivers === true,
      );
      expect(opened.includes('photoLost: true'), `${screen.id}: photoLost`).toBe(
        photoLost === true,
      );
    }
    // the browser's clock is fixed before each opening, at the day the fake build and a scene take
    expect(spec).toContain('await page.clock.setFixedTime(CLOCK);');
    expect(read('support.ts')).toContain('DEMO_TODAY.split');
  });
  it('Each driver’s day settled is one walk of the office in a part of its own, the day’s end: nine screens, each a scene of the office’s manager, the two failures cued and on the wrong path, the week’s last', () => {
    const walk = WALKS[11];

    expect(walk).toMatchObject({ id: 'office-reconcile', person: 'office', part: 'day-end' });
    expect(PARTS.map((part) => part.id).at(-1)).toBe('day-end');
    expect(walk.screens.map((screen) => [screen.id, screen.number, screen.path])).toEqual([
      ['reconcile-1-requests', 1, 'main'],
      ['reconcile-2-day', 2, 'main'],
      ['reconcile-3-cash', 3, 'main'],
      ['reconcile-4-check', 4, 'main'],
      ['reconcile-5-closed', 5, 'main'],
      ['reconcile-6-yesterday', 6, 'main'],
      ['reconcile-7-moved', 7, 'wrong'],
      ['reconcile-8-failed', 8, 'wrong'],
      ['reconcile-9-week', 9, 'main'],
    ]);
    expect(walk.screens.filter((screen) => screen.scene === undefined)).toEqual([]);
    expect(walk.screens.map((screen) => screen.scene!.as)).toEqual(Array(9).fill('EMP-0001'));
    expect(walk.screens.map((screen) => screen.scene!.cue)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      'closeDay:409',
      'closeDay:503',
      undefined,
    ]);
    // the cash is typed short of what is to be collected, then the close asked, then confirmed
    expect(walk.screens[2].scene!.steps).toEqual([
      { fill: 'reconcile.cash', text: expect.stringMatching(/^\d+$/) as string },
    ]);
    expect(walk.screens[3].scene!.steps!.at(-1)).toEqual({ press: 'reconcile.close' });
    expect(walk.screens[4].scene!.steps!.at(-1)).toEqual({ press: 'reconcile.closeConfirm' });
    expect(walk.screens[5].scene!.path).toBe('/deliveries?day=2026-11-03');
    // the week: seven days to today, by the address's `day` and `to`
    expect(walk.screens[8].scene!.path).toBe('/deliveries?day=2026-10-29&to=2026-11-04');
  });

  it('Each day’s end screen opens in the walk spec as its scene does: the cue it names, and the clock at the data set’s today', () => {
    const spec = read('specs/reconcile.spec.ts');
    const parts = spec.slice(spec.indexOf('async function walk(')).split(/await at\('([^']+)'/);
    const before = new Map<string, string>();
    for (let index = 1; index < parts.length; index += 2)
      before.set(parts[index], parts[index - 1]);

    for (const screen of WALKS[11].screens) {
      const { cue } = screen.scene!;
      const steps = before.get(screen.id)!;
      const opened = [...steps.matchAll(/(?:asked|typed|open)\(([^)]*)\)/g)].at(-1)?.[1] ?? '';
      expect(opened.includes(`cue: '${cue}'`), `${screen.id}: cue`).toBe(cue !== undefined);
    }
    expect(spec).toContain('await page.clock.setFixedTime(CLOCK);');
    expect(read('support.ts')).toContain('DEMO_TODAY.split');
  });

  it('Playwright loads every walk spec in plain Node and lists the tests of every project, as the walk run does before it starts a browser', () => {
    // The specs import `@credo/ui/*` and Node, not Vite, resolves their imports: a path without its ending (`dayjs/plugin/x`) stops the load.
    const placeholders = Object.fromEntries(
      [
        'CREDO_CLIENT_CODE',
        'CREDO_ROOT_NAME',
        'CREDO_ROOT_PASSWORD',
        'CREDO_OPERATOR_NAME',
        'CREDO_OPERATOR_PASSWORD',
      ].map((name) => [name, 'x']),
    );
    const listed = spawnSync('pnpm', ['--silent', 'run', 'walk', '--list'], {
      cwd: new URL('../../walk/', import.meta.url),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 25_000,
      env: {
        ...process.env,
        ...placeholders,
        CREDO_URL: 'http://127.0.0.1:1',
        CREDO_SEED_URL: 'http://127.0.0.1:1',
        CREDO_SHOTS_DIR: '/nonexistent',
      },
    });
    expect(listed.stderr).toBe('');
    expect(listed.status).toBe(0);
    expect(listed.stdout).toMatch(/Total: \d+ tests in \d+ files/u);
    expect(listed.stdout).not.toContain('Total: 0 tests');
  }, 30_000);
});
