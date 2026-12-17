import { sha256Hex } from '@credo/shared';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Spied } from '../tests/open';
import { drawApp } from '../tests/render';
import { atWidth } from '../tests/width';
import { useLocation } from 'react-router';
import { type Api, ApiError } from './api';
import { App } from './App';
import { DICTIONARIES } from './i18n';
import { sceneParts } from './scene';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const SECRET = 'k'.repeat(43);
const CODE = 'vat-lieu-hung-thinh';
const GOOD = 'Correct-horse-9!';

/** What the router says about the address, for a test to read. */
function Where() {
  const { pathname, search, hash } = useLocation();
  return <output aria-label="address">{`${pathname}${search}${hash}`}</output>;
}
const address = () => screen.getByLabelText('address').textContent;

/** The page in or out of view, as the browser says it. */
const inView = (visible: boolean) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (visible ? 'visible' : 'hidden'),
  });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
};

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(document, 'visibilityState');
});

/** The app at `path` on the fake, a phone at 390 and an operator beside it; a company that signed up
 * and was approved (or not) is made before it draws, and its key is on this phone where `kept`. Each
 * call of the fake is a spy. Only the interval's clock is held: a test moves it by 20 seconds. */
async function open(
  path: string,
  {
    asked = false,
    approved = false,
    kept = false,
    firstSetup,
  }: {
    asked?: boolean;
    approved?: boolean;
    kept?: boolean | string;
    /** The company as a sign-up makes it, with its first setup in this state. */
    firstSetup?: 'open';
  } = {},
) {
  atWidth('phone');
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const parts = sceneParts({ out: true, operator: true, empty: true, language: 'vi', firstSetup });
  const { api, device } = parts;
  if (asked) {
    await api.signUp({
      name: 'Vật liệu Hưng Thịnh',
      contactName: 'Hoa',
      contactPhone: '0901234567',
      password: GOOD,
      keyHash: await sha256Hex(SECRET),
    });
    if (approved) await api.approveSignUp(CODE);
  }
  if (kept) device.setSignUpKey(CODE, kept === true ? SECRET : kept);
  const original = { ...api };
  for (const name of Object.keys(api) as (keyof Api)[]) vi.spyOn(api, name);
  const spied = api as unknown as Spied;
  return {
    api: spied,
    original,
    device,
    ...drawApp(
      <>
        <Where />
        <App
          api={api}
          device={device}
          passkeys={parts.passkeys}
          build={parts.build}
          today={parts.today}
          shrink={parts.shrink}
          test
        />
      </>,
      path,
    ),
  };
}

/** Twenty seconds pass in a page that is in view. */
const later = (ms = 20_000) => act(() => vi.advanceTimersByTimeAsync(ms));
/** What a page does in the end: read again after each turn of the event loop (the held interval does not move) until it holds. */
async function seen(check: () => void) {
  for (let tries = 0; ; tries += 1) {
    try {
      return check();
    } catch (error) {
      if (tries >= 300) throw error;
      await act(() => new Promise((done) => setImmediate(done)));
    }
  }
}
const orders = () => screen.getByText(words.orders.emptyDays.replace('{{days}}', '7'));
const asks = (api: Spied) => api.getConfig.mock.calls.length;
const LOGIN = `/login?client-code=${CODE}`;

describe('6b-3: the waiting page opens by itself once credo approves the company', () => {
  it('approved, the phone that made the sign-up is in by itself with nothing pressed, on the orders, and the key is spent', async () => {
    const { api, original, device } = await open(LOGIN, { asked: true, kept: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy());
    expect(api.tradeSignUpKey).not.toHaveBeenCalled();

    await original.approveSignUp(CODE);
    await later();

    await seen(() => expect(orders()).toBeTruthy());
    expect(api.tradeSignUpKey).toHaveBeenCalledExactlyOnceWith(SECRET);
    expect(device.signUpKey(CODE)).toBeNull();
    expect(device.authId()).not.toBeNull();
    expect(address()).toBe('/orders');
  });

  it('asks again only every 20 seconds, and not before', async () => {
    const { api } = await open(LOGIN, { asked: true, kept: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy());
    const first = asks(api);

    await later(19_999);
    expect(asks(api)).toBe(first);
    await later(1);

    expect(asks(api)).toBe(first + 1);
    await later();
    expect(asks(api)).toBe(first + 2);
  });

  it('hidden, it asks nothing; back in view, it asks once at once', async () => {
    const { api } = await open(LOGIN, { asked: true, kept: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy());
    const first = asks(api);

    inView(false);
    await later(60_000);
    expect(asks(api)).toBe(first);
    inView(true);

    await seen(() => expect(asks(api)).toBe(first + 1));
  });

  it('the service down changes nothing on the screen, and the next ask that is answered is believed', async () => {
    const { api, original } = await open(LOGIN, { asked: true, kept: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy());
    api.getConfig.mockRejectedValueOnce(new ApiError(503, true));
    api.getConfig.mockRejectedValueOnce(new ApiError(null));

    await later();
    await later();

    expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy();
    await original.approveSignUp(CODE);
    await later();
    await seen(() => expect(orders()).toBeTruthy());
  });

  it('one unknown answer is not a refusal, two in a row are, and only her phone is told "not approved"', async () => {
    const { api } = await open(LOGIN, { asked: true, kept: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy());
    const waiting = api.getConfig.getMockImplementation();
    api.getConfig.mockRejectedValueOnce(new ApiError(404, true));
    api.getConfig.mockImplementationOnce(waiting!);

    await later();
    expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy();
    expect(screen.queryByText(words.signUp.refusedTitle)).toBeNull();

    api.getConfig.mockRejectedValueOnce(new ApiError(404, true));
    api.getConfig.mockRejectedValueOnce(new ApiError(404, true));
    await later();

    await seen(() => expect(screen.getByText(words.signUp.refusedTitle)).toBeTruthy());
    expect(screen.getByText(words.signUp.refusedText)).toBeTruthy();
    expect(screen.queryByText(words.signUp.waitingTitle)).toBeNull();
  });

  it('"Sign up again" forgets the key and opens the sign-up page', async () => {
    const { api, device } = await open(LOGIN, { asked: true, kept: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy());
    api.getConfig.mockRejectedValue(new ApiError(404, true));
    await later();
    await seen(() => expect(screen.getByText(words.signUp.refusedTitle)).toBeTruthy());

    await user.click(screen.getByRole('button', { name: words.signUp.again }));

    await seen(() =>
      expect(screen.getByRole('heading', { name: words.signUp.title })).toBeTruthy(),
    );
    expect(device.signUpKey(CODE)).toBeNull();
    expect(address()).toBe('/sign-up');
  });

  it('anybody else sees the same waiting page as today, believes an unknown address after two asks, and is told so by the unknown page', async () => {
    const { api } = await open(LOGIN, { asked: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingText)).toBeTruthy());
    expect(screen.queryByText(words.signUp.waitingOwn)).toBeNull();
    expect(screen.queryByText(words.signUp.copyAddress)).toBeNull();
    api.getConfig.mockRejectedValue(new ApiError(404, true));

    await later();

    await seen(() => expect(screen.getByText(words.unknownClient.title)).toBeTruthy());
    expect(screen.queryByText(words.signUp.refusedTitle)).toBeNull();
  });

  it('anybody else’s waiting page turns into the sign-in by itself, and no key is asked for', async () => {
    const { api, original } = await open(LOGIN, { asked: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingText)).toBeTruthy());

    await original.approveSignUp(CODE);
    await later();

    await seen(() => expect(screen.getByLabelText(new RegExp(words.auth.username))).toBeTruthy());
    expect(api.tradeSignUpKey).not.toHaveBeenCalled();
  });

  it('shows the entering page while the trade takes, and nothing of the sign-in', async () => {
    let finish: () => void = () => undefined;
    const { api, original } = await open(LOGIN, { asked: true, kept: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy());
    api.tradeSignUpKey.mockImplementationOnce(
      (secret) => new Promise((done) => (finish = () => done(original.tradeSignUpKey(secret)))),
    );
    await original.approveSignUp(CODE);

    await later();

    await seen(() => expect(screen.getByText(words.qrSignIn.busyTitle)).toBeTruthy());
    expect(screen.queryByLabelText(new RegExp(words.auth.username))).toBeNull();
    finish();
    await seen(() => expect(orders()).toBeTruthy());
  });
});

describe('6b-3: a page opened at the company’s address after the approval', () => {
  it('reopened with the key kept after the approval, goes straight in, as at the first press', async () => {
    const { api, device } = await open(LOGIN, { asked: true, approved: true, kept: true });

    await seen(() => expect(orders()).toBeTruthy());
    expect(api.tradeSignUpKey).toHaveBeenCalledOnce();
    expect(device.signUpKey(CODE)).toBeNull();
  });

  it('reopened once she is in, it asks for nothing and stays in', async () => {
    const { api, device } = await open(LOGIN, { asked: true, approved: true, kept: true });
    await seen(() => expect(orders()).toBeTruthy());

    expect(device.authId()).not.toBeNull();
    expect(api.tradeSignUpKey).toHaveBeenCalledOnce();
  });

  it('with no key (another phone, another browser), shows the ordinary sign-in by phone number and password', async () => {
    const { api } = await open(LOGIN, { asked: true, approved: true });

    await seen(() => expect(screen.getByLabelText(new RegExp(words.auth.username))).toBeTruthy());
    expect(api.tradeSignUpKey).not.toHaveBeenCalled();
    expect(screen.queryByText(words.qrSignIn.busyTitle)).toBeNull();
  });

  it('a key that is no good any more (spent, or past its days) is forgotten and the ordinary sign-in shows', async () => {
    const { api, device } = await open(LOGIN, {
      asked: true,
      approved: true,
      kept: 'z'.repeat(43),
    });

    await seen(() => expect(screen.getByLabelText(new RegExp(words.auth.username))).toBeTruthy());
    expect(api.tradeSignUpKey).toHaveBeenCalledOnce();
    expect(device.signUpKey(CODE)).toBeNull();
    expect(screen.queryByText(words.qrSignIn.busyTitle)).toBeNull();
  });

  it('where the network drops just as the key is spent, says the service is unavailable, keeps the key, and a retry trades again', async () => {
    const { api, device } = await open(LOGIN, { asked: true, approved: true, kept: true });
    api.tradeSignUpKey.mockRejectedValueOnce(new ApiError(null));
    await seen(() => expect(screen.getByRole('button', { name: words.common.retry })).toBeTruthy());
    expect(device.signUpKey(CODE)).toBe(SECRET);

    await user.click(screen.getByRole('button', { name: words.common.retry }));

    await seen(() => expect(orders()).toBeTruthy());
    expect(api.tradeSignUpKey).toHaveBeenCalledTimes(2);
  });

  it('where the key was spent as the network dropped, the retry meets a 401 and the sign-in shows', async () => {
    const { api } = await open(LOGIN, { asked: true, approved: true, kept: true });
    api.tradeSignUpKey.mockRejectedValueOnce(new ApiError(null));
    await seen(() => expect(screen.getByRole('button', { name: words.common.retry })).toBeTruthy());
    api.tradeSignUpKey.mockRejectedValueOnce(new ApiError(401, true));

    await user.click(screen.getByRole('button', { name: words.common.retry }));

    await seen(() => expect(screen.getByLabelText(new RegExp(words.auth.username))).toBeTruthy());
  });

  it('the owner’s real way in: approved, with the company’s first setup open, the waiting page opens by itself through the key and lands on the setup, not on the orders', async () => {
    const { api, original, device } = await open(LOGIN, {
      asked: true,
      kept: true,
      firstSetup: 'open',
    });
    await seen(() => expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy());

    await original.approveSignUp(CODE);
    await later();

    await seen(() =>
      expect(screen.getByRole('heading', { name: words.firstSetup.title })).toBeTruthy(),
    );
    expect(address()).toBe('/first-setup');
    expect(api.tradeSignUpKey).toHaveBeenCalledExactlyOnceWith(SECRET);
    expect(device.signUpKey(CODE)).toBeNull();
    expect(screen.queryByText(words.orders.emptyDays.replace('{{days}}', '7'))).toBeNull();
  });

  it('a link with the key after # keeps it for the company, and clears the address bar of it', async () => {
    const { device } = await open(`${LOGIN}#key=${SECRET}`, { asked: true, approved: true });

    await seen(() => expect(orders()).toBeTruthy());
    expect(address()).not.toContain('key');
    expect(address()).not.toContain(SECRET);
    expect(device.signUpKey(CODE)).toBeNull();
    expect(device.authId()).not.toBeNull();
  });

  it('a link with the key after # for a company still waiting keeps it on this phone, clears the bar and shows her page', async () => {
    const { device } = await open(`${LOGIN}#key=${SECRET}`, { asked: true });

    await seen(() => expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy());
    expect(device.signUpKey(CODE)).toBe(SECRET);
    expect(address()).toBe(LOGIN);
    expect(within(document.body).queryByText(new RegExp(SECRET))).toBeNull();
  });

  it('a fragment that is no key, or one on a link that names no company, is left alone and keeps nothing', async () => {
    const { device } = await open(`/login?client-code=Not%20A%20Code#key=${SECRET}`);
    await seen(() => expect(screen.getByText(words.unknownClient.title)).toBeTruthy());
    expect(device.signUpKey('not-a-code')).toBeNull();
  });
});

describe('the story on the fake at 390: four boxes, the operator’s approval, the orders', () => {
  it('signs a company up by four boxes, waits on her own address, and is on the orders once the operator approves, pressing nothing more', async () => {
    const { api, original, device } = await open('/sign-up');
    const phone = () => screen.getByLabelText(new RegExp(words.signUp.contactPhone));
    await user.type(
      await screen.findByLabelText(new RegExp(words.signUp.name)),
      'Vật liệu Hưng Thịnh',
    );
    expect(screen.queryByLabelText(new RegExp(words.signUp.code))).toBeNull();
    await user.type(screen.getByLabelText(new RegExp(words.signUp.contactName)), 'Hoa');
    await user.type(phone(), '0901 234 567');
    await user.type(screen.getByLabelText(new RegExp(words.signUp.password)), GOOD);
    await user.click(screen.getByRole('button', { name: words.signUp.submit }));

    await seen(() => expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy());
    expect(address()).toBe(LOGIN);
    expect(api.tradeSignUpKey).not.toHaveBeenCalled();
    expect(device.signUpKey(CODE)).not.toBeNull();

    await original.approveSignUp(CODE);
    await later();

    await seen(() => expect(orders()).toBeTruthy());
    expect(screen.getByText(words.orders.emptyDays.replace('{{days}}', '7'))).toBeTruthy();
    expect(device.signUpKey(CODE)).toBeNull();
    expect(api.tradeSignUpKey).toHaveBeenCalledOnce();
  });
});
