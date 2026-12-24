import { describe, expect, it } from 'vitest';
import { runStack } from './cli';
import { bffEnvironment } from './stack';

const settings = {
  port: 4000,
  cStorageUrl: 'http://127.0.0.1:4001',
  internalAccessKey: 'internal',
  service: { code: 'demo', accessKey: 'service' },
  audit: { url: 'http://127.0.0.1:4003', key: 'audit-key' },
  appOrigin: 'http://localhost:4002',
  frontDoorKey: 'door-key',
};

describe('the body encoding of the local stack', () => {
  it('hands the BFF off when none is named, and what is named when it is', () => {
    expect(bffEnvironment(settings).BODY_ENCODING).toBe('off');
    expect(bffEnvironment({ ...settings, bodyEncoding: 'off' }).BODY_ENCODING).toBe('off');
    expect(bffEnvironment({ ...settings, bodyEncoding: 'on' }).BODY_ENCODING).toBe('on');
  });

  it('names the environment local, the first part of every photo’s key', () => {
    expect(bffEnvironment(settings).ENV_NAME).toBe('local');
  });

  it('refuses a BODY_ENCODING that is not on or off by name, before anything is built', async () => {
    const printed: string[] = [];
    const build = () => Promise.reject(new Error('nothing is built'));
    for (const word of ['maybe', 'ON', '']) {
      printed.length = 0;
      const status = await runStack(['--', 'true'], build, (line) => void printed.push(line), {
        bodyEncoding: word,
      });
      expect(status, word).toBe(2);
      expect(printed).toEqual([`error: BODY_ENCODING must be on or off, not "${word}"`]);
    }
  });

  it('holds the BFF sign-up day only as a walk names it: demo-today, or nothing', async () => {
    const environment = bffEnvironment({
      ...settings,
      signUpFixedTime: '2026-11-04T03:00:00.000Z',
    });
    expect(environment.SIGN_UP_FIXED_TIME).toBe('2026-11-04T03:00:00.000Z');
    expect(environment.TODAY_FIXED_TIME).toBe('2026-11-04T03:00:00.000Z');
    expect(bffEnvironment(settings)).not.toHaveProperty('SIGN_UP_FIXED_TIME');
    expect(bffEnvironment(settings)).not.toHaveProperty('TODAY_FIXED_TIME');
    const printed: string[] = [];
    const build = () => Promise.reject(new Error('nothing is built'));
    const status = await runStack(['--', 'true'], build, (line) => void printed.push(line), {
      signUpDay: 'yesterday',
    });
    expect(status).toBe(2);
    expect(printed).toEqual(['error: SIGN_UP_DAY must be demo-today, not "yesterday"']);
    await expect(
      runStack(['--', 'true'], build, () => undefined, { signUpDay: 'demo-today' }),
    ).rejects.toThrow('nothing is built');
  });

  it('takes the demo company’s fill only as around-today, or nothing', async () => {
    const printed: string[] = [];
    const build = () => Promise.reject(new Error('nothing is built'));
    const status = await runStack(['--', 'true'], build, (line) => void printed.push(line), {
      fill: 'yesterday',
    });
    expect(status).toBe(2);
    expect(printed).toEqual(['error: DEMO_FILL must be around-today, not "yesterday"']);
    await expect(
      runStack(['--', 'true'], build, () => undefined, { fill: 'around-today' }),
    ).rejects.toThrow('nothing is built');
  });

  it('takes off, or none, and goes on to build', async () => {
    const build = () => Promise.reject(new Error('nothing is built'));
    for (const bodyEncoding of ['off', undefined]) {
      await expect(
        runStack(['--', 'true'], build, () => undefined, { bodyEncoding }),
      ).rejects.toThrow('nothing is built');
    }
  });
});
