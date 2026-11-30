import { LOCAL_PASSKEY_META, LOCAL_PASSKEY_PATH } from '@credo/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withLocalPasskey } from './localPasskeys';
import { PasskeyNotGiven, type Passkeys } from './passkeys';

const ID = 'local-credential-id';
const credential = {
  id: ID,
  rawId: ID,
  type: 'public-key' as const,
  response: { signature: 's' },
  clientExtensionResults: {},
};
const fromDevice = { ...credential, id: 'device' };

const pageWith = (content: string | null) =>
  ({
    querySelector: (selector: string) =>
      content !== null && selector === `meta[name="${LOCAL_PASSKEY_META}"]`
        ? { getAttribute: (name: string) => (name === 'content' ? content : null) }
        : null,
  }) as unknown as Pick<Document, 'querySelector'>;
const LOCAL = { protocol: 'http:', hostname: 'localhost' };

const setup = (
  reply: { ok: boolean; status: number; body?: unknown } = {
    ok: true,
    status: 200,
    body: credential,
  },
) => {
  const device: Passkeys = {
    register: vi.fn(() => Promise.resolve(fromDevice as never)),
    authenticate: vi.fn(() => Promise.resolve(fromDevice)),
  };
  const send = vi.fn(() =>
    Promise.resolve({
      ok: reply.ok,
      status: reply.status,
      json: () => Promise.resolve(reply.body),
    } as Response),
  );
  return { device, send: send as unknown as typeof fetch, sent: send };
};

describe('the local passkey door', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks the front through the global fetch when no send is given', async () => {
    const { device, sent } = setup();
    vi.stubGlobal('fetch', sent);
    const door = withLocalPasskey(pageWith(ID), LOCAL, device);

    const options = { challenge: 'c0' };
    await expect(door.authenticate(options)).resolves.toEqual(credential);

    expect(sent).toHaveBeenCalledExactlyOnceWith(LOCAL_PASSKEY_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(options),
    });
  });

  it('answers a sign-in and a touch naming the meta’s id from the front, and never asks the device', async () => {
    const { device, send, sent } = setup();
    const door = withLocalPasskey(pageWith(ID), LOCAL, device, send);

    const signIn = { challenge: 'c1' };
    const touch = {
      challenge: 'c2',
      allowCredentials: [{ id: 'other' }, { id: ID, type: 'public-key' }],
    };
    for (const options of [signIn, { challenge: 'c3', allowCredentials: [] }, touch]) {
      await expect(door.authenticate(options)).resolves.toEqual(credential);
    }

    expect(sent).toHaveBeenCalledTimes(3);
    expect(sent).toHaveBeenLastCalledWith(LOCAL_PASSKEY_PATH, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(touch),
    });
    expect(device.authenticate).not.toHaveBeenCalled();
  });

  it('keeps the device’s own door beside it, for a company’s door, which the front never answers', () => {
    const { device, send } = setup();

    expect(withLocalPasskey(pageWith(ID), LOCAL, device, send).device).toBe(device);
  });

  it('sends a touch naming only other passkeys, a list that does not parse, and every register to the device', async () => {
    const { device, send, sent } = setup();
    const door = withLocalPasskey(pageWith(ID), LOCAL, device, send);

    await expect(
      door.authenticate({ challenge: 'c', allowCredentials: [{ id: 'other-operator' }] }),
    ).resolves.toEqual(fromDevice);
    await expect(
      door.authenticate({ challenge: 'c', allowCredentials: 'nonsense' }),
    ).resolves.toEqual(fromDevice);
    for (const allowCredentials of [[{ type: 'public-key' }], [{ id: 7 }], [null]]) {
      await expect(door.authenticate({ challenge: 'c', allowCredentials })).resolves.toEqual(
        fromDevice,
      );
    }
    await door.register({ challenge: 'c', user: { id: 'u' } });

    expect(device.authenticate).toHaveBeenCalledTimes(5);
    expect(device.register).toHaveBeenCalledOnce();
    expect(sent).not.toHaveBeenCalled();
  });

  it('Guard: refuses the meta off a local address and with no meta, and is then the device’s door itself', () => {
    const { device, send } = setup();
    for (const at of [
      { protocol: 'https:', hostname: 'app.example' },
      { protocol: 'https:', hostname: 'localhost' },
      { protocol: 'http:', hostname: '127.0.0.1' },
      { protocol: 'http:', hostname: 'localhost.example' },
    ]) {
      expect(withLocalPasskey(pageWith(ID), at, device, send), at.hostname).toBe(device);
    }
    expect(withLocalPasskey(pageWith(null), LOCAL, device, send)).toBe(device);
    expect(withLocalPasskey(pageWith(''), LOCAL, device, send)).toBe(device);
  });

  it('is an error, not “not given”, when the front answers 500 or an answer that is no passkey', async () => {
    const down = setup({ ok: false, status: 500 });
    const failing = withLocalPasskey(pageWith(ID), LOCAL, down.device, down.send);
    const error = await failing.authenticate({ challenge: 'c' }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(PasskeyNotGiven);
    expect((error as Error).message).toContain('500');

    const bad = setup({ ok: true, status: 200, body: { nothing: true } });
    await expect(
      withLocalPasskey(pageWith(ID), LOCAL, bad.device, bad.send).authenticate({ challenge: 'c' }),
    ).rejects.not.toBeInstanceOf(PasskeyNotGiven);
    expect(down.device.authenticate).not.toHaveBeenCalled();
  });
});
