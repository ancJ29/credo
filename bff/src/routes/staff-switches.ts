import {
  clientStaffSwitchesRoute,
  saveStaffSwitchesRequestSchema,
  type StaffSwitchesReply,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { readStaffSwitches, writeStaffSwitches } from '../records/staff-records';
import { type OperatorDeps, registerClientSetting } from './client-setting';

/** What credo's operator switches on for a company's people. */
export const registerStaffSwitchesRoutes = (app: FastifyInstance, deps: OperatorDeps) =>
  registerClientSetting(app, deps, {
    route: clientStaffSwitchesRoute,
    audit: 'client.staffSwitches',
    body: saveStaffSwitchesRequestSchema,
    read: async (held): Promise<StaffSwitchesReply> => {
      const { switches, tag } = await readStaffSwitches(held);
      return { switches, version: tag };
    },
    write: (held, body) => writeStaffSwitches(held, body.switches, body.version),
    kept: (reply) => reply.switches,
  });
