import { act, screen } from '@testing-library/react';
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
const CODE = 'vat-lieu-hung-thinh';

/** What the router says about the address, for a test to read. */
function Where() {
  const { pathname, search, hash } = useLocation();
  return <output aria-label="address">{`${pathname}${search}${hash}`}</output>;
}
const address = () => screen.getByLabelText('address').textContent;

afterEach(() => {
  vi.useRealTimers();
});

/** The app at `path` on the fake, a phone at 390 and an operator beside it; a company that signed up
 * and was approved (or not) is made before it draws. Each call of the fake is a spy. Only the interval's
 * clock is held, so that a test can show that nothing asks again by itself. */
async function open(
  path: string,
  {
    asked = false,
    approved = false,
    firstSetup,
  }: {
    asked?: boolean;
    approved?: boolean;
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
    });
    if (approved) await api.approveSignUp(CODE);
  }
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

/** Time passes in a page that is in view. */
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
const home = () => screen.getByRole('heading', { level: 2, name: words.nav.home });
const asks = (api: Spied) => api.getConfig.mock.calls.length;
const LOGIN = `/login?client-code=${CODE}`;
const username = () => screen.getByLabelText(new RegExp(words.auth.username));

describe('the waiting page never opens by itself', () => {
  it('says Credo calls and sends the sign-in details, with no address and no promise to open, and asks nothing again, with time passing or the page back in view', async () => {
    const { api } = await open(LOGIN, { asked: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingText)).toBeTruthy());
    expect(document.querySelector('[data-web-address]')).toBeNull();
    const first = asks(api);

    await later(120_000);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));

    expect(asks(api)).toBe(first);
    expect(screen.getByText(words.signUp.waitingText)).toBeTruthy();
  });

  it('approved, it stays as it was until she presses "open the sign-in page", which shows the sign-in by phone number and password', async () => {
    const { api, original, device } = await open(LOGIN, { asked: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingText)).toBeTruthy());

    await original.approveSignUp(CODE);
    await later();
    expect(screen.getByText(words.signUp.waitingText)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.signUp.waitingOpen }));

    await seen(() => expect(username()).toBeTruthy());
    expect(device.authId()).toBeNull();
    expect(api).not.toHaveProperty('tradeSignUpKey');
  });

  it('not yet approved, the press reads the address again and the page says the same', async () => {
    const { api } = await open(LOGIN, { asked: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingText)).toBeTruthy());
    const first = asks(api);

    await user.click(screen.getByRole('button', { name: words.signUp.waitingOpen }));

    await seen(() => expect(asks(api)).toBe(first + 1));
    await seen(() => expect(screen.getByText(words.signUp.waitingText)).toBeTruthy());
  });

  it('an address refused or unknown shows the unknown page, to her phone as to anybody', async () => {
    const { api } = await open(LOGIN, { asked: true });
    await seen(() => expect(screen.getByText(words.signUp.waitingText)).toBeTruthy());
    api.getConfig.mockRejectedValue(new ApiError(404, true));

    await user.click(screen.getByRole('button', { name: words.signUp.waitingOpen }));

    await seen(() => expect(screen.getByText(words.unknownClient.title)).toBeTruthy());
  });
});

describe('a page opened at the company’s address after the approval', () => {
  it('shows the ordinary sign-in by phone number and password, never in by itself, even on the phone that signed up', async () => {
    const { device } = await open(LOGIN, { asked: true, approved: true });

    await seen(() => expect(username()).toBeTruthy());
    expect(screen.queryByText(words.qrSignIn.busyTitle)).toBeNull();
    expect(device.authId()).toBeNull();
  });

  it('a link with a key after # is no longer read: nothing is kept, and the address is left as it is', async () => {
    const { device } = await open(`${LOGIN}#key=${'k'.repeat(43)}`, {
      asked: true,
      approved: true,
    });

    await seen(() => expect(username()).toBeTruthy());
    expect(device.authId()).toBeNull();
    expect(address()).toContain('#key=');
  });
});

describe('the story on the fake at 390: three boxes, the operator’s approval and password, the sign-in', () => {
  it('signs a company up by three boxes, waits, and the owner is on the home page once she signs in with her phone and the password the approval made', async () => {
    const { original } = await open('/sign-up');
    await user.type(
      await screen.findByLabelText(new RegExp(words.signUp.name)),
      'Vật liệu Hưng Thịnh',
    );
    await user.type(screen.getByLabelText(new RegExp(words.signUp.contactName)), 'Hoa');
    await user.type(screen.getByLabelText(new RegExp(words.signUp.contactPhone)), '0901 234 567');
    expect(screen.queryByLabelText(/Mật khẩu/)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.signUp.submit }));

    await seen(() => expect(screen.getByText(words.signUp.waitingText)).toBeTruthy());
    expect(address()).toBe(LOGIN);

    const approved = await original.approveSignUp(CODE);
    expect(approved).toMatchObject({ kind: 'approved', password: expect.any(String) as string });
    await user.click(screen.getByRole('button', { name: words.signUp.waitingOpen }));
    await seen(() => expect(username()).toBeTruthy());
    await user.type(username(), '0901 234 567');
    await user.type(
      screen.getByLabelText(new RegExp(words.auth.password)),
      (approved as { password: string }).password,
    );
    await user.click(screen.getByRole('button', { name: words.auth.submit }));

    await seen(() => expect(home()).toBeTruthy());
    expect(screen.getByText(words.home.soon)).toBeTruthy();
  });
});
