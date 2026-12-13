import {
  type ConfigDoc,
  NO_PICTURES,
  PLAIN_KEY_HEADER,
  scrambleJson,
  type TenantConfig,
  tunnelAnswerSchema,
  tunnelRequestSchema,
  unscrambleJson,
} from '@credo/shared';
import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { drawApp } from '../tests/render';
import { noPasskeys } from '../tests/unused';
import { createApi } from './api';
import { App } from './App';
import { createDeviceStore } from './device';
import { DICTIONARIES } from './i18n';
import { tunnelFetch } from './tunnel';

const config: TenantConfig = {
  name: 'Minh Phát',
  colour: '#2f7d6d',
  whiteHeader: false,
  whiteMenu: false,
  menuIcons: false,
  languages: ['vi', 'en'],
  defaultLanguage: 'en',
  formattedName: '',
  description: '',
};
const doc: ConfigDoc = { config, version: 'v1', pictures: NO_PICTURES };

const memory = (initial: Record<string, string>) => {
  const kept = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
};

/** The app on a device linked to a company, calling a BFF that answers its settings: every call
 * it makes is kept as it crossed the network. When `through` is set the app's fetch is the
 * tunnel's, and the BFF behind it opens each call as the real one does. */
async function opened(through: boolean, plainPage = false, plainKey: string | null = null) {
  const crossed: { url: string; method: string | undefined; body: unknown }[] = [];
  const inside: string[] = [];
  let flying = 0;
  const network: typeof fetch = async (input, init = {}) => {
    flying += 1;
    try {
      return await answered(input, init);
    } finally {
      flying -= 1;
    }
  };
  const answered: typeof fetch = async (input, init = {}) => {
    const url = input as string;
    crossed.push({ url, method: init.method, body: init.body });
    // An `on` stand-in answers a plain call to the app with a 406, as the BFF does, unless it carries the key.
    if (plainKey !== null && url !== '/api/request') {
      const sent = new Headers(init.headers).get(PLAIN_KEY_HEADER);
      if (sent !== plainKey) return new Response('{}', { status: 406 });
      inside.push(`${init.method} ${url}`);
      return Response.json(doc);
    }
    if (plainPage && url !== '/api/request') return new Response('{}', { status: 406 });
    if (!through) {
      inside.push(`${init.method} ${url}`);
      return Response.json(doc);
    }
    const call = tunnelRequestSchema.parse(await unscrambleJson(init.body as Uint8Array));
    inside.push(`${call.method} ${call.path}`);
    const answer = tunnelAnswerSchema.parse({
      status: 200,
      type: 'application/json',
      text: JSON.stringify(doc),
    });
    return new Response(Buffer.from(await scrambleJson(answer, new Uint8Array(16))));
  };
  const device = createDeviceStore(memory({ 'credo.client': 'minh-phat' }), undefined);
  const api = createApi({
    deviceId: device.deviceId,
    clientCode: device.clientCode,
    authId: device.authId,
    operatorAuthId: device.operatorAuthId,
    fetch: plainKey
      ? tunnelFetch(network, 'on', location.origin, plainKey)
      : plainPage
        ? tunnelFetch(network, 'off', location.origin)
        : through
          ? tunnelFetch(network, 'on', location.origin)
          : network,
  });
  drawApp(<App api={api} device={device} passkeys={noPasskeys} build="dev" test />);
  expect(await screen.findByLabelText(new RegExp(DICTIONARIES.en.auth.username))).toBeTruthy();
  // The sign-in screen goes on asking (its passkey options, its methods) after its form shows: the
  // test ends only when every call is answered and its state set, never with one still in flight
  // to settle once the page is gone.
  await waitFor(() => expect(flying).toBe(0));
  await act(async () => {});
  return { crossed, inside };
}

describe('the app, over the tunnel or not', () => {
  it('on, every call it makes to reach the sign-in screen is the tunnel’s one POST, and the call inside is the settings read', async () => {
    const { crossed, inside } = await opened(true);

    expect(crossed.length).toBeGreaterThan(0);
    for (const one of crossed) {
      expect(one.url).toBe('/api/request');
      expect(one.method).toBe('POST');
      expect(one.body).toBeInstanceOf(Uint8Array);
    }
    // Whatever else the screen asks as it opens, the first call is the settings read.
    // The far side opens each call after it crossed, so the record of what was inside follows the crossing.
    await waitFor(() => expect(inside).toHaveLength(crossed.length));
    expect(inside[0]).toBe('GET /api/config');
  });

  it('off, every call names its real path', async () => {
    const { crossed, inside } = await opened(false);

    expect(crossed[0]?.url).toBe('/api/config');
    for (const one of crossed) {
      expect(one.url).toMatch(/^\/api\/(?!request)/);
      expect(one.body).not.toBeInstanceOf(Uint8Array);
    }
    expect(inside[0]).toBe('GET /api/config');
  });

  it('a plain page against an `on` stand-in heals: its first call meets a 406, goes again sealed, and the sign-in screen shows', async () => {
    const { crossed, inside } = await opened(true, true);

    expect(crossed[0]?.url).toBe('/api/config');
    expect(crossed[1]?.url).toBe('/api/request');
    for (const one of crossed.slice(1)) expect(one.url).toBe('/api/request');
    await waitFor(() => expect(inside.length).toBeGreaterThan(0));
    expect(inside[0]).toBe('GET /api/config');
  });

  it('on, with a plain key kept, reaches the sign-in screen by plain calls alone, each with the key', async () => {
    const { crossed, inside } = await opened(true, false, 'b2'.repeat(32));

    expect(crossed.length).toBeGreaterThan(0);
    for (const one of crossed) {
      expect(one.url).toMatch(/^\/api\/(?!request)/);
      expect(one.body).not.toBeInstanceOf(Uint8Array);
    }
    expect(inside[0]).toBe('GET /api/config');
  });
});
