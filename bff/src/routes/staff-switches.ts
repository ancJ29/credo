import {
  clientStaffSwitchesRoute,
  saveStaffSwitchesRequestSchema,
  type StaffSwitchesReply,
  staffSwitchesOf,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { readSetup, writeStaffSwitches } from '../records/staff-records';
import { type OperatorDeps, registerClientSetting } from './client-setting';

/** What credo's operator switches on for a company's people. Until the first save a company's
 * switches read as its setup left them. */
export const registerStaffSwitchesRoutes = (app: FastifyInstance, deps: OperatorDeps) =>
  registerClientSetting(app, deps, {
    route: clientStaffSwitchesRoute,
    audit: 'client.staffSwitches',
    body: saveStaffSwitchesRequestSchema,
    read: async (held): Promise<StaffSwitchesReply> => {
      const read = await readSetup(held);
      return { switches: staffSwitchesOf(null, read.setup), version: read.switchesVersion };
    },
    write: (held, body) => writeStaffSwitches(held, body.switches, body.version),
    kept: (reply) => reply.switches,
  });
