import { buildApp } from '@credo/bff';
import { joinByLink } from '@credo/bff/tests/join';
import { memoryStorage } from '@credo/bff/tests/memory-storage';
import { clientListReplySchema, DEVICE_HEADER, SEED_DEVICE } from '@credo/shared';
import { DEMO_CLIENTS } from '@credo/shared/demo';
import { expect, it } from 'vitest';
import { seedDemo } from './generator';

it('The operator’s dashboard on a seeded stack lists the data set’s three as the fake does, until the walk makes a client, which then leads it', async () => {
  const { storage } = memoryStorage();
  const { invitedToken } = await seedDemo(storage);
  const origin = 'http://localhost:3181';
  const app = buildApp({
    storage,
    now: () => Date.now(),
    origin,
    serviceKey: 'a-key',
    logger: false,
  });
  const { session } = await joinByLink(app, invitedToken, origin, SEED_DEVICE);
  const headers = { 'x-auth-id': session.authId, [DEVICE_HEADER]: SEED_DEVICE };
  const listed = async () =>
    clientListReplySchema
      .parse((await app.inject({ method: 'GET', url: '/api/operator/clients', headers })).json())
      .clients.map((client) => client.code);
  const fake = [...DEMO_CLIENTS].sort((a, b) => b.madeAt - a.madeAt).map((client) => client.code);

  expect(await listed()).toEqual(fake);

  const made = await app.inject({
    method: 'POST',
    url: '/api/operator/clients',
    headers,
    payload: { code: 'minh-phat', name: 'Minh Phát', ownerName: 'Nguyễn Thị Hoa' },
  });

  expect(made.statusCode).toBe(201);
  expect(await listed()).toEqual(['minh-phat', ...fake]);
});
