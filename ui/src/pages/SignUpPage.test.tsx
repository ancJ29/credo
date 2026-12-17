import { companyOwnAddress, SIGN_UP_WAITING, sha256Hex } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../tests/open';
import { drawApp } from '../../tests/render';
import { ApiError } from '../api';
import { App } from '../App';
import { createDeviceStore } from '../device';
import { createFakeApi, createFakePasskeys } from '../fake';
import { DICTIONARIES } from '../i18n';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
const GOOD = 'Correct-horse-9!';
const NAME = 'Gạch Men Phú Quý';
const CODE = 'gach-men-phu-quy';
/** A label that carries a star is found by its word inside it, as the dictionary spells it. */
const labelled = (word: string) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

/** The four boxes, typed as a person types them. */
async function fill(name = ` ${NAME} `, phone = '0901 234 567', password = GOOD) {
  await user.type(await screen.findByLabelText(labelled(words.signUp.name)), name);
  await user.type(screen.getByLabelText(labelled(words.signUp.contactName)), ' Nguyễn Văn An ');
  await user.type(screen.getByLabelText(labelled(words.signUp.contactPhone)), phone);
  await user.type(screen.getByLabelText(labelled(words.signUp.password)), password);
}
const send = () => userEvent.click(screen.getByRole('button', { name: words.signUp.submit }));
const metRules = (container: HTMLElement) => container.querySelectorAll('[data-met="true"]').length;

describe('15: the sign-up page opens at any address, before any company’s boot', () => {
  it('draws four boxes on credo’s own card at /sign-up, her own full name among them and no box for an address, and asks no company anything', async () => {
    const { api } = openApp('/sign-up', { out: true });

    expect(await screen.findByRole('heading', { level: 2, name: words.signUp.title })).toBeTruthy();
    expect(screen.getByText(words.signUp.intro)).toBeTruthy();
    expect(
      screen.getAllByRole('textbox').map((box) => box.closest('div')?.textContent),
    ).toHaveLength(3);
    expect(screen.getByLabelText(labelled(words.signUp.name))).toBeTruthy();
    expect(screen.getByLabelText(labelled(words.signUp.contactName))).toBeTruthy();
    expect(screen.getByLabelText(labelled(words.signUp.contactPhone))).toBeTruthy();
    expect(screen.getByLabelText(labelled(words.signUp.password))).toBeTruthy();
    expect(screen.getByText(words.signUp.phoneHint)).toBeTruthy();
    expect(screen.getByText(words.person.passwordHint)).toBeTruthy();
    expect(screen.queryByLabelText(labelled(words.signUp.code))).toBeNull();
    expect(screen.queryByText(words.signUp.changeAddress)).toBeNull();
    for (const call of ['getConfig', 'me', 'signIn'] as const) {
      expect(api[call], call).not.toHaveBeenCalled();
    }
  });
});

describe('the address is made from the name as she types it, and she may change it', () => {
  it('shows the address as one grey line with "Change" under the name, following every letter', async () => {
    openApp('/sign-up', { out: true });
    const name = await screen.findByLabelText(labelled(words.signUp.name));

    await user.type(name, 'Vật liệu Hưng Thịnh');

    const line = () => document.querySelector<HTMLElement>('[data-proposal]')!;
    const said = (code: string) =>
      words.signUp.address.replace('{{address}}', companyOwnAddress(window.location.origin, code));
    expect(line().textContent).toBe(said('vat-lieu-hung-thinh'));
    const change = screen.getByRole('button', { name: words.signUp.changeAddress });
    // "Change" never shrinks beside a long address; the address breaks only after "/", "?" or "=", each piece whole.
    expect((change.closest('[data-change]') as HTMLElement).style.flexShrink).toBe('0');
    expect([...line().querySelectorAll('wbr')].length).toBeGreaterThan(0);
    expect(
      [...line().querySelectorAll<HTMLElement>('span[style]')].every(
        (piece) => piece.style.whiteSpace === 'nowrap',
      ),
    ).toBe(true);
    await user.type(name, ' 2');
    expect(line().textContent).toBe(said('vat-lieu-hung-thinh-2'));
    await user.clear(name);
    expect(screen.queryByText(words.signUp.changeAddress)).toBeNull();
  });

  it('opens the address box on "Change", holding the proposal, which then follows what she types and not the name', async () => {
    openApp('/sign-up', { out: true });
    await user.type(await screen.findByLabelText(labelled(words.signUp.name)), 'Hưng Thịnh');

    await userEvent.click(screen.getByRole('button', { name: words.signUp.changeAddress }));

    const box = screen.getByLabelText<HTMLInputElement>(labelled(words.signUp.code));
    expect(box.value).toBe('hung-thinh');
    expect(screen.getByText(words.signUp.codeHint)).toBeTruthy();
    expect(screen.queryByText(words.signUp.changeAddress)).toBeNull();
    await user.type(screen.getByLabelText(labelled(words.signUp.name)), ' Phát');
    expect(box.value).toBe('hung-thinh');
    await user.type(box, '-moi');
    expect(box.value).toBe('hung-thinh-moi');
  });

  it('leaves the address box open and empty where the name holds no Latin letter', async () => {
    openApp('/sign-up', { out: true });

    await user.type(await screen.findByLabelText(labelled(words.signUp.name)), '公司');

    expect(screen.getByLabelText<HTMLInputElement>(labelled(words.signUp.code)).value).toBe('');
    expect(screen.queryByText(words.signUp.changeAddress)).toBeNull();
  });

  it('says an address the rule refuses before anything is sent, one the box was left open on for a name with no Latin letter', async () => {
    const { api } = openApp('/sign-up', { out: true });
    await fill('公司');
    await user.type(screen.getByLabelText(labelled(words.signUp.code)), 'Phu Quy');
    await send();

    expect(await screen.findByText(words.operator.codeInvalid)).toBeTruthy();
    expect(api.signUp).not.toHaveBeenCalled();
  });
});

describe('the password’s rules are ticked as it is typed', () => {
  it('says the one line before the first character, and the five rules from it, ticked as each is met', async () => {
    const { container } = openApp('/sign-up', { out: true });
    const password = await screen.findByLabelText(labelled(words.signUp.password));
    expect(screen.getByText(words.person.passwordHint)).toBeTruthy();
    expect(container.querySelectorAll('[data-met]')).toHaveLength(0);

    await user.type(password, 'g');

    expect(screen.queryByText(words.person.passwordHint)).toBeNull();
    expect(container.querySelectorAll('[data-met]')).toHaveLength(5);
    const first = metRules(container);
    await user.type(password, 'ACH-men-2026!');
    expect(metRules(container)).toBe(5);
    expect(first).toBeLessThan(5);
    await user.clear(password);
    expect(screen.getByText(words.person.passwordHint)).toBeTruthy();
  });

  it('shows what was typed with the eye: there is no second box', async () => {
    openApp('/sign-up', { out: true });

    expect(await screen.findAllByLabelText(labelled(words.signUp.password))).toHaveLength(1);
  });
});

describe('the sign-up page speaks the device’s language', () => {
  /** A device that keeps only what a test tells it, drawn on the app at /sign-up. */
  const drawnWith = (kept: Record<string, string>) => {
    const store = {
      getItem: (key: string) => kept[key] ?? null,
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    const device = createDeviceStore(store);
    drawApp(
      <App
        api={createFakeApi({ device, cue: null })}
        device={device}
        passkeys={createFakePasskeys({ cue: null })}
        build="dev"
        test
      />,
      '/sign-up',
    );
  };

  it('uses the language the person chose, else the one the last boot showed, else credo’s own', async () => {
    drawnWith({ 'credo.language': 'en' });
    expect(await screen.findByRole('heading', { name: words.signUp.title })).toBeTruthy();
    document.body.innerHTML = '';
  });

  it('falls back to the language the last boot showed', async () => {
    drawnWith({ 'credo.shown': 'en' });
    expect(await screen.findByRole('heading', { name: words.signUp.title })).toBeTruthy();
    document.body.innerHTML = '';
  });

  it('and to credo’s own where the device keeps none', async () => {
    drawnWith({});
    expect(await screen.findByRole('heading', { name: DICTIONARIES.vi.signUp.title })).toBeTruthy();
  });
});

describe('the sign-up page sends the form and goes to her own address', () => {
  it('sends the name alone, with the hash of a key its phone made and kept, never a secret, and says what it waits for at her address', async () => {
    const { api, device } = openApp('/sign-up', { out: true });
    await fill();
    await send();

    expect(await screen.findByRole('heading', { name: words.signUp.waitingTitle })).toBeTruthy();
    expect(api.signUp).toHaveBeenCalledOnce();
    const sent = api.signUp.mock.calls[0]?.[0];
    expect(sent).toEqual({
      name: NAME,
      contactName: 'Nguyễn Văn An',
      contactPhone: '0901234567',
      password: GOOD,
      keyHash: expect.stringMatching(/^[0-9a-f]{64}$/) as string,
    });
    // The phone kept the secret for this company, and what was sent is the hash of it.
    const secret = device.signUpKey(CODE);
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(sent?.keyHash).toBe(await sha256Hex(secret ?? ''));
    expect(JSON.stringify(sent)).not.toContain(secret ?? 'x');
    expect(screen.getByText(words.signUp.waitingOwn)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: labelled(words.signUp.name) })).toBeNull();
  });

  it('sends the address only where she chose it', async () => {
    const { api } = openApp('/sign-up', { out: true });
    await user.type(await screen.findByLabelText(labelled(words.signUp.name)), NAME);
    await userEvent.click(screen.getByRole('button', { name: words.signUp.changeAddress }));
    await userEvent.clear(screen.getByLabelText(labelled(words.signUp.code)));
    await user.type(screen.getByLabelText(labelled(words.signUp.code)), ' Mine-Co ');
    await user.type(screen.getByLabelText(labelled(words.signUp.contactName)), 'An');
    await user.type(screen.getByLabelText(labelled(words.signUp.contactPhone)), '0901 234 567');
    await user.type(screen.getByLabelText(labelled(words.signUp.password)), GOOD);
    await send();

    expect(await screen.findByRole('heading', { name: words.signUp.waitingTitle })).toBeTruthy();
    expect(api.signUp.mock.calls[0]?.[0]).toMatchObject({ code: 'mine-co', name: NAME });
  });

  it('ends on her company’s address, so that the page it opens on is that company’s, and the address bar holds no key', async () => {
    const { device } = openApp('/sign-up', { out: true });
    await fill();
    await send();

    expect(await screen.findByRole('heading', { name: words.signUp.waitingTitle })).toBeTruthy();
    expect(device.clientCode()).toBe(CODE);
    expect(document.querySelector('[data-sent-address]')?.textContent).toContain(
      companyOwnAddress(window.location.origin, CODE),
    );
    expect(screen.getByRole('button', { name: new RegExp(words.signUp.copyAddress) })).toBeTruthy();
    expect(screen.getByText(words.signUp.waitingElsewhere)).toBeTruthy();
  });

  it('says an address she chose that is taken on its field, keeps what was typed, and makes no key a second company could use', async () => {
    const { device } = openApp('/sign-up', { out: true });
    await user.type(await screen.findByLabelText(labelled(words.signUp.name)), NAME);
    await userEvent.click(screen.getByRole('button', { name: words.signUp.changeAddress }));
    await userEvent.clear(screen.getByLabelText(labelled(words.signUp.code)));
    await user.type(screen.getByLabelText(labelled(words.signUp.code)), 'hoa-sen');
    await user.type(screen.getByLabelText(labelled(words.signUp.contactName)), 'An');
    await user.type(screen.getByLabelText(labelled(words.signUp.contactPhone)), '0901 234 567');
    await user.type(screen.getByLabelText(labelled(words.signUp.password)), GOOD);
    await send();

    expect(await screen.findByText(words.signUp.taken)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(labelled(words.signUp.code)).value).toBe(
      'hoa-sen',
    );
    expect(device.signUpKey('hoa-sen')).toBeNull();
    expect(screen.queryByRole('heading', { name: words.signUp.waitingTitle })).toBeNull();
  });

  it('opens the address box with its line when every address the name makes is held', async () => {
    const { device } = openApp('/sign-up', {
      out: true,
      override: (spied) => spied.signUp.mockResolvedValueOnce({ kind: 'taken' }),
    });
    await fill();
    expect(screen.queryByLabelText(labelled(words.signUp.code))).toBeNull();

    await send();

    expect(await screen.findByText(words.signUp.taken)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(labelled(words.signUp.code)).value).toBe(CODE);
    expect(screen.queryByText(words.signUp.changeAddress)).toBeNull();
    expect(device.signUpKey(CODE)).toBeNull();
  });

  it('presses twice on a bad network as one request: the same key is sent again', async () => {
    let failed = false;
    const { api } = openApp('/sign-up', {
      out: true,
      override: (spied) =>
        spied.signUp.mockImplementationOnce(() => {
          failed = true;
          return Promise.reject(new TypeError('offline'));
        }),
    });
    await fill();
    await send();
    expect((await screen.findByRole('alert')).textContent).toBe(words.common.unavailable);
    expect(failed).toBe(true);

    await send();

    expect(await screen.findByRole('heading', { name: words.signUp.waitingTitle })).toBeTruthy();
    expect(api.signUp).toHaveBeenCalledTimes(2);
    expect(api.signUp.mock.calls[1]?.[0].keyHash).toBe(api.signUp.mock.calls[0]?.[0].keyHash);
  });

  it('presses twice after a lost answer, nothing changed: one request, the same hash', async () => {
    const { api } = openApp('/sign-up', {
      out: true,
      operator: true,
      override: (spied, was) =>
        spied.signUp.mockImplementationOnce(async (request) => {
          await was.signUp(request);
          throw new TypeError('answer lost');
        }),
    });
    await fill();
    await send();
    expect((await screen.findByRole('alert')).textContent).toBe(words.common.unavailable);

    await send();

    expect(await screen.findByRole('heading', { name: words.signUp.waitingTitle })).toBeTruthy();
    expect(api.signUp.mock.calls[1]?.[0].keyHash).toBe(api.signUp.mock.calls[0]?.[0].keyHash);
    expect(await api.listSignUps()).toHaveLength(2);
  });

  it.each([
    ['her phone', words.signUp.contactPhone, '0912 345 678', 'contactPhone', '0912345678'],
    ['her name', words.signUp.contactName, 'Bình', 'contactName', 'Nguyễn Văn An Bình'],
    ['the password', words.signUp.password, '1', 'password', `${GOOD}1`],
    ['the company’s name', words.signUp.name, 'Hai', 'name', `${NAME} Hai`],
  ])(
    'a change of %s after a lost answer makes a new key, and what she typed last is what is stored',
    async (_what, label, more, field, stored) => {
      const { api } = openApp('/sign-up', {
        out: true,
        operator: true,
        override: (spied, was) =>
          spied.signUp.mockImplementationOnce(async (request) => {
            await was.signUp(request);
            throw new TypeError('answer lost');
          }),
      });
      await fill();
      await send();
      await screen.findByRole('alert');
      const box = screen.getByLabelText(labelled(label));
      if (field === 'contactPhone') await userEvent.clear(box);
      await user.type(box, more);

      await send();

      expect(await screen.findByRole('heading', { name: words.signUp.waitingTitle })).toBeTruthy();
      const hashes = api.signUp.mock.calls.map((call) => call[0].keyHash);
      expect(hashes[1]).not.toBe(hashes[0]);
      const last = api.signUp.mock.calls[1]?.[0] as unknown as Record<string, string>;
      expect(last[field]).toBe(stored);
      const listed = await api.listSignUps();
      expect(listed).toHaveLength(3);
      if (field === 'contactPhone') expect(listed.at(-1)?.contactPhone).toBe(stored);
      if (field === 'contactName') expect(listed.at(-1)?.contactName).toBe(stored);
    },
  );

  it('a change of the address, by "Change" or by typing it, makes a new key as well', async () => {
    const { api } = openApp('/sign-up', {
      out: true,
      override: (spied) => spied.signUp.mockRejectedValueOnce(new TypeError('offline')),
    });
    await fill();
    await send();
    await screen.findByRole('alert');
    await userEvent.click(screen.getByRole('button', { name: words.signUp.changeAddress }));
    await send();
    await screen.findByRole('heading', { name: words.signUp.waitingTitle });

    expect(api.signUp.mock.calls[1]?.[0].keyHash).not.toBe(api.signUp.mock.calls[0]?.[0].keyHash);
  });

  it('says a field refused before anything is sent: a password that fails the rule', async () => {
    const { api } = openApp('/sign-up', { out: true });
    await fill(NAME, '0901 234 567', 'weak');
    await send();

    expect(await screen.findByText(words.person.passwordInvalid)).toBeTruthy();
    expect(api.signUp).not.toHaveBeenCalled();
  });

  it('says a company name of spaces alone is refused before anything is sent', async () => {
    const { api } = openApp('/sign-up', { out: true });
    await fill('   ');
    await send();

    expect(await screen.findByText(words.operator.nameInvalid)).toBeTruthy();
    expect(api.signUp).not.toHaveBeenCalled();
  });

  it('says a missing own name on its field, before anything is sent, a name of one word being a name', async () => {
    const { api } = openApp('/sign-up', { out: true });
    await fill();
    const own = screen.getByLabelText(labelled(words.signUp.contactName));
    await userEvent.clear(own);
    await user.type(own, '   ');
    await send();

    expect(await screen.findByText(words.signUp.contactNameInvalid)).toBeTruthy();
    expect(api.signUp).not.toHaveBeenCalled();
    await userEvent.clear(own);
    await user.type(own, 'Hoa');
    await send();

    expect(await screen.findByRole('heading', { name: words.signUp.waitingTitle })).toBeTruthy();
    expect(api.signUp.mock.calls[0]?.[0].contactName).toBe('Hoa');
  });

  it('says a phone (not 10 or 11 digits from 0) on its own field, before anything is sent', async () => {
    const { api } = openApp('/sign-up', { out: true });
    await fill(NAME, '0901.234');
    await send();

    expect(await screen.findByText(words.phone.invalid)).toBeTruthy();
    expect(screen.queryByText(words.common.unavailable)).toBeNull();
    expect(api.signUp).not.toHaveBeenCalled();
  });

  it('a 400 from the service says something was refused, never that the service is unavailable', async () => {
    openApp('/sign-up', {
      out: true,
      override: (spied) => spied.signUp.mockRejectedValueOnce(new ApiError(400, true)),
    });
    await fill();
    await send();

    expect((await screen.findByRole('alert')).textContent).toBe(words.signUp.refused);
  });

  it('a failure that is no answer at all is said to be unavailable', async () => {
    openApp('/sign-up', {
      out: true,
      override: (spied) => spied.signUp.mockRejectedValueOnce(new TypeError('offline')),
    });
    await fill();
    await send();

    expect((await screen.findByRole('alert')).textContent).toBe(words.common.unavailable);
  });

  it('a 401 on the sign-up, which has no session to end, is said as the service being unavailable', async () => {
    openApp('/sign-up', {
      out: true,
      override: (spied) => spied.signUp.mockRejectedValueOnce(new ApiError(401)),
    });
    await fill();
    await send();

    expect((await screen.findByRole('alert')).textContent).toBe(words.common.unavailable);
  });

  it('says a full queue where the BFF answers 503, and any other failure as the service being unavailable, each keeping the form', async () => {
    openApp('/sign-up', { out: true, cue: 'signUp:503' });
    await fill();
    await send();

    expect((await screen.findByRole('alert')).textContent).toBe(words.signUp.full);
    expect(screen.getByRole('button', { name: words.signUp.submit })).toBeTruthy();
    await send();
    expect(await screen.findByRole('heading', { name: words.signUp.waitingTitle })).toBeTruthy();
  });

  it('a request that fails otherwise is said to be unavailable', async () => {
    openApp('/sign-up', { out: true, cue: 'signUp:403' });
    await fill();
    await send();

    expect((await screen.findByRole('alert')).textContent).toBe(words.common.unavailable);
  });
});

describe('the walk spec’s sign-up screens, replayed on the real router', () => {
  it('WK6: the walk’s link that names no company shows the unknown screen titled at level 2', async () => {
    openApp('/login?client-code=no-such-company', {
      out: true,
      override: (spied) => {
        spied.getConfig.mockRejectedValue(new ApiError(404, true));
      },
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.unknownClient.title }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Credo');
  });

  it('WK6: the address of a company waiting shows its screen, for anybody who holds no key', async () => {
    openApp('/login?client-code=son-ha', { out: true });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.signUp.waitingTitle }),
    ).toBeTruthy();
    expect(screen.getByText(words.signUp.waitingText)).toBeTruthy();
    expect(screen.queryByText(words.signUp.waitingOwn)).toBeNull();
  });
});

describe('16: the boot draws the waiting screen where the 404 says waiting, and the unknown one otherwise', () => {
  it('draws "waiting for approval" with no form and no link where the settings answer 404 marked waiting', async () => {
    openApp('/', {
      out: true,
      override: (spied) => {
        spied.getConfig.mockRejectedValue(new ApiError(404, true, null, SIGN_UP_WAITING));
      },
    });

    expect(await screen.findByRole('heading', { name: words.signUp.waitingTitle })).toBeTruthy();
    expect(screen.getByText(words.signUp.waitingText)).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('draws the unknown screen, with its link to sign a company up, for any other 404', async () => {
    openApp('/', {
      out: true,
      override: (spied) => {
        spied.getConfig.mockRejectedValue(new ApiError(404, true));
      },
    });

    expect(await screen.findByRole('heading', { name: words.unknownClient.title })).toBeTruthy();
    expect(screen.getByRole('link', { name: words.signUp.title }).getAttribute('href')).toBe(
      '/sign-up',
    );
    expect(screen.queryByRole('heading', { name: words.signUp.waitingTitle })).toBeNull();
  });
});
