import type { CStorageClient } from '@credo/shared';
import type { RouteOptions } from 'fastify';
import { buildApp } from '../src/app';

/** Every route Fastify registers, as it registers it: the app is built, never started. The HEAD
 * Fastify adds to each GET is the GET's own, so it is left out. */
export function registered() {
  const routes: RouteOptions[] = [];
  buildApp({
    storage: {} as CStorageClient,
    now: () => 0,
    origin: 'http://localhost',
    serviceKey: 'k',
    logger: false,
    onRoute: (route) => routes.push(route),
  });
  return routes.flatMap((route) =>
    [route.method]
      .flat()
      .filter((method) => method !== 'HEAD')
      .map((method) => ({
        method,
        url: route.url,
        name: `${method} ${route.url}`,
        guard: route.config?.guard,
        audit: route.config?.audit,
        exempt: route.config?.exempt,
        target: route.config?.target,
      })),
  );
}
