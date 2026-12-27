import {
  CHANGE_DRIVER_OFF,
  changesDriver,
  DAY_CLOSED,
  type Driver,
  driversOf,
} from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { HttpError } from '../errors';
import { whoOf } from '../guard';
import { mustBegin } from './asked';
import { closedDayOf } from './closed-days';
import { readFlowAndPresses } from './flow';
import { readOwnerId } from './owner';
import type { TenantStorage } from './records';
import { readSettings } from './settings';
import { asOwner, readEmployee } from './staff-list';
import { readSetup } from './staff-records';

/** The person of this id, where the office may name them as a driver (`driversOf`), or none. */
export async function driverOf(storage: TenantStorage, id: string): Promise<Driver | undefined> {
  const [{ setup }, ownerId, person] = await Promise.all([
    readSetup(storage),
    readOwnerId(storage),
    readEmployee(storage, id),
  ]);
  return person ? driversOf(setup, [asOwner(person, ownerId)])[0] : undefined;
}

/** A change of a delivery's driver is asked of the company's setting (off: a 400 with its own mark) and of the
 * person: whoever may give an order to a driver, else a 403, so that a list on the give is not passed by here. */
export async function mustChangeDriver(request: FastifyRequest) {
  const { storage } = request;
  const config = (await readSettings(storage))?.part('config')?.record;
  if (!config || !changesDriver(config)) {
    throw new HttpError(400, 'Bad request', { details: CHANGE_DRIVER_OFF });
  }
  mustBegin(whoOf(request), await readFlowAndPresses(storage), { press: 'send' });
}

/** The driver a note of `day` is changed to: one who may be named, whose day is open. */
export async function newDriver(storage: TenantStorage, id: string, day: string): Promise<Driver> {
  const driver = await driverOf(storage, id);
  if (!driver) throw new HttpError(400, 'Bad request', { details: 'a driver who delivers' });
  if (await closedDayOf(storage, day, driver.id)) {
    throw new HttpError(400, 'Bad request', { details: DAY_CLOSED });
  }
  return driver;
}
