import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { createCStorageClient } from '@credo/shared';
import { freePort, startOnDrawnPorts, startProcess, waitUntilUp } from './running/processes';
import { ensureService } from './register';

/** The BFF's service on a store this Mac starts: the stack's. */
const SERVICE_CODE = 'demo';

export const newKey = () => randomBytes(24).toString('hex');

export type StoreKeys = {
  internalAccessKey: string;
  superAdminKey: string;
  service: { code: string; accessKey: string };
};

/**
 * c-storage on the database in `dataDir`, its log beside it, and the BFF's service registered with
 * the super-admin key, which only this process holds: what the stack stands on. Its stop goes first onto `stops` as soon as the process runs, so the
 * caller's own unwinding takes it down whether the start ends well or not.
 */
export async function startStore(
  binary: string,
  dataDir: string,
  stops: (() => Promise<unknown>)[],
  options: { port?: number; keys?: StoreKeys } = {},
) {
  const internalAccessKey = options.keys?.internalAccessKey ?? newKey();
  const superAdminKey = options.keys?.superAdminKey ?? newKey();
  const service = options.keys?.service ?? { code: SERVICE_CODE, accessKey: newKey() };
  const { port, url, started } = await startOnDrawnPorts(options.port, freePort, async (port) => {
    const url = `http://127.0.0.1:${port}`;
    const started = await startProcess(binary, [], {
      env: {
        PORT: String(port),
        DB_PATH: join(dataDir, 'records.db'),
        INTERNAL_ACCESS_KEY: internalAccessKey,
        X_SUPER_ADMIN_KEY: superAdminKey,
      },
      logFile: join(dataDir, 'c-storage.log'),
    });
    stops.unshift(started.stop);
    await waitUntilUp(`${url}/health`, started, 'c-storage');
    return { port, url, started };
  });
  await ensureService({ baseUrl: url, internalAccessKey, superAdminKey }, service);
  const storage = createCStorageClient({
    baseUrl: url,
    internalAccessKey,
    serviceCode: service.code,
    accessKey: service.accessKey,
  });
  // A child that has started has a pid: spawn answers none only for one that never ran.
  return { url, port, pid: started.child.pid!, internalAccessKey, superAdminKey, service, storage };
}
