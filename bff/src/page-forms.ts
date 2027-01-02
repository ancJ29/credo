import {
  type ActionId,
  isBehind,
  type KindName,
  PAGE_BEHIND,
  PAGE_FORMS_HEADER,
} from '@credo/shared';
import type { FastifyRequest } from 'fastify';
import { HttpError } from './errors';

/**
 * The kind of record each act changes, by its audit action (the first word says it: `customer.save` is the
 * customers'), or none where it changes no record that has its form inside it. A record of
 * `Record<ActionId, …>`, so that an action added to the audit and not named here does not compile.
 */
export const ACT_KINDS: Record<ActionId, KindName | null> = {
  'customer.save': 'customer',
  'customer.create': 'customer',
  'customer.import': 'customer',
  'customer.delete': 'customer',
  'customer.link': null,
  'customer.linkOff': null,
  'customer.place': null,
  'product.save': 'product',
  'product.create': 'product',
  'product.import': 'product',
  'product.delete': 'product',
  'product.count': 'product',
  'product.receive': 'product',
  'order.create': 'order',
  'order.save': 'order',
  'order.confirm': 'order',
  'order.send': 'order',
  'order.photo': 'order',
  // a memo stands beside the record, whose form it does not touch
  'order.memo': null,
  'order.memoDelete': null,
  'order.cancel': 'order',
  'order.reopen': 'order',
  'order.status': 'order',
  'order.count': 'order',
  'order.short': 'order',
  'order.received-back': 'order',
  'order.correct': 'order',
  'order.fields': 'order',
  'order.seen': 'order',
  'order.urgent': 'order',
  'order.return': 'order',
  'order.payment': 'order',
  'order.paymentCancel': 'order',
  'order.outside': 'order',
  'order.outside-done': 'order',
  'order.carrier': 'order',
  'order.delivered': 'order',
  'delivery.deliver': 'request',
  'delivery.cancel': 'request',
  'delivery.day': 'request',
  'delivery.driver': 'request',
  'delivery.driverNote': 'request',
  'delivery.first': 'request',
  'delivery.arrange': 'round',
  'delivery.order': 'round',
  'delivery.point': 'request',
  'delivery.fields': 'request',
  'delivery.seen': 'request',
  'delivery.status': 'request',
  'delivery.photo': 'request',
  'reconciliation.close': 'closedDay',
  'employee.create': 'person',
  'employee.import': 'person',
  'employee.save': 'person',
  'employee.archive': 'person',
  'employee.restore': 'person',
  'employee.delete': 'person',
  'employee.password': 'person',
  'employee.code': 'person',
  'employee.photo': 'person',
  'employee.photoRemove': 'person',
  'employee.email': 'person',
  'employee.qr': 'person',
  'employee.invite': 'person',
  // A person's own passkeys are a record of sign-in, read strictly, with no form of its own.
  'employee.passkey': null,
  'employee.passkeyRemove': null,
  'employee.passkeysRemove': 'person',
  'employee.passkeyRename': null,
  'staff.setup': null,
  'customer.setup': null,
  'product.setup': null,
  'order.setup': null,
  'order.fieldSetup': null,
  'delivery.setup': null,
  'delivery.fieldSetup': null,
  'flow.setup': null,
  'flow.presses': null,
  'config.save': null,
  'config.picture': null,
  'client.create': null,
  'client.delete': null,
  'client.rootPassword': null,
  'client.move': null,
  'client.staffSwitches': null,
  'client.staffSetup': null,
  'client.customerSetup': null,
  'client.productSetup': null,
  'client.orderSetup': null,
  'client.orderFieldSetup': null,
  'client.deliverySetup': null,
  'client.deliveryFieldSetup': null,
  'client.signInMethods': null,
  'client.settingsShown': null,
  'client.flow': null,
  'client.presses': null,
  'client.settings': null,
  'client.picture': null,
};

/**
 * Refuses, with a 412 marked `page-behind`, an act whose kind of record the page's forms are behind, and
 * nothing of the call is read or written for it. The guard asks this last: who is calling, and whether they
 * may, come first, so that a page behind and not signed in is told 401. A call with no header is not judged.
 * The refusal is no entry of the audit: nothing was tried that the person could be held to.
 */
export function refuseBehind(request: FastifyRequest, action: ActionId) {
  const kind = ACT_KINDS[action];
  if (kind === null) return;
  // Node joins a header sent twice into one text, so it is a text or none.
  if (isBehind(request.headers[PAGE_FORMS_HEADER] as string | undefined, kind)) {
    request.audit = [];
    throw new HttpError(412, 'Page behind', { details: PAGE_BEHIND });
  }
}
