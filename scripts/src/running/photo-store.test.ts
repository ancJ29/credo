import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { photoAddress } from '@credo/bff/photo-store';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signStoreCall } from '../photo-sweep';
import {
  createPhotoStore,
  FORGETTING_SINK,
  newPhotoKey,
  type PhotoStoreSettings,
  sendPicture,
} from './photo-store';

const APP = 'http://localhost:4000';
const NOW = Date.UTC(2026, 10, 14, 9, 0, 0);
const BYTES = Buffer.from('a picture');
let clock = NOW;
const key = newPhotoKey();
const stand = createPhotoStore({
  keyId: key.keyId,
  secret: key.secret,
  allowedOrigin: () => APP,
  now: () => clock,
});
let settings: PhotoStoreSettings;

beforeAll(async () => {
  await new Promise<void>((resolve) => stand.server.listen(0, '127.0.0.1', resolve));
  settings = stand.settingsAt((stand.server.address() as AddressInfo).port);
});
afterAll(() => new Promise((resolve) => stand.server.close(resolve)));

const putAddress = (name: string, at = NOW, bytes = BYTES.length, store = settings) =>
  photoAddress(store, name, at, { type: 'image/jpeg', bytes });
const put = (address: string, body: Buffer = BYTES, headers: Record<string, string> = {}) =>
  fetch(address, { method: 'PUT', headers: { 'content-type': 'image/jpeg', ...headers }, body });

describe('the stand-in for the photo bucket', () => {
  it('keeps a picture sent to a signed address and gives it back at a signed read address, with its type', async () => {
    const sent = await put(putAddress('one/a b.jpg'));
    expect(sent.status).toBe(200);
    const read = await fetch(photoAddress(settings, 'one/a b.jpg', NOW));
    expect(read.status).toBe(200);
    expect(read.headers.get('content-type')).toBe('image/jpeg');
    expect(Buffer.from(await read.arrayBuffer())).toEqual(BYTES);
    expect(stand.size()).toBeGreaterThan(0);
  });

  it('refuses an expired address, a wrong signature and a longer body than signed, each a 403 that keeps nothing', async () => {
    const before = stand.size();
    clock = NOW + 301_000;
    expect((await put(putAddress('late.jpg'))).status).toBe(403);
    expect((await fetch(photoAddress(settings, 'one/a b.jpg', NOW))).status).toBe(403);
    clock = NOW;
    const address = putAddress('forged.jpg');
    expect((await put(address.replace(/.$/, (c) => (c === '0' ? '1' : '0')))).status).toBe(403);
    // the same address, a longer body than the signed length: the length header is another one
    expect((await put(putAddress('long.jpg'), Buffer.from('a picture, longer'))).status).toBe(403);
    // another type than the signed one, another name than the signed one, another key
    expect((await put(putAddress('type.jpg'), BYTES, { 'content-type': 'image/png' })).status).toBe(
      403,
    );
    expect((await put(putAddress('x.jpg').replace('x.jpg', 'y.jpg'))).status).toBe(403);
    const other = { ...settings, keySecret: 'another-secret' };
    expect((await put(putAddress('key.jpg', NOW, BYTES.length, other))).status).toBe(403);
    // an address with no signature at all
    expect((await fetch(`${settings.url}/one/a%20b.jpg`)).status).toBe(403);
    // a PUT's address read as a GET, and a date or a length that is no number
    expect((await fetch(putAddress('get.jpg'))).status).toBe(403);
    expect(
      (await fetch(photoAddress(settings, 'late.jpg', NOW).replace('Expires=300', 'Expires=x')))
        .status,
    ).toBe(403);
    expect(stand.size()).toBe(before);
  });

  it('answers a 404 for a signed read of a name nothing was sent to, and a 405 for any method but PUT and GET', async () => {
    expect((await fetch(photoAddress(settings, 'none.jpg', NOW))).status).toBe(404);
    const address = photoAddress(settings, 'one/a b.jpg', NOW);
    expect((await fetch(address, { method: 'DELETE' })).status).toBe(405);
  });

  it('answers the preflight of the app’s own address as the bucket will: PUT and GET, the content-type header; another address is refused', async () => {
    const asked = (origin: string) =>
      fetch(putAddress('pre.jpg'), {
        method: 'OPTIONS',
        headers: {
          origin,
          'access-control-request-method': 'PUT',
          'access-control-request-headers': 'content-type',
        },
      });
    const allowed = await asked(APP);
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get('access-control-allow-origin')).toBe(APP);
    expect(allowed.headers.get('access-control-allow-methods')).toBe('PUT, GET');
    expect(allowed.headers.get('access-control-allow-headers')).toBe('content-type');
    const refused = await asked('http://evil.test');
    expect(refused.status).toBe(403);
    expect(refused.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('lets the app’s page read each answer, and no other page', async () => {
    const own = await fetch(photoAddress(settings, 'one/a b.jpg', NOW), {
      headers: { origin: APP },
    });
    expect(own.headers.get('access-control-allow-origin')).toBe(APP);
    const stranger = await fetch(photoAddress(settings, 'one/a b.jpg', NOW), {
      headers: { origin: 'http://evil.test' },
    });
    expect(stranger.status).toBe(200);
    expect(stranger.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('keeps a picture the seed hands in by the path of its address, read back by a fresh one', async () => {
    stand.keep(putAddress('seeded/b.jpg', Date.UTC(2026, 0, 1)), BYTES, 'image/jpeg');
    const read = await fetch(photoAddress(settings, 'seeded/b.jpg', NOW));
    expect(read.status).toBe(200);
    expect(Buffer.from(await read.arrayBuffer())).toEqual(BYTES);
  });

  it('sendPicture asks for the picture’s own length as a JPEG with the delivery’s time as its own, then keeps its bytes at the address', async () => {
    const asks: unknown[] = [];
    const kept: [string, Buffer, string][] = [];
    const png = `data:image/png;base64,${BYTES.toString('base64')}`;
    const id = await sendPicture(
      { store: settings, keep: (...args) => void kept.push(args) },
      png,
      1_766_100_000_000,
      (body) => {
        asks.push(body);
        return Promise.resolve('http://store.test/x');
      },
    );
    expect(asks).toEqual([
      {
        id: expect.stringMatching(/^[0-9A-Z]{26}$/) as string,
        type: 'image/jpeg',
        bytes: BYTES.length,
        takenAt: 1_766_100_000_000,
        source: 'camera',
      },
    ]);
    expect(kept).toEqual([['http://store.test/x', BYTES, 'image/jpeg']]);
    // it gives the id the ask carried, which the delivery names to keep the photo
    expect((asks[0] as { id: string }).id).toBe(id);
    expect(FORGETTING_SINK.keep('http://store.test/x', BYTES, 'image/jpeg')).toBeUndefined();
  });

  it('sendPicture given a point says the picture was taken there, at the delivery’s time', async () => {
    const asks: { place?: unknown }[] = [];
    await sendPicture(
      FORGETTING_SINK,
      `data:image/png;base64,${BYTES.toString('base64')}`,
      1_766_100_000_000,
      (body) => {
        asks.push(body);
        return Promise.resolve('http://store.test/x');
      },
      { lat: 10.7769, lng: 106.7009 },
    );
    expect(asks[0].place).toEqual({
      lat: 10.7769,
      lng: 106.7009,
      accuracy: 12,
      at: 1_766_100_000_000,
    });
  });
});

describe('the stand-in over a folder', () => {
  it('keeps each picture there, so one made again over the folder still gives it, and none it never had', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'credo-photos-'));
    const over = () =>
      createPhotoStore({
        keyId: key.keyId,
        secret: key.secret,
        allowedOrigin: () => APP,
        now: () => NOW,
        folder,
      });
    const stands = [over(), over()];
    const at = async (stand: (typeof stands)[number]) => {
      await new Promise<void>((resolve) => stand.server.listen(0, '127.0.0.1', resolve));
      return stand.settingsAt((stand.server.address() as AddressInfo).port);
    };
    try {
      const first = await at(stands[0]);
      expect((await put(putAddress('kept.jpg', NOW, BYTES.length, first))).status).toBe(200);
      stands[0].keep(photoAddress(first, 'seeded.jpg', NOW), Buffer.from('a\nb'), 'image/jpeg');
      expect(stands[0].size()).toBe(2);
      const again = await at(stands[1]);
      for (const [name, bytes] of [
        ['kept.jpg', 'a picture'],
        ['seeded.jpg', 'a\nb'],
      ]) {
        const read = await fetch(photoAddress(again, name, NOW));
        expect([read.status, read.headers.get('content-type'), await read.text()]).toEqual([
          200,
          'image/jpeg',
          bytes,
        ]);
      }
      expect((await fetch(photoAddress(again, 'never.jpg', NOW))).status).toBe(404);
      // and a delete, as the sweep signs one, takes the picture out of the folder
      const url = `${first.url}/kept.jpg`;
      const headers = signStoreCall({
        method: 'DELETE',
        url,
        keyId: key.keyId,
        keySecret: key.secret,
        region: 'auto',
        now: new Date(NOW),
      });
      expect((await fetch(url, { method: 'DELETE', headers })).status).toBe(204);
      expect((await fetch(photoAddress(first, 'kept.jpg', NOW))).status).toBe(404);
      expect(stands[0].size()).toBe(1);
    } finally {
      for (const stand of stands) await new Promise((resolve) => stand.server.close(resolve));
      await rm(folder, { recursive: true, force: true });
    }
  });
});
