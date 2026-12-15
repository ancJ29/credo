import { createApi } from '../src/api';

/** The real api over a fetch that refuses every call as the BFF does, with its mark in `details`: what a test
 * hands to a spied call, so that no page is given a mark the api would have dropped. */
export function refusedWith(details: string, status = 400) {
  return createApi({
    deviceId: () => 'device-0001',
    clientCode: () => 'minh-phat',
    authId: () => 'device-0001.secret',
    operatorAuthId: () => 'device-0001.operator',
    fetch: () => Promise.resolve(new Response(JSON.stringify({ details }), { status })),
  });
}
