import { LANGUAGES } from '@credo/shared';
import { DEMO_CODE, DEMO_INVITED_NAME, DEMO_PASSKEYS, OPERATOR_NAME } from '@credo/shared/demo';
import { SCREENS } from '@credo/ui/mock';
import { DICTIONARIES } from '@credo/ui/words';
import { describe, expect, it, vi } from 'vitest';
import { DRAWN, PROOF, PROOF_SHARES, PROOF_TITLE, proves, showsKey } from './words-support';
import { resolveDrawn, WALKS } from './walks';
import { drawnSceneWords, drawnWords, readWords, wordsOf } from './words';

/** A tree of elements built from markup, as the words reader meets one. */
const dom = (markup: string) => {
  const root = document.createElement('div');
  root.innerHTML = markup;
  return root;
};

const stateOf = (screen: number, state: string) =>
  SCREENS.find((s) => s.number === screen)!.states.find((s) => s.id === state)!;

describe('a screen’s words', () => {
  it('A screen’s words are its texts, accessible names, field values, placeholders and image alternatives in reading order, with their roles', () => {
    const root = dom(`
      <h1>Title</h1>
      <p>Some   spaced
         text</p>
      <button aria-label="Close"></button>
      <label for="a">Name</label><input id="a" value="Minh" placeholder="Your name">
      <img alt="A logo" src="x"><img alt="" src="y"><img src="z">
      <textarea aria-label="Notes"></textarea>
      <input aria-label="Tick" type="checkbox" checked>
      <input aria-label="Not ticked" type="checkbox">
      <input aria-label="Logo file" type="file">
      <input type="hidden" value="secret">
      <select aria-label="Pick"><option value="v" selected>Vee</option></select>`);

    expect(wordsOf(root)).toEqual([
      'heading: Title',
      'text: Some spaced text',
      'button: Close',
      'text: Name',
      'textbox "Name" = "Minh" placeholder "Your name"',
      'img: A logo',
      'textbox "Notes"',
      'checkbox "Tick" checked',
      'checkbox "Not ticked" unchecked',
      'input "Logo file"',
      'combobox "Pick" = "v"',
      'option: Vee',
    ]);
  });

  it('names a button once, by its text, and by its label only when the label says something else', () => {
    const root = dom(`<button>Save</button><button aria-label="Save">Go</button>`);

    expect(wordsOf(root)).toEqual(['button: Save', 'button: Save', 'button: Go']);
  });

  it('puts a text in the nearest role it sits in', () => {
    const root = dom(`<div role="alert"><div><span>Failed</span></div></div><span>Loose</span>`);

    expect(wordsOf(root)).toEqual(['alert: Failed', 'text: Loose']);
  });

  it('leaves out scripts, styles and anything that is not an element or a text', () => {
    const root = dom(`<script>var a = 1</script><style>p{}</style><!-- a note --><p>Kept</p>`);

    expect(wordsOf(root)).toEqual(['text: Kept']);
  });

  it('leaves out the menu’s navigation unless the walk marks the screen as about it', () => {
    const root = dom(`<nav aria-label="Menu"><a href="/s">Settings</a></nav><main>Page</main>`);

    expect(wordsOf(root)).toEqual(['main: Page']);
    expect(wordsOf(root, { navigation: true })).toEqual([
      'navigation: Menu',
      'link: Settings',
      'main: Page',
    ]);
  });
});

describe('the app’s own screens, drawn', () => {
  it('reads what a drawn screen says in each language, never a key', () => {
    const state = stateOf(3, 'save-failed');
    const [vi, en] = LANGUAGES.map((language) => drawnWords(state.screen, state.colour, language));

    expect(en).toContain(`alert: ${DICTIONARIES.en.settings.saveFailed}`);
    expect(en).toContain('textbox "Company name" = "Minh Phát Sài Gòn"');
    expect(vi).toContain(`heading: ${DICTIONARIES.vi.settings.group.branding.name}`);
    expect(vi).not.toEqual(en);
    expect([...vi, ...en].filter(showsKey)).toEqual([]);
  });

  it('gives the same words each time a screen is drawn', () => {
    for (const screen of SCREENS) {
      for (const state of screen.states) {
        for (const language of LANGUAGES) {
          expect(
            drawnWords(state.screen, state.colour, language),
            `${screen.number} ${state.id}`,
          ).toEqual(drawnWords(state.screen, state.colour, language));
        }
      }
    }
  });

  it('A change of look alone asks nothing: another brand colour reads the same words', () => {
    const state = stateOf(3, 'filled');

    expect(drawnWords(state.screen, '#b4532a', 'en')).toEqual(
      drawnWords(state.screen, state.colour, 'en'),
    );
  });

  it('leaves the menu of pages out of a screen’s words, and keeps it when the screen is about it', () => {
    const state = stateOf(3, 'filled');

    // the page's own back link is named like the menu's Settings, so another menu item stands for the menu
    const menuItem = `link: ${DICTIONARIES.en.nav.staff}`;
    expect(drawnWords(state.screen, state.colour, 'en')).not.toContain(menuItem);
    expect(drawnWords(state.screen, state.colour, 'en', { navigation: true })).toContain(menuItem);
  });

  it('draws the open language menu of screen 5, which screen 3 lacks', () => {
    const open = drawnWords(stateOf(5, 'filled').screen, '#2f7d6d', 'en');
    const closed = drawnWords(stateOf(3, 'filled').screen, '#2f7d6d', 'en');

    expect(open).toContain('menuitem: Tiếng Việt');
    expect(closed).not.toContain('menuitem: Tiếng Việt');
  });

  it('leaves nothing drawn behind', () => {
    const before = document.body.childElementCount;
    drawnWords(stateOf(1, 'empty').screen, '#2f7d6d', 'en');

    expect(document.body.childElementCount).toBe(before);
  });
});

/** What each passkeys screen must say, in either language: the line that makes it that screen. */
const PASSKEY_PROOF: Record<string, (w: (typeof DICTIONARIES)['en']) => string[]> = {
  'operator-passkeys:pk-1-join': (w) => [
    `text: ${w.passkey.joinFor.replace('{{name}}', DEMO_INVITED_NAME)}`,
    `text: ${w.passkey.joinMadeBy.replace('{{name}}', OPERATOR_NAME)}`,
    `button: ${w.passkey.makeButton}`,
  ],
  'operator-passkeys:pk-2-passkeys': (w) => [
    `heading: ${w.passkey.title}`,
    `button: ${w.passkey.add}`,
  ],
  'operator-passkeys:pk-7-rename': (w) => [
    `heading: ${w.passkey.renameTitle}`,
    `textbox ${JSON.stringify(w.passkey.renameLabel)} = ${JSON.stringify(DEMO_PASSKEYS[0].name)}`,
    `button: ${w.parts.save}`,
  ],
  'operator-passkeys:pk-3-not-given': (w) => [
    `alert: ${w.passkey.notGiven}`,
    `button: ${w.passkey.signInButton}`,
  ],
  'operator-passkeys:pk-4-no-operator': (w) => [`alert: ${w.passkey.refused}`],
  'operator-passkeys:pk-5-link-dead': (w) => [`alert: ${w.passkey.dead}`],
  'operator-passkeys:pk-6-sign-in-ended': (w) => [
    `dialog: ${w.passkey.endedTitle}`,
    `form: ${w.passkey.endedText}`,
    `button: ${w.passkey.endedButton}`,
  ],
};

describe('the passkeys walk, drawn', () => {
  it('Each passkeys screen is drawn as a fake scene saying what its question asks about, in both languages, never a key', async () => {
    const drawn = resolveDrawn(WALKS.slice(2, 3), SCREENS);
    expect([...drawn.keys()].sort()).toEqual(Object.keys(PASSKEY_PROOF).sort());

    for (const [key, what] of drawn) {
      for (const language of LANGUAGES) {
        const words = await readWords(what, language, false);
        for (const line of PASSKEY_PROOF[key](DICTIONARIES[language])) {
          expect(words, `${key} ${language}`).toContain(line);
        }
        expect(words.filter(showsKey), key).toEqual([]);
      }
    }
  });

  it('The ended sign-in keeps what was typed beneath the prompt', async () => {
    const drawn = resolveDrawn(WALKS.slice(2, 3), SCREENS);
    const words = await readWords(drawn.get('operator-passkeys:pk-6-sign-in-ended')!, 'en', false);

    expect(words.some((line) => line.endsWith('/login?client-code=minh-phat'))).toBe(true);
    expect(words).toEqual(
      expect.arrayContaining([
        'textbox "Company name" = "Minh Phát"',
        'textbox "Sign-in phone number" = "0909123456"',
        'textbox "Company admin\'s full name" = "Nguyễn Thị Hoa"',
      ]),
    );
  });
});

/** What each services screen must say, in either language: the line that makes it that screen. */
const SERVICES_PROOF: Record<string, (w: (typeof DICTIONARIES)['en']) => string[]> = {
  'operator-services:sv-1-all-well': (w) => [`status: ${w.services.oneBuild}`],
  'operator-services:sv-2-two-builds': (w) => [`alert: ${w.services.twoBuilds}`],
  'operator-services:sv-3-storage-silent': (w) => [`alert: ${w.services.storageDown}`],
  'operator-services:sv-4-bff-silent': (w) => [`alert: ${w.services.bffDown}`],
  'operator-services:sv-5-unavailable': (w) => [`alert: ${w.operator.unavailableStorage}`],
};

describe('the services walk, drawn', () => {
  it('C: Each services screen is drawn as a fake scene saying what its question asks about, in both languages, never a key', async () => {
    const drawn = resolveDrawn(WALKS.slice(3, 4), SCREENS);
    expect([...drawn.keys()].sort()).toEqual(Object.keys(SERVICES_PROOF).sort());

    for (const [key, what] of drawn) {
      for (const language of LANGUAGES) {
        const words = await readWords(what, language, false);
        for (const line of SERVICES_PROOF[key](DICTIONARIES[language])) {
          expect(words, `${key} ${language}`).toContain(line);
        }
        expect(words.filter(showsKey), key).toEqual([]);
      }
    }
  });
});

/** What each root password screen must say, in either language: the line that makes it that screen. */
const ROOT_PROOF: Record<string, (w: (typeof DICTIONARIES)['en']) => string[]> = {
  'operator-root-password:rp-1-form': (w) => [
    `heading: ${w.operator.rootPassword}`,
    `textbox "${w.operator.rootCodeLabel}" = "${DEMO_CODE}"`,
  ],
  'operator-root-password:rp-2-rule': (w) => [`form: ${w.person.passwordInvalid}`],
  'operator-root-password:rp-3-made': (w) => [`heading: ${w.operator.rootMadeTitle}`],
  'operator-root-password:rp-4-failed': (w) => [`alert: ${w.operator.rootFailed}`],
};

describe('the root password walk, drawn', () => {
  it('D: Each root password screen is drawn as a fake scene saying what its question asks about, in both languages, never a key', async () => {
    const drawn = resolveDrawn(WALKS.slice(12, 13), SCREENS);
    expect([...drawn.keys()].sort()).toEqual(Object.keys(ROOT_PROOF).sort());

    for (const [key, what] of drawn) {
      for (const language of LANGUAGES) {
        const words = await readWords(what, language, false);
        for (const line of ROOT_PROOF[key](DICTIONARIES[language])) {
          expect(words, `${key} ${language}`).toContain(line);
        }
        expect(words.filter(showsKey), key).toEqual([]);
      }
    }
  });
});

/** What each operators screen must say, in either language: the line that makes it that screen. */
const TEAM_PROOF: Record<string, (w: (typeof DICTIONARIES)['en']) => string[]> = {
  'operator-team:tm-1-list': (w) => [`heading: ${w.nav.operators}`, `link: ${w.team.add}`],
  'operator-team:tm-2-name': (w) => [
    `heading: ${w.team.newTitle}`,
    `textbox "${w.team.nameLabel}" = "Thu Hà"`,
  ],
  'operator-team:tm-3-added': (w) => [`heading: ${w.team.addedTitle}`],
  'operator-team:tm-4-link': (w) => [`heading: ${w.team.linkMadeTitle}`],
  'operator-team:tm-5-delete': (w) => [
    `heading: ${w.team.deleteTitle.replace('{{name}}', DEMO_INVITED_NAME)}`,
    `button: ${w.team.deleteMake}`,
  ],
  'operator-team:tm-6-taken': (w) => [`form: ${w.team.taken}`],
};

/** What each client delete screen must say, in either language: the line that makes it that screen. */
const DELETE_PROOF: Record<string, (w: (typeof DICTIONARIES)['en']) => string[]> = {
  'operator-delete-client:dc-1-page': (w) => [
    `heading: ${w.operator.deleteCompany}`,
    `button: ${w.operator.deleteClientMake}`,
  ],
  'operator-delete-client:dc-2-code': (w) => [
    `textbox "${w.operator.deleteClientCodeLabel}" = "binh-an"`,
  ],
  'operator-delete-client:dc-3-failed': (w) => [`alert: ${w.operator.deleteClientFailed}`],
  'operator-delete-client:dc-4-gone': (w) => [`heading: ${w.nav.clients}`, `button: Bình An`],
};

describe('the client delete walk, drawn', () => {
  it('Each client delete screen is drawn as a fake scene saying what its question asks about, in both languages, never a key', async () => {
    const drawn = resolveDrawn(WALKS.slice(14, 15), SCREENS);
    expect([...drawn.keys()].sort()).toEqual(Object.keys(DELETE_PROOF).sort());

    for (const [key, what] of drawn) {
      for (const language of LANGUAGES) {
        const words = await readWords(what, language, false);
        for (const line of DELETE_PROOF[key](DICTIONARIES[language])) {
          expect(words, `${key} ${language}`).toContain(line);
        }
        expect(words.filter(showsKey), key).toEqual([]);
      }
    }
  });
});

describe('the operators walk, drawn', () => {
  it('Each operators screen is drawn as a fake scene saying what its question asks about, in both languages, never a key', async () => {
    const drawn = resolveDrawn(WALKS.slice(13, 14), SCREENS);
    expect([...drawn.keys()].sort()).toEqual(Object.keys(TEAM_PROOF).sort());

    for (const [key, what] of drawn) {
      for (const language of LANGUAGES) {
        const words = await readWords(what, language, false);
        for (const line of TEAM_PROOF[key](DICTIONARIES[language])) {
          expect(words, `${key} ${language}`).toContain(line);
        }
        expect(words.filter(showsKey), key).toEqual([]);
      }
    }
  });
});

/** What each of the statuses' and own fields' scenes must say, in either language: the line that makes it that screen. */
const SETTINGS_PROOF: Record<string, (w: (typeof DICTIONARIES)['en']) => string[]> = {
  'admin-setup:28-settings-flow': (w) => [
    `heading: ${w.settings.group.flow.name}`,
    `heading: ${w.flow.kind.order}`,
  ],
  'admin-setup:29-settings-customers': (w) => [
    `heading: ${w.settings.group.customers.name}`,
    `heading: ${w.lists.ownTitle}`,
  ],
  'operator-setup:op-34-client-flow': (w) => [
    `heading: ${w.settings.group.flow.name}`,
    `heading: ${w.flow.kind.order}`,
  ],
  'operator-setup:op-35-client-customer-setup': (w) => [
    `heading: ${w.settings.group.customers.name}`,
    `heading: ${w.lists.ownTitle}`,
  ],
  'operator-setup:op-36-client-order-setup': (w) => [
    `heading: ${w.settings.group.orders.name}`,
    `heading: ${w.documents.ordersTitle}`,
  ],
  'operator-setup:op-37-client-delivery-setup': (w) => [
    `heading: ${w.settings.group.deliveries.name}`,
    `heading: ${w.drivers.title}`,
  ],
};

describe('the statuses and own fields, drawn', () => {
  it('Each of them is drawn as a fake scene saying what its question asks about, in both languages, never a key', async () => {
    const drawn = resolveDrawn(WALKS.slice(0, 2), SCREENS);

    for (const [key, proof] of Object.entries(SETTINGS_PROOF)) {
      for (const language of LANGUAGES) {
        const words = await readWords(drawn.get(key)!, language, false);
        for (const line of proof(DICTIONARIES[language])) {
          expect(words, `${key} ${language}`).toContain(line);
        }
        expect(words.filter(showsKey), key).toEqual([]);
      }
    }
  }, 120_000);
});

describe('the app’s own scenes, drawn', () => {
  // One test a screen: the cost of a screen is its own, so a walk added never moves another test
  // toward its budget, and a red names the screen.

  it('The piece-2 walks hold exactly the screens the proofs below name', () => {
    expect([...DRAWN.keys()].sort()).toEqual(Object.keys(PROOF).sort());
  });

  it('The three shares of the proofs together are every screen of the piece-2 walks, each once', () => {
    const together = PROOF_SHARES.flat();
    expect(new Set(together).size).toBe(together.length);
    expect(together.sort()).toEqual([...DRAWN.keys()].sort());
  });

  it.each(PROOF_SHARES[0])(PROOF_TITLE, async (key) => {
    await proves(key);
  });

  it('a step that finds nothing stops the build, naming the walk, the screen and the step', async () => {
    const lacking = {
      id: 'x-1-nothing',
      walk: 'a-walk',
      scene: { path: '/staff', steps: [{ press: 'staff.emptyTitle' }] },
    };
    await expect(
      drawnSceneWords(lacking, 'en', { limits: { findFor: 100, stillFor: 10, stillAtMost: 50 } }),
    ).rejects.toThrow(
      `walk a-walk, screen x-1-nothing: step 1 ({"press":"staff.emptyTitle"}): found no button, link or choice named “${DICTIONARIES.en.staff.emptyTitle}”`,
    );
  });

  it('a scene that runs out of its deadline names the step it is stuck at', async () => {
    const stuck = {
      id: 'x-2-stuck',
      walk: 'a-walk',
      scene: { path: '/staff', steps: [{ press: 'staff.emptyTitle' }] },
    };
    // The deadline must fall after step 1 begins, which waits on the page's first draw: how long that
    // takes is this machine's, so it is measured here, by a scene whose step fails the moment it begins.
    const asked = Date.now();
    await expect(
      drawnSceneWords(stuck, 'en', { limits: { findFor: 0, stillFor: 10, stillAtMost: 50 } }),
    ).rejects.toThrow('step 1');
    const boot = Date.now() - asked;
    // the step then looks for longer than the deadline, which is twice that first draw and 300 ms
    // more: the page never shows the button, so the deadline is the only way out
    const endsIn = 2 * boot + 300;
    await expect(
      drawnSceneWords(stuck, 'en', {
        endsIn,
        limits: { findFor: endsIn + 5000, stillFor: 10, stillAtMost: 50 },
      }),
    ).rejects.toThrow(
      `walk a-walk, screen x-2-stuck: the scene did not end in ${endsIn} ms, stuck at step 1 ({"press":"staff.emptyTitle"})`,
    );
  }, 30_000);

  it('gives the same words each time a scene is drawn, and leaves nothing drawn behind', async () => {
    const before = document.body.childElementCount;
    const drawn = { id: 's', walk: 'w', scene: { path: '/staff', as: 'EMP-0001' } };

    const first = await drawnSceneWords(drawn, 'en');
    const second = await drawnSceneWords(drawn, 'en');

    expect(first).toEqual(second);
    expect(document.body.childElementCount).toBe(before);
  });

  it('keeps the menu of pages out of a scene’s words unless the screen is about it', async () => {
    const drawn = { id: 's', walk: 'w', scene: { path: '/staff', as: 'EMP-0001' } };

    expect(await drawnSceneWords(drawn, 'en')).not.toContain('link: Staff');
    expect(await drawnSceneWords(drawn, 'en', { navigation: true })).toContain('link: Staff');
  });

  it('stops a build whose scene never ends, naming it and saying it never began its first step, and not one that crashes the app', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    // React reports the app's crash to the window, which would stop the test run
    const swallow = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener('error', swallow);
    // `EMP-9999` is no one of the data set: the scene's parts cannot be made, and nothing draws
    const crashing = { id: 'x-2-crash', walk: 'a-walk', scene: { path: '/staff', as: 'EMP-9999' } };

    await expect(drawnSceneWords(crashing, 'en', { endsIn: 200 })).rejects.toThrow(
      'walk a-walk, screen x-2-crash: the scene did not end in 200 ms, before its first step',
    );
    window.removeEventListener('error', swallow);
    error.mockRestore();
  });

  it('reads a mock’s state as before, through the one reader the page and the answers use', async () => {
    const state = stateOf(3, 'save-failed');

    expect(await readWords(state, 'en', false)).toEqual(
      drawnWords(state.screen, state.colour, 'en'),
    );
  });
});

describe('the operator’s walk, the company it made as its owner meets it', () => {
  const MADE = [
    'op-30-first-setup',
    'op-31-first-setup-filled',
    'op-32-first-setup-done',
    'op-33-staff-names',
  ];
  const read = async (id: string, language: 'en' | 'vi') => {
    const drawn = resolveDrawn(WALKS.slice(1, 2), SCREENS);
    return await readWords(drawn.get(`operator-setup:${id}`)!, language, false);
  };

  it('Each of the four is drawn in Vietnamese in both passes, never a key, each saying what its question asks about', async () => {
    const words = DICTIONARIES.vi;
    const proof: Record<string, string[]> = {
      'op-30-first-setup': [`heading: ${words.firstSetup.title}`],
      'op-31-first-setup-filled': [
        'textbox "Chữ đầu" = "USR-"',
        words.firstSetup.exampleYou.replace('{{code}}', 'USR-0001'),
      ],
      'op-32-first-setup-done': [words.firstSetup.madeNext],
      'op-33-staff-names': ['textbox "Tên của NV-002" = "Trần Văn Hùng"'],
    };

    for (const id of MADE) {
      const [vi, en] = [await read(id, 'vi'), await read(id, 'en')];
      expect(en, id).toEqual(vi);
      expect(vi.filter(showsKey), id).toEqual([]);
      for (const line of proof[id])
        expect(
          vi.some((one) => one.includes(line)),
          `${id}: ${line}`,
        ).toBe(true);
    }
  }, 120_000);
});
