import { DEFAULT_LINE } from '@credo/shared';
import { photoAddressRequestOf } from '@credo/shared';
import { DEMO_OWN_LINE } from '@credo/shared/demo';
import { versionAt } from '../tests/deliveries';
import { personOf } from '../tests/staff';
import {
  DEMO_CODE,
  DEMO_DELIVERIES,
  DEMO_EMPLOYEES,
  DEMO_OPERATOR_ID,
  DEMO_TODAY,
  DEMO_WALK_PROOF,
} from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { drawApp } from '../tests/render';
import { ApiError } from './api';
import { DICTIONARIES } from './i18n';
import { PasskeyNotGiven } from './passkeys';
import { App, sceneParts } from './scene';

describe('a scene’s parts', () => {
  it('put the app on the demo company, signed in as the root and speaking the language asked', async () => {
    const { api, device } = sceneParts({ language: 'vi' });

    expect(device.clientCode()).toBe(DEMO_CODE);
    expect(device.language()).toBe('vi');
    expect(device.authId()).toBe('fake.session');
    expect((await api.me()).user).toMatchObject({ name: 'root', root: true });
  });

  it('sign a data-set person in by their code, as that person and no other', async () => {
    const { api, device } = sceneParts({ as: 'EMP-0001', language: 'en' });

    expect(device.language()).toBe('en');
    expect(device.authId()).toBe(`fake.session.${DEMO_EMPLOYEES[0]?.id}`);
    expect((await api.me()).user).toMatchObject({ name: 'Nguyễn Thị Lan', root: false });
  });

  it('stamp what a scene records with the data set’s day at ten, whatever the clock says', async () => {
    const { api } = sceneParts({ as: 'EMP-0005', language: 'en' });
    const waiting = DEMO_DELIVERIES.find(
      (one) => one.day === DEMO_TODAY && one.driver.code === 'EMP-0005' && one.state === 'waiting',
    )!;
    const asked = await api.askPhotoAddress(waiting.id, photoAddressRequestOf(DEMO_WALK_PROOF));
    await api.putPhoto(asked.kind === 'address' ? asked.url : '', DEMO_WALK_PROOF);
    const done = await api.deliver(waiting.id, {
      version: await versionAt(api, DEMO_TODAY, waiting.id),
    });

    expect(done.kind === 'done' && done.doc.record.deliveredAt).toBe(
      Date.parse(`${DEMO_TODAY}T10:00:00Z`),
    );
    // the page's own clock, which stamps a photo as it is taken, reads the same time
    expect(sceneParts({ language: 'en' }).now()).toBe(Date.parse(`${DEMO_TODAY}T10:00:00Z`));
  });

  it('put a company that says who presses some steps, where the scene asks for one', async () => {
    const said = await sceneParts({ language: 'vi', presses: true }).api.getPresses();
    const none = await sceneParts({ language: 'vi' }).api.getPresses();

    expect(Object.keys(said.presses)).not.toEqual([]);
    expect(none.presses).toEqual({});
  });

  it('sign the operator in, with a handle kept apart from the root’s, when asked', async () => {
    const operator = sceneParts({ operator: true, language: 'en' });
    expect(operator.device.operatorAuthId()).toBe('fake.operator');
    expect(await operator.api.operatorMe()).toEqual({
      operator: { id: DEMO_OPERATOR_ID, name: 'operator' },
    });

    expect(sceneParts({ language: 'en' }).device.operatorAuthId()).toBeNull();
  });

  it('hand a chosen picture back as it is, as a data URL: the stand-in for what makes a photo small', async () => {
    const { shrink } = sceneParts({ language: 'en' });
    const bytes = [137, 80, 78, 71, 13, 10, 26, 10];
    const file = new File([new Uint8Array(bytes)], 'photo.png', { type: 'image/png' });

    expect(await shrink(file)).toBe(`data:image/png;base64,${btoa(String.fromCharCode(...bytes))}`);
  });

  it('give the camera a still picture of the data set’s that a shot of it hands back, and the place a fixed point', async () => {
    const { shrink, camera, place } = sceneParts({ language: 'en' });

    const feed = await camera();
    expect(feed.still).toBe(DEMO_WALK_PROOF);
    expect(feed.show(document.createElement('video'))).toBeUndefined();
    expect(feed.stop()).toBeUndefined();
    expect(await shrink(document.createElement('video'))).toBe(DEMO_WALK_PROOF);
    expect(await place()).toEqual({
      place: { lat: 10.7769, lng: 106.7009, accuracy: 20, at: 0 },
    });
  });

  it('refuse a code the data set does not hold, naming it', () => {
    expect(() => sceneParts({ as: 'EMP-9999', language: 'en' })).toThrow(
      'no EMP-9999 in the data set',
    );
  });

  it('carry the device’s passkeys, faked, with the authenticator’s cue', async () => {
    const { passkeys } = sceneParts({ cue: 'passkey:notGiven', language: 'en' });

    await expect(passkeys.authenticate({ challenge: 'c' })).rejects.toBeInstanceOf(PasskeyNotGiven);
    await expect(passkeys.authenticate({ challenge: 'c' })).resolves.toMatchObject({
      type: 'public-key',
    });
  });

  it('carry a cue, which makes the call it names answer its status once', async () => {
    const { api } = sceneParts({ cue: 'getConfig:503', language: 'en' });

    await expect(api.getConfig()).rejects.toBeInstanceOf(ApiError);
    expect((await api.getConfig()).config.name).toBe('Minh Phát');
  });

  it('make each call a fake of its own, so one scene’s changes are another’s no more', async () => {
    const first = sceneParts({ language: 'en' }).api;
    const second = sceneParts({ language: 'en' }).api;
    const id = DEMO_EMPLOYEES[5]?.id ?? '';
    const read = await personOf(first, id);
    await first.archiveEmployee(id, read.version);

    expect((await personOf(second, id)).employee.archived).toBe(false);
  });

  it('draw the door without its QR code button when QR is off, and with it when it is not', async () => {
    const words = DICTIONARIES.en;
    const door = async (noQr: boolean) => {
      const { api, device, passkeys, build } = sceneParts({ out: true, noQr, language: 'en' });
      const drawn = drawApp(
        <App api={api} device={device} passkeys={passkeys} build={build} test />,
        '/',
      );
      await screen.findByRole('button', { name: words.auth.passkey });
      return drawn;
    };

    const off = await door(true);
    expect(screen.queryByRole('button', { name: words.qrScan.button })).toBeNull();
    off.unmount();

    await door(false);
    expect(await screen.findByRole('button', { name: words.qrScan.button })).toBeTruthy();
  });

  it('hand over the whole app', () => {
    expect(typeof App).toBe('function');
  });

  it('draw the app with the look it is given: its colour scheme fixed, on the element asked', async () => {
    const holder = document.createElement('div');
    document.documentElement.removeAttribute('data-mantine-color-scheme');
    const { api, device, passkeys, build } = sceneParts({ language: 'en' });

    drawApp(
      <App
        api={api}
        device={device}
        passkeys={passkeys}
        build={build}
        look={{ scheme: 'light', root: () => holder }}
        test
      />,
      '/staff',
    );

    expect(
      await screen.findByRole('heading', { level: 2, name: DICTIONARIES.en.staff.title }),
    ).toBeTruthy();
    expect(holder.getAttribute('data-mantine-color-scheme')).toBe('light');
    // the page's own element is left alone, both while the app boots and once it is drawn
    expect(document.documentElement.getAttribute('data-mantine-color-scheme')).toBeNull();
  });
});

describe('a scene’s steps', () => {
  it('are credo’s default line, or the second company’s when asked', async () => {
    const plain = await sceneParts({ language: 'en' }).api.getFlowSetup();
    expect(plain.line).toEqual(DEFAULT_LINE);
    expect(
      (await sceneParts({ ownStatuses: true, language: 'en' }).api.getFlowSetup()).line,
    ).toEqual(DEMO_OWN_LINE);
  });
});
