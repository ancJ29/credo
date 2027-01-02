import { passkeyCalls, staffCalls } from '../tests/unused';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { atWidth } from '../tests/width';
import { drawApp } from '../tests/render';
import { type Api, ApiError } from './api';
import { App } from './App';
import { PasskeyNotGiven } from './passkeys';
import { createDeviceStore } from './device';
import { CREDO_DRAWN } from './brand';
import { DICTIONARIES, LANGUAGE_NAMES } from './i18n';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
const wordsVi = DICTIONARIES.vi;
/** A label that carries a star is found by its word inside it, as the dictionary spells it. */
const labelled = (word: string) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

const made = {
  link: '/login?client-code=minh-phat',
  rootName: 'root',
  password: 'q7Hn4VdM2xKp9sRw',
};

const english = { 'credo.language': 'en' };

const CLIENTS = [
  {
    code: 'binh-an',
    name: 'Bình An',
    madeAt: Date.UTC(2026, 9, 21, 12),
    link: '/login?client-code=binh-an',
  },
  { code: 'old-one', name: 'Old One', madeAt: null, link: '/login?client-code=old-one' },
];

const memory = (initial: Record<string, string> = {}) => {
  const kept = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

const credential = {
  id: 'k',
  rawId: 'k',
  type: 'public-key' as const,
  response: {},
  clientExtensionResults: {},
};
const ONE = { id: 'o1', name: 'operator' };

/** The app at the operator's address, on a device that may hold the operator's handle. */
function setup(
  overrides: Partial<Api> = {},
  kept: Record<string, string> = english,
  path = '/operator',
  passkeys = { register: vi.fn(), authenticate: vi.fn(() => Promise.resolve(credential)) },
  pageIsOld?: () => Promise<boolean>,
  outside?: { walks?: string; docs?: string },
) {
  const device = createDeviceStore(memory(kept));
  const api = {
    getConfig: vi.fn(() => Promise.reject(new ApiError(404))),
    me: vi.fn(() => Promise.reject(new ApiError(401))),
    signIn: vi.fn(() => Promise.reject(new ApiError(401))),
    signOut: vi.fn(() => Promise.resolve()),
    saveConfig: vi.fn(() => Promise.reject(new ApiError(401))),
    ...passkeyCalls,
    operatorPasskeyOptions: vi.fn(() =>
      Promise.resolve({ options: { challenge: 'c' }, token: 't.s' }),
    ),
    operatorPasskeySignIn: vi.fn(() =>
      Promise.resolve({ authId: 'd.op', expiresAt: 1, operator: ONE }),
    ),
    operatorSignOut: vi.fn(() => Promise.resolve()),
    operatorMe: vi.fn(() => Promise.resolve({ operator: ONE })),
    makeClient: vi.fn(() => Promise.resolve({ kind: 'made' as const, client: made })),
    listOperators: vi.fn(() => Promise.resolve([])),
    listSignUps: vi.fn(() => Promise.resolve([])),
    addOperator: vi.fn(() => Promise.resolve({ kind: 'taken' as const })),
    newOperatorLink: vi.fn(() => Promise.resolve({ link: '/operator/join#x' })),
    deleteOperator: vi.fn(() => Promise.resolve()),
    deleteClient: vi.fn(() => Promise.resolve({ left: 0 })),
    moveClient: vi.fn(() => Promise.reject(new ApiError(null))),
    setRootPassword: vi.fn(() => Promise.resolve({ made: null })),
    getStaffSwitches: vi.fn(() => Promise.reject(new ApiError(null))),
    setStaffSwitches: vi.fn(() => Promise.reject(new ApiError(null))),
    getClientSignInMethods: vi.fn(() => Promise.reject(new ApiError(null))),
    setClientSignInMethods: vi.fn(() => Promise.reject(new ApiError(null))),
    getSettingsShown: vi.fn(() => Promise.reject(new ApiError(null))),
    setSettingsShown: vi.fn(() => Promise.reject(new ApiError(null))),
    getFlow: vi.fn(() => Promise.reject(new ApiError(null))),
    getStock: vi.fn(() => Promise.reject(new ApiError(null))),
    countStock: vi.fn(() => Promise.reject(new ApiError(null))),
    receiveStock: vi.fn(() => Promise.reject(new ApiError(null))),
    setFlow: vi.fn(() => Promise.reject(new ApiError(null))),
    getClientPresses: vi.fn(() => Promise.reject(new ApiError(null))),
    setClientPresses: vi.fn(() => Promise.reject(new ApiError(null))),
    getFlowSetup: vi.fn(() => Promise.reject(new ApiError(null))),
    reopenOrder: vi.fn(() => Promise.reject(new ApiError(null))),
    markOrderUrgent: vi.fn(() => Promise.reject(new ApiError(null))),
    addOrderMemo: vi.fn(() => Promise.reject(new ApiError(null))),
    deleteOrderMemo: vi.fn(() => Promise.reject(new ApiError(null))),
    recordPayment: vi.fn(() => Promise.reject(new ApiError(null))),
    cancelPayment: vi.fn(() => Promise.reject(new ApiError(null))),
    sendOrderOutside: vi.fn(() => Promise.reject(new ApiError(null))),
    outsideDelivered: vi.fn(() => Promise.reject(new ApiError(null))),
    mendCarrier: vi.fn(() => Promise.reject(new ApiError(null))),
    markDelivered: vi.fn(() => Promise.reject(new ApiError(null))),
    saveFlowSetup: vi.fn(() => Promise.reject(new ApiError(null))),
    askOrderPhotoAddress: vi.fn(() => Promise.reject(new ApiError(null))),
    orderPhotoSent: vi.fn(() => Promise.reject(new ApiError(null))),
    getOrderPhotos: vi.fn(() => Promise.reject(new ApiError(null))),
    getNotePhotos: vi.fn(() => Promise.reject(new ApiError(null))),
    getPresses: vi.fn(() => Promise.reject(new ApiError(null))),
    savePresses: vi.fn(() => Promise.reject(new ApiError(null))),
    getClientSettings: vi.fn(() => Promise.reject(new ApiError(null))),
    setClientSettings: vi.fn(() => Promise.reject(new ApiError(null))),
    setClientPicture: vi.fn(() => Promise.reject(new ApiError(null))),
    copyClientPicture: vi.fn(() => Promise.reject(new ApiError(null))),
    getClientStaffSetup: vi.fn(() => Promise.reject(new ApiError(null))),
    setClientStaffSetup: vi.fn(() => Promise.reject(new ApiError(null))),
    getClientCustomerSetup: vi.fn(() => Promise.reject(new ApiError(null))),
    setClientCustomerSetup: vi.fn(() => Promise.reject(new ApiError(null))),
    getClientProductSetup: vi.fn(() => Promise.reject(new ApiError(null))),
    setClientProductSetup: vi.fn(() => Promise.reject(new ApiError(null))),
    getClientDocumentSetup: vi.fn(() => Promise.reject(new ApiError(null))),
    setClientDocumentSetup: vi.fn(() => Promise.reject(new ApiError(null))),
    getClientDocumentFields: vi.fn(() => Promise.reject(new ApiError(null))),
    setClientDocumentFields: vi.fn(() => Promise.reject(new ApiError(null))),
    ...staffCalls,
    listClients: vi.fn(() => Promise.resolve(CLIENTS)),
    getTrackedShop: vi.fn(() => Promise.reject(new ApiError(null))),
    getTracked: vi.fn(() => Promise.reject(new ApiError(null))),
    giveTrackingLink: vi.fn(() => Promise.reject(new ApiError(null))),
    removeTrackingLink: vi.fn(() => Promise.reject(new ApiError(null))),
    operatorServices: vi.fn(() => Promise.reject(new ApiError(null))),
    operatorBoxes: vi.fn(() => Promise.reject(new ApiError(null))),
    companiesOfPhone: vi.fn(() => Promise.resolve({ companies: [], whole: true })),
    ...overrides,
  } satisfies Api;
  const drawn = drawApp(
    <App
      api={api}
      device={device}
      passkeys={passkeys}
      build="dev"
      test
      pageIsOld={pageIsOld}
      outside={outside}
    />,
    path,
  );
  return { api, device, passkeys, ...drawn };
}

const signedIn = { ...english, 'credo.operator': 'd.op' };

const side = () => within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]);

async function signInAsOperator() {
  await userEvent.click(await screen.findByRole('button', { name: words.passkey.signInButton }));
}

const box = (word: string) => screen.getByLabelText<HTMLInputElement>(labelled(word));
/** The three boxes a company needs; its code is made from the name. */
async function fillAClient(name = 'Minh Phát') {
  await userEvent.click(await screen.findByRole('link', { name: words.operator.add }));
  await user.type(await screen.findByLabelText(labelled(words.operator.companyName)), name);
  await user.type(box(words.operator.ownerPhone), '0903123456');
  await user.type(box(words.operator.ownerName), 'Nguyễn Thị Hoa');
}
const make = () => userEvent.click(screen.getByRole('button', { name: words.operator.make }));
async function makeAClient() {
  await fillAClient();
  await make();
}
/** The code typed by hand, over the one made from the name. */
async function typeCode(code: string) {
  await userEvent.click(screen.getByRole('button', { name: words.operator.codeEdit }));
  await user.clear(box(words.operator.code));
  await user.type(box(words.operator.code), code);
}
/** What the make is sent: the code, the name, the owner, no box, no file, the owner's phone. */
const SENT = [
  'minh-phat',
  'Minh Phát',
  'Nguyễn Thị Hoa',
  undefined,
  undefined,
  '0903123456',
] as const;
/** The window of the message for the owner of the company just made. */
const madeWindow = () =>
  screen.findByRole('dialog', {
    name: new RegExp(words.operator.madeTitle.replace('{{name}}', 'Minh Phát')),
  });
const address = () =>
  screen.getByText(`${window.location.origin}/login?client-code=minh-phat`).textContent;

describe('the operator’s page', () => {
  it('opens at /operator, in credo’s name and colour, and asks no company anything', async () => {
    const { api } = setup();

    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Credo');
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(words.operator.signIn);
    expect(
      getComputedStyle(document.documentElement).getPropertyValue('--mantine-color-brand-7'),
    ).toBe('#3e618c');
    expect(document.querySelector('[aria-hidden="true"] b')).toBeNull();
    expect(document.title).not.toBe('Minh Phát');
    // 13: the console draws no company's icon, manifest or bar colour
    for (const selector of [
      'link[rel="manifest"]',
      'link[rel="icon"]',
      'link[rel="apple-touch-icon"]',
      'meta[name="theme-color"]',
    ])
      expect(document.head.querySelector(selector), selector).toBeNull();
    expect(api.getConfig).not.toHaveBeenCalled();
    expect(api.operatorMe).not.toHaveBeenCalled();
  });

  it('opens at every address under /operator, and nowhere else', async () => {
    setup({}, english, '/operator/clients');
    expect((await screen.findByRole('heading', { level: 2 })).textContent).toBe(
      words.operator.signIn,
    );
  });

  it('The operator signs in with a passkey alone, no name and no password typed, and lands on the dashboard: the clients list, the five sections and who is signed in', async () => {
    const { api, device, passkeys } = setup();
    expect(await screen.findByRole('button', { name: words.passkey.signInButton })).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByLabelText(labelled(words.auth.password))).toBeNull();
    await signInAsOperator();

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.clients })).toBeTruthy();
    expect(await screen.findByText('Bình An')).toBeTruthy();
    expect(screen.getByText(words.operator.badge)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'operator' })).toBeTruthy();
    expect(
      within(screen.getAllByRole('navigation', { name: words.nav.menu })[0]).getAllByRole('link'),
    ).toHaveLength(5);
    expect(api.operatorPasskeyOptions).toHaveBeenCalledOnce();
    expect(passkeys.authenticate).toHaveBeenCalledExactlyOnceWith({ challenge: 'c' });
    expect(api.operatorPasskeySignIn).toHaveBeenCalledExactlyOnceWith({
      token: 't.s',
      response: credential,
    });
    expect(device.operatorAuthId()).toBe('d.op');
    expect(device.authId()).toBeNull();
  });

  it('A passkey not given says so, one that opens nothing here says so without saying why, and a service that fails says it is unavailable, never "no passkey"', async () => {
    const operatorPasskeySignIn = vi
      .fn<Api['operatorPasskeySignIn']>()
      .mockRejectedValueOnce(new ApiError(401))
      .mockRejectedValueOnce(new ApiError(503, true));
    const { passkeys } = setup({ operatorPasskeySignIn });
    passkeys.authenticate.mockRejectedValueOnce(new PasskeyNotGiven());

    await signInAsOperator();
    expect((await screen.findByRole('alert')).textContent).toBe(DICTIONARIES.en.passkey.notGiven);

    await signInAsOperator();
    expect(await screen.findByText(DICTIONARIES.en.passkey.refused)).toBeTruthy();

    await signInAsOperator();
    expect((await screen.findByRole('alert')).textContent).toContain(
      DICTIONARIES.en.operator.unavailableStorage,
    );
    expect(screen.queryByText(DICTIONARIES.en.passkey.refused)).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: DICTIONARIES.en.common.retry }));
    expect(await screen.findByRole('button', { name: words.passkey.signInButton })).toBeTruthy();
  });

  it('A passkey that fails in the device for any cause but "not given" says the service is unavailable', async () => {
    const { passkeys } = setup();
    passkeys.authenticate.mockRejectedValueOnce(new Error('the library failed'));

    await signInAsOperator();

    expect((await screen.findByRole('alert')).textContent).toContain(
      DICTIONARIES.en.common.unavailable,
    );
  });

  it('C: Before sign-in the unavailable screen names the hop: the BFF answered with its own 503 and c-storage did not, or the BFF did not answer, whatever the call that failed', async () => {
    const { passkeys } = setup({
      operatorPasskeyOptions: vi
        .fn<Api['operatorPasskeyOptions']>()
        .mockRejectedValueOnce(new ApiError(503, true))
        .mockRejectedValueOnce(new ApiError(503))
        .mockRejectedValueOnce(new ApiError(null)),
    });
    for (const [again, words] of [
      [false, DICTIONARIES.en.operator.unavailableStorage],
      [true, DICTIONARIES.en.operator.unavailableBff],
      [true, DICTIONARIES.en.operator.unavailableBff],
    ] as const) {
      if (again) {
        await userEvent.click(screen.getByRole('button', { name: DICTIONARIES.en.common.retry }));
      }
      await signInAsOperator();
      expect((await screen.findByRole('alert')).textContent).toContain(words);
    }
    expect(passkeys.authenticate).not.toHaveBeenCalled();
  });

  it('C: A reload that meets a BFF whose storage is silent, or a BFF that is silent, says which', async () => {
    const storage = setup({ operatorMe: () => Promise.reject(new ApiError(503, true)) }, signedIn);
    expect((await screen.findByRole('alert')).textContent).toContain(
      DICTIONARIES.en.operator.unavailableStorage,
    );
    storage.unmount();

    setup({ operatorMe: () => Promise.reject(new ApiError(null)) }, signedIn);
    expect((await screen.findByRole('alert')).textContent).toContain(
      DICTIONARIES.en.operator.unavailableBff,
    );
  });

  it('A reload keeps the sign-in; only the BFF’s 401 drops the handle', async () => {
    const first = setup({}, signedIn);
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.clients })).toBeTruthy();
    expect(first.api.operatorMe).toHaveBeenCalledOnce();
    first.unmount();

    const refused = setup({ operatorMe: () => Promise.reject(new ApiError(401)) }, signedIn);
    expect(await screen.findByRole('button', { name: words.passkey.signInButton })).toBeTruthy();
    expect(refused.device.operatorAuthId()).toBeNull();
    refused.unmount();

    const operatorMe = vi
      .fn<Api['operatorMe']>()
      .mockRejectedValueOnce(new ApiError(503))
      .mockResolvedValue({ operator: ONE });
    const down = setup({ operatorMe }, signedIn);
    expect((await screen.findByRole('alert')).textContent).toContain(
      DICTIONARIES.en.operator.unavailableBff,
    );
    expect(down.device.operatorAuthId()).toBe('d.op');

    await userEvent.click(screen.getByRole('button', { name: DICTIONARIES.en.common.retry }));
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.clients })).toBeTruthy();
    expect(operatorMe).toHaveBeenCalledTimes(2);
  });

  it('The operator makes a client from a name, a phone and an owner, and is shown once the message with its link, the phone and the first password', async () => {
    const { api } = setup({}, signedIn);
    vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    await makeAClient();

    const sheet = within(await madeWindow());
    expect(api.makeClient).toHaveBeenCalledExactlyOnceWith(...SENT);
    expect(sheet.getByText('minh-phat')).toBeTruthy();
    const message = sheet.getByRole<HTMLTextAreaElement>('textbox', {
      name: words.invite.message,
    }).value;
    for (const line of [
      words.operator.messageLink.replace(
        '{{link}}',
        `${window.location.origin}/login?client-code=minh-phat`,
      ),
      words.operator.messagePhone.replace('{{phone}}', '0903-123-456'),
      words.operator.messagePassword.replace('{{password}}', made.password),
    ])
      expect(message.split('\n')).toContain(line);

    await userEvent.click(sheet.getByRole('button', { name: words.invite.copy }));
    await userEvent.click(sheet.getByRole('button', { name: words.operator.another }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.body.innerHTML).not.toContain(made.password);
    expect(box(words.operator.companyName).value).toBe('');
  });

  it('A code typed in capitals, or with spaces around it, is lowered and trimmed before it is sent', async () => {
    const { api } = setup({}, signedIn);
    await fillAClient();
    await typeCode('  Minh-PHAT ');
    await make();

    await madeWindow();
    expect(api.makeClient).toHaveBeenCalledExactlyOnceWith(...SENT);
  });

  it('A code already taken is refused, says so, and what was typed stays', async () => {
    setup({ makeClient: () => Promise.resolve({ kind: 'taken' }) }, signedIn);
    await fillAClient();
    await typeCode('minh-phat');
    await make();

    expect(
      await screen.findByText(words.operator.codeHeld.replace('{{code}}', 'minh-phat')),
    ).toBeTruthy();
    expect(box(words.operator.code).value).toBe('minh-phat');
    expect(box(words.operator.companyName).value).toBe('Minh Phát');
    expect(screen.queryByRole('textbox', { name: words.invite.message })).toBeNull();
  });

  it('A make that fails says it may not have been made, and what was typed stays', async () => {
    setup({ makeClient: () => Promise.reject(new ApiError(503)) }, signedIn);
    await makeAClient();

    expect((await screen.findByRole('alert')).textContent).toBe(words.operator.failed);
    expect(address()).toBeTruthy();
    expect(box(words.operator.companyName).value).toBe('Minh Phát');
    expect(box(words.operator.ownerName).value).toBe('Nguyễn Thị Hoa');
  });

  it('A client added leads the list the operator goes back to, and the password is not on it', async () => {
    const listClients = vi
      .fn<Api['listClients']>()
      .mockResolvedValueOnce(CLIENTS)
      .mockResolvedValue([
        {
          code: 'minh-phat',
          name: 'Minh Phát',
          madeAt: Date.UTC(2026, 9, 29, 12),
          link: made.link,
        },
        ...CLIENTS,
      ]);
    setup({ listClients }, signedIn);
    vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    await makeAClient();
    const sheet = within(await madeWindow());
    await userEvent.click(sheet.getByRole('button', { name: words.invite.copy }));
    await userEvent.click(sheet.getByRole('button', { name: words.parts.done }));

    const cells = await screen.findAllByRole('cell');
    expect(cells[0]?.textContent).toBe('Minh Phátminh-phat');
    expect(cells[1]?.textContent).toBe('home');
    expect(cells[2]?.textContent).toBe('29 Oct 2026');
    expect(document.body.innerHTML).not.toContain(made.password);
  });

  it('A make the BFF refuses with a 401 opens the passkey prompt over the page, which stays with what was typed; the make is not sent again by itself, and one touch goes on', async () => {
    const makeClient = vi
      .fn<Api['makeClient']>()
      .mockRejectedValueOnce(new ApiError(401))
      .mockResolvedValue({ kind: 'made', client: made });
    const { device, api, passkeys } = setup({ makeClient }, signedIn);
    await makeAClient();
    const kept = () => {
      expect(address()).toBeTruthy();
      expect(box(words.operator.companyName).value).toBe('Minh Phát');
      expect(box(words.operator.ownerPhone).value).toBe('0903123456');
      expect(box(words.operator.ownerName).value).toBe('Nguyễn Thị Hoa');
    };

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    kept();
    expect(makeClient).toHaveBeenCalledOnce();
    expect(device.operatorAuthId()).toBe('d.op');

    await userEvent.click(screen.getByRole('button', { name: words.passkey.endedButton }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(passkeys.authenticate).toHaveBeenCalledOnce();
    expect(api.operatorPasskeySignIn).toHaveBeenCalledOnce();
    expect(makeClient).toHaveBeenCalledOnce();
    kept();

    await make();
    await madeWindow();
    expect(makeClient).toHaveBeenCalledTimes(2);
  });

  it('A passkey that names another operator starts the console over, dropping what was typed, and names them in the header', async () => {
    const operatorPasskeySignIn = vi.fn<Api['operatorPasskeySignIn']>().mockResolvedValue({
      authId: 'd.other',
      expiresAt: 1,
      operator: { id: 'o2', name: 'Ops Two' },
    });
    const { device } = setup(
      { makeClient: () => Promise.reject(new ApiError(401)), operatorPasskeySignIn },
      signedIn,
    );
    await makeAClient();
    await userEvent.click(await screen.findByRole('button', { name: words.passkey.endedButton }));

    expect(await screen.findByRole('button', { name: 'Ops Two' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(box(words.operator.companyName).value).toBe('');
    expect(box(words.operator.ownerName).value).toBe('');
    expect(device.operatorAuthId()).toBe('d.other');
  });

  it('The prompt says why it did not go on: the passkey not given, one that opens nothing here, or the service unavailable; and "Sign out" leaves for the door', async () => {
    const operatorPasskeySignIn = vi
      .fn<Api['operatorPasskeySignIn']>()
      .mockRejectedValueOnce(new ApiError(401))
      .mockRejectedValueOnce(new ApiError(503));
    const { device, passkeys } = setup(
      { listClients: () => Promise.reject(new ApiError(401)), operatorPasskeySignIn },
      signedIn,
    );
    passkeys.authenticate.mockRejectedValueOnce(new PasskeyNotGiven());
    const press = () =>
      userEvent.click(screen.getByRole('button', { name: words.passkey.endedButton }));
    const dialog = async () => await screen.findByRole('dialog');

    await dialog();
    await press();
    await waitFor(() =>
      expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toBe(
        DICTIONARIES.en.passkey.notGiven,
      ),
    );
    await press();
    await waitFor(() =>
      expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toBe(
        DICTIONARIES.en.passkey.refused,
      ),
    );
    await press();
    await waitFor(() =>
      expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toBe(
        DICTIONARIES.en.common.unavailable,
      ),
    );

    await userEvent.click(within(await dialog()).getByRole('button', { name: words.user.signOut }));
    expect(await screen.findByRole('button', { name: words.passkey.signInButton })).toBeTruthy();
    expect(device.operatorAuthId()).toBeNull();
  });

  it('Signing out ends it on that device, whether or not the service heard, and the next make starts empty', async () => {
    const { api, device } = setup(
      { operatorSignOut: () => Promise.reject(new ApiError(null)) },
      signedIn,
    );
    await makeAClient();
    await screen.findByRole('textbox', { name: words.invite.message });

    await userEvent.click(screen.getByRole('button', { name: 'operator' }));
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.signOut }));

    expect(await screen.findByRole('button', { name: words.passkey.signInButton })).toBeTruthy();
    expect(device.operatorAuthId()).toBeNull();
    expect(document.body.innerHTML).not.toContain(made.password);
    expect(api.operatorMe).toHaveBeenCalledOnce();
  });

  it('review later 2: the device is signed out at once, while the service has not yet answered the call', async () => {
    const { api, device } = setup(
      { operatorSignOut: vi.fn(() => new Promise<void>(() => {})) },
      signedIn,
    );
    await makeAClient();

    await userEvent.click(screen.getByRole('button', { name: 'operator' }));
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.signOut }));

    expect(await screen.findByRole('button', { name: words.passkey.signInButton })).toBeTruthy();
    expect(device.operatorAuthId()).toBeNull();
    expect(api.operatorSignOut).toHaveBeenCalledOnce();
  });

  it('speaks the language the device chose, else Vietnamese', async () => {
    setup({}, { 'credo.language': 'en' });
    expect(await screen.findByText(DICTIONARIES.en.operator.signIn)).toBeTruthy();
  });

  it('the join page speaks the language the device chose, else Vietnamese', async () => {
    const link = `/operator/join#${'l'.repeat(43)}`;
    const first = setup({}, {}, link);
    expect(await screen.findByText(DICTIONARIES.vi.passkey.joinTitle)).toBeTruthy();
    first.unmount();

    setup({}, english, link);
    expect(await screen.findByText(DICTIONARIES.en.passkey.joinTitle)).toBeTruthy();
  });

  it('speaks Vietnamese on a device that chose nothing', async () => {
    setup({}, {});
    expect(await screen.findByText(DICTIONARIES.vi.operator.signIn)).toBeTruthy();
  });

  it('Each section has its own address, and the two not built are one page: the section’s name and “coming soon”, calling nothing', async () => {
    const { api } = setup({}, signedIn, '/operator/usage');
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.usage })).toBeTruthy();
    expect(screen.getByText(words.operator.soon)).toBeTruthy();
    expect(api.listClients).not.toHaveBeenCalled();

    await userEvent.click(side().getByRole('link', { name: words.nav.activity }));
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.activity })).toBeTruthy();
    expect(screen.getByText(words.operator.soon)).toBeTruthy();
    expect(api.listClients).not.toHaveBeenCalled();

    await userEvent.click(side().getByRole('link', { name: words.nav.operators }));
    expect(
      await screen.findByRole('heading', { level: 2, name: words.nav.operators }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: words.team.add })).toBeTruthy();
    expect(api.listOperators).toHaveBeenCalledOnce();
    expect(screen.queryByText(words.operator.soon)).toBeNull();

    await userEvent.click(side().getByRole('link', { name: words.nav.services }));
    expect(await screen.findByRole('heading', { level: 2, name: words.nav.services })).toBeTruthy();
    expect(screen.queryByText(words.operator.soon)).toBeNull();

    await userEvent.click(side().getByRole('link', { name: words.nav.clients }));
    expect(await screen.findByText('Bình An')).toBeTruthy();
  });

  it('/operator, /operator/clients and any unknown path under /operator open the list', async () => {
    for (const path of ['/operator', '/operator/clients', '/operator/nowhere']) {
      const { unmount } = setup({}, signedIn, path);
      expect(await screen.findByText('Bình An'), path).toBeTruthy();
      unmount();
    }
  });

  it('The header names the operator the sign-in answered, and the one `me` answers after a reload', async () => {
    const first = setup({
      operatorPasskeySignIn: () =>
        Promise.resolve({ authId: 'd.op', expiresAt: 1, operator: { id: 'o1', name: 'Ops One' } }),
    });
    await signInAsOperator();
    expect(await screen.findByRole('button', { name: 'Ops One' })).toBeTruthy();
    first.unmount();

    setup(
      { operatorMe: () => Promise.resolve({ operator: { id: 'o1', name: 'Ops Two' } }) },
      signedIn,
    );
    expect(await screen.findByRole('button', { name: 'Ops Two' })).toBeTruthy();
  });

  it('the console’s header wears the maker’s C in credo’s colour, with no company logo', async () => {
    setup({}, signedIn);

    const header = await screen.findByRole('banner');
    expect(header.querySelector('img')?.getAttribute('src')).toBe(CREDO_DRAWN.onColour);
  });

  it('the console says the running version at the foot of the user’s menu and of More', async () => {
    setup(
      { operatorMe: () => Promise.resolve({ operator: { id: 'o1', name: 'Ops One' } }) },
      signedIn,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Ops One' }));
    expect(within(await screen.findByRole('menu')).getByText('Version dev')).toBeTruthy();
    cleanup();

    atWidth('rows');
    setup({}, signedIn, '/operator/more');
    await screen.findByRole('heading', { level: 2, name: words.nav.more });
    const main = () => within(document.querySelector('main')!);
    expect(await main().findByText('Version dev')).toBeTruthy();
  });

  it('the console offers the reload when the site serves another page: asked when the page is shown again, never again once offered, and the offer waits for no form to be open', async () => {
    const pageIsOld = vi.fn(() => Promise.resolve(true));
    setup({}, signedIn, '/operator', undefined, pageIsOld);
    await screen.findByRole('banner');
    expect(screen.queryByText(words.newVersion.offer)).toBeNull();
    expect(pageIsOld).not.toHaveBeenCalled();

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(await screen.findByText(words.newVersion.offer)).toBeTruthy();
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    await userEvent.click(screen.getByRole('button', { name: words.crash.reload }));
    expect(reload).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(pageIsOld).toHaveBeenCalledOnce();

    const form = document.createElement('form');
    document.body.append(form);
    await waitFor(() => expect(screen.queryByText(words.newVersion.offer)).toBeNull());
    form.remove();
    expect(await screen.findByText(words.newVersion.offer)).toBeTruthy();
  });

  it('the console links the walks page and the docs site beside the passkeys, in the user’s menu and in More, only for the https addresses it is given', async () => {
    const outside = { walks: 'https://walks.example.test/', docs: 'https://docs.example.test/' };
    setup(
      { operatorMe: () => Promise.resolve({ operator: { id: 'o1', name: 'Ops One' } }) },
      signedIn,
      '/operator',
      undefined,
      undefined,
      outside,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Ops One' }));
    const menu = within(await screen.findByRole('menu'));
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.passkey.menu,
      'Credo walks',
      'Credo docs',
      words.user.signOut,
    ]);
    expect(menu.getByRole('menuitem', { name: 'Credo walks' }).getAttribute('href')).toBe(
      outside.walks,
    );
    cleanup();

    atWidth('rows');
    setup({}, signedIn, '/operator/more', undefined, undefined, outside);
    await screen.findByRole('heading', { level: 2, name: words.nav.more });
    const docs = within(document.querySelector('main')!).getByRole('link', { name: 'Credo docs' });
    expect(docs.getAttribute('href')).toBe(outside.docs);
    expect(docs.getAttribute('target')).toBe('_blank');
    cleanup();

    atWidth('wide');
    setup({}, signedIn, '/operator', undefined, undefined, { walks: 'http://nope.example.test/' });
    await userEvent.click(await screen.findByRole('button', { name: ONE.name }));
    const opened = within(await screen.findByRole('menu'));
    expect(opened.getAllByRole('menuitem').length).toBeGreaterThan(0);
    expect(opened.queryByText('Credo walks')).toBeNull();
  });

  it('the console asks nothing, and offers nothing, at its sign-in or where the page gives no way to ask', async () => {
    const pageIsOld = vi.fn(() => Promise.resolve(true));
    setup({}, english, '/operator', undefined, pageIsOld);
    await screen.findByRole('button', { name: words.passkey.signInButton });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(pageIsOld).not.toHaveBeenCalled();
    cleanup();

    setup({}, signedIn);
    await screen.findByRole('banner');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.queryByText(words.newVersion.offer)).toBeNull();
  });

  it('More opens at /operator/more with Activity, the passkeys and sign-out', async () => {
    atWidth('rows');
    setup({}, signedIn, '/operator/more');

    const main = () => within(document.querySelector('main')!);
    await screen.findByRole('heading', { level: 2, name: words.nav.more });
    expect((await main().findAllByRole('link')).map((link) => link.getAttribute('href'))).toEqual([
      '/operator/activity',
      '/operator/passkeys',
    ]);
  });

  it('At a PC /operator/more opens the first page, with no More', async () => {
    setup({}, signedIn, '/operator/more');

    expect(await screen.findByRole('heading', { level: 2, name: words.nav.clients })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: words.nav.more })).toBeNull();
  });

  it('The language chosen in the header is kept on the device and the page speaks it', async () => {
    const { device } = setup({}, signedIn);
    await userEvent.click(await screen.findByRole('button', { name: words.user.language }));
    await userEvent.click(screen.getByRole('menuitem', { name: LANGUAGE_NAMES.vi }));

    expect(device.language()).toBe('vi');
    expect(
      await screen.findByRole('heading', { level: 2, name: wordsVi.nav.clients }),
    ).toBeTruthy();
    expect(screen.getByText('21/10/2026')).toBeTruthy();
  });

  it('A 401 on the list opens the prompt over the page and keeps the handle until a passkey replaces it', async () => {
    const { device } = setup({ listClients: () => Promise.reject(new ApiError(401)) }, signedIn);

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: words.nav.clients })).toBeTruthy();
    expect(device.operatorAuthId()).toBe('d.op');
  });

  it('A list that cannot be loaded keeps the operator signed in and offers another try', async () => {
    const listClients = vi
      .fn<Api['listClients']>()
      .mockRejectedValueOnce(new ApiError(503))
      .mockResolvedValue(CLIENTS);
    const { device } = setup({ listClients }, signedIn);

    expect((await screen.findByRole('alert')).textContent).toBe(words.common.loadFailed);
    expect(device.operatorAuthId()).toBe('d.op');
    await userEvent.click(screen.getByRole('button', { name: words.common.retry }));
    expect(await screen.findByText('Bình An')).toBeTruthy();
  });
});
