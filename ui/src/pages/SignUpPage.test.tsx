import { SIGN_UP_WAITING } from '@credo/shared';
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
const NAME = 'Gạch Men Phú Quý';
const CODE = 'gach-men-phu-quy';
/** A label that carries a star is found by its word inside it, as the dictionary spells it. */
const labelled = (word: string) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

/** The three boxes, typed as a person types them. */
async function fill(name = ` ${NAME} `, phone = '0901 234 567') {
  await user.type(await screen.findByLabelText(labelled(words.signUp.name)), name);
  await user.type(screen.getByLabelText(labelled(words.signUp.contactName)), ' Nguyễn Văn An ');
  await user.type(screen.getByLabelText(labelled(words.signUp.contactPhone)), phone);
}
const send = () => userEvent.click(screen.getByRole('button', { name: words.signUp.submit }));

describe('the sign-up page opens at any address, before any company’s boot', () => {
  it('draws three boxes on credo’s own card at /sign-up: no box for an address and none for a password, and asks no company anything', async () => {
    const { api } = openApp('/sign-up', { out: true });

    expect(await screen.findByRole('heading', { level: 2, name: words.signUp.title })).toBeTruthy();
    expect(screen.getByText(words.signUp.intro)).toBeTruthy();
    expect(screen.getAllByRole('textbox')).toHaveLength(3);
    expect(screen.getByLabelText(labelled(words.signUp.name))).toBeTruthy();
    expect(screen.getByLabelText(labelled(words.signUp.contactName))).toBeTruthy();
    expect(screen.getByLabelText(labelled(words.signUp.contactPhone))).toBeTruthy();
    expect(screen.getByText(words.signUp.phoneHint)).toBeTruthy();
    expect(screen.queryByLabelText(/Password/i)).toBeNull();
    expect(document.querySelector('[data-proposal]')).toBeNull();
    expect(document.querySelector('[data-web-address]')).toBeNull();
    for (const call of ['getConfig', 'me', 'signIn'] as const) {
      expect(api[call], call).not.toHaveBeenCalled();
    }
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

describe('the sign-up page sends the form and goes to her company’s address', () => {
  it('sends the three boxes alone, and says at her company’s address what it waits for', async () => {
    const { api, device } = openApp('/sign-up', { out: true });
    await fill();
    await send();

    expect(await screen.findByRole('heading', { name: words.signUp.waitingTitle })).toBeTruthy();
    expect(api.signUp).toHaveBeenCalledOnce();
    expect(api.signUp.mock.calls[0]?.[0]).toEqual({
      name: NAME,
      contactName: 'Nguyễn Văn An',
      contactPhone: '0901234567',
    });
    expect(device.clientCode()).toBe(CODE);
    expect(screen.getByText(words.signUp.waitingText)).toBeTruthy();
    expect(document.querySelector('[data-web-address]')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('says every address the name makes held under the name, and keeps what was typed', async () => {
    openApp('/sign-up', { out: true, cue: 'signUp:409' });
    await fill();

    await send();

    expect(await screen.findByText(words.signUp.taken)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(labelled(words.signUp.name)).value).toBe(
      ` ${NAME} `,
    );
    expect(screen.queryByRole('heading', { name: words.signUp.waitingTitle })).toBeNull();
  });

  it('says a name with no Latin letter under the name before anything is sent', async () => {
    const { api } = openApp('/sign-up', { out: true });
    await fill('公司 123');

    await send();

    expect(await screen.findByText(words.signUp.nameNoLetter)).toBeTruthy();
    expect(api.signUp).not.toHaveBeenCalled();
  });

  it('presses twice on a bad network as one request: the same boxes are sent again, and one waits', async () => {
    const { api } = openApp('/sign-up', {
      out: true,
      override: (spied) => spied.signUp.mockRejectedValueOnce(new TypeError('offline')),
    });
    await fill();
    await send();
    expect((await screen.findByRole('alert')).textContent).toBe(words.common.unavailable);

    await send();

    expect(await screen.findByRole('heading', { name: words.signUp.waitingTitle })).toBeTruthy();
    expect(api.signUp).toHaveBeenCalledTimes(2);
    expect(api.signUp.mock.calls[1]?.[0]).toEqual(api.signUp.mock.calls[0]?.[0]);
  });

  it('presses twice after a lost answer, nothing changed: one request waits', async () => {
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
    expect(await api.listSignUps()).toHaveLength(2);
  });

  it('says a field refused before anything is sent: a company name of spaces alone', async () => {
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
  it('the walk’s link that names no company shows the unknown screen titled at level 2', async () => {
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

  it('the address of a company waiting shows its screen, the same for anybody', async () => {
    openApp('/login?client-code=son-ha', { out: true });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.signUp.waitingTitle }),
    ).toBeTruthy();
    expect(screen.getByText(words.signUp.waitingText)).toBeTruthy();
    expect(screen.getByRole('button', { name: words.signUp.waitingOpen })).toBeTruthy();
  });
});

describe('the boot draws the waiting screen where the 404 says waiting, and the unknown one otherwise', () => {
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
