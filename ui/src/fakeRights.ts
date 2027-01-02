import type { PermissionId } from '@credo/shared';
import type { Api } from './api';

/** Who the server lets make a call: the company's root, a holder of the right, or of any one of
 * several (the root always). */
export type CallRight = 'root' | PermissionId | readonly PermissionId[];

/** A call of the app that the server guards by a right: the routes it asks (the server's, without the
 * prefix `api.ts` alone writes), and who may. */
export type CallGuard = {
  routes: readonly string[];
  right: CallRight;
  /** Set where the server asks every one of `right`'s rights, not any one. */
  every?: true;
  /** A step's press: where the company has a list, whoever holds this is let past too, and the list is asked
   * once the call says which step. */
  sees?: PermissionId;
};

/** The calls the fake refuses as the server does, one line a call, read at the head of its `call`.
 * `scripts/src/fake-rights.test.ts` holds each line to `bff/tests/guards.ts`' `GUARDS`, and each
 * route there that asks a right to a line here. The routes that ask a sign-in alone (`person`,
 * `operator`) are not listed: each such call answers its own 401, where the fake answers one. */
export const CALL_RIGHTS: Partial<Record<keyof Api, CallGuard>> = {
  saveStaffSetup: { routes: ['PUT /staff-setup'], right: 'root' },
  getCustomerSetup: { routes: ['GET /customer-setup'], right: 'root' },
  saveCustomerSetup: { routes: ['PUT /customer-setup'], right: 'root' },
  getProductSetup: { routes: ['GET /product-setup'], right: 'root' },
  saveProductSetup: { routes: ['PUT /product-setup'], right: 'root' },
  getDocumentSetup: { routes: ['GET /order-setup', 'GET /delivery-setup'], right: 'root' },
  saveDocumentSetup: { routes: ['PUT /order-setup', 'PUT /delivery-setup'], right: 'root' },
  getDocumentFields: { routes: ['GET /order-fields', 'GET /delivery-fields'], right: 'root' },
  saveDocumentFields: { routes: ['PUT /order-fields', 'PUT /delivery-fields'], right: 'root' },
  getFlowSetup: { routes: ['GET /flow-setup'], right: 'root' },
  saveFlowSetup: { routes: ['PUT /flow-setup'], right: 'root' },
  getPresses: { routes: ['GET /flow-setup/presses'], right: 'root' },
  savePresses: { routes: ['PUT /flow-setup/presses'], right: 'root' },
  importEmployees: { routes: ['POST /employees/import'], right: 'root' },
  firstSetup: { routes: ['POST /first-setup'], right: 'root' },
  quietFirstSetup: { routes: ['POST /first-setup/quiet'], right: 'root' },
  deleteEmployee: { routes: ['POST /employees/:id/delete'], right: 'root' },
  setPassword: { routes: ['PUT /employees/:id/password'], right: 'root' },
  setEmail: { routes: ['PUT /employees/:id/email'], right: 'root' },
  issueQr: { routes: ['POST /employees/:id/qr'], right: 'root' },
  issueOwnQr: { routes: ['POST /auth/qr'], right: 'root' },
  issueInvite: { routes: ['POST /employees/:id/invite'], right: 'root' },
  personPasskeys: { routes: ['GET /employees/:id/passkeys'], right: 'root' },
  removePersonPasskeys: { routes: ['DELETE /employees/:id/passkeys'], right: 'root' },
  importCustomers: { routes: ['POST /customers/import'], right: 'root' },
  importProducts: { routes: ['POST /products/import'], right: 'root' },
  saveConfig: { routes: ['PUT /config'], right: 'settings.canEdit' },
  savePicture: { routes: ['PUT /pictures/:kind'], right: 'settings.canEdit' },
  getStaffSetup: { routes: ['GET /staff-setup'], right: 'staff.canView' },
  getPhoto: { routes: ['GET /employees/:id/photo'], right: 'staff.canView' },
  personHistory: { routes: ['GET /employees/:id/history'], right: 'staff.canView' },
  personHistoryBy: { routes: ['GET /employees/:id/history/by'], right: 'staff.canView' },
  addEmployee: { routes: ['POST /employees'], right: 'staff.canCreate' },
  saveEmployee: { routes: ['PUT /employees/:id'], right: 'staff.canEdit' },
  nameStaff: { routes: ['PUT /employees/names'], right: 'staff.canEdit' },
  savePhoto: { routes: ['PUT /employees/:id/photo'], right: 'staff.canEdit' },
  removePhoto: { routes: ['DELETE /employees/:id/photo'], right: 'staff.canEdit' },
  archiveEmployee: { routes: ['POST /employees/:id/archive'], right: 'staff.canDelete' },
  restoreEmployee: { routes: ['POST /employees/:id/restore'], right: 'staff.canDelete' },
  addCustomer: { routes: ['POST /customers'], right: 'customers.canCreate' },
  saveCustomer: { routes: ['PUT /customers/:id'], right: 'customers.canEdit' },
  giveTrackingLink: {
    routes: ['POST /customers/:id/link'],
    right: ['customers.canEdit', 'orders.canView'],
    every: true,
  },
  removeTrackingLink: {
    routes: ['DELETE /customers/:id/link'],
    right: ['customers.canEdit', 'orders.canView'],
    every: true,
  },
  deleteCustomer: { routes: ['DELETE /customers/:id'], right: 'customers.canDelete' },
  addProduct: { routes: ['POST /products'], right: 'products.canCreate' },
  getStock: { routes: ['GET /products/:id/stock'], right: 'products.canView' },
  saveProduct: { routes: ['PUT /products/:id'], right: 'products.canEdit' },
  countStock: { routes: ['POST /products/:id/count'], right: 'products.canEdit' },
  receiveStock: { routes: ['POST /products/:id/stock/received'], right: 'products.canEdit' },
  receiveOrderBack: { routes: ['POST /orders/:id/received-back'], right: 'products.canEdit' },
  deleteProduct: { routes: ['DELETE /products/:id'], right: 'products.canDelete' },
  createOrder: { routes: ['POST /orders'], right: 'orders.canCreate' },
  seenOrder: { routes: ['POST /orders/:id/seen'], right: 'orders.canView' },
  orderHistory: { routes: ['GET /orders/:id/history'], right: 'orders.canView' },
  saveOrder: { routes: ['PUT /orders/:id'], right: 'orders.canEdit' },
  confirmOrder: {
    routes: ['POST /orders/:id/confirm'],
    right: 'orders.canEdit',
    sees: 'orders.canView',
  },
  sendOrder: { routes: ['POST /orders/:id/send'], right: 'orders.canEdit', sees: 'orders.canView' },
  reopenOrder: {
    routes: ['POST /orders/:id/reopen'],
    right: 'orders.canEdit',
    sees: 'orders.canView',
  },
  markOrderUrgent: { routes: ['POST /orders/:id/urgent'], right: 'orders.canEdit' },
  countOrder: {
    routes: ['POST /orders/:id/count'],
    right: 'orders.canEdit',
    sees: 'orders.canView',
  },
  answerShort: { routes: ['POST /orders/:id/short'], right: 'orders.canEdit' },
  saveOrderFields: { routes: ['POST /orders/:id/fields'], right: 'orders.canEdit' },
  sendOrderOutside: {
    routes: ['POST /orders/:id/outside'],
    right: 'orders.canEdit',
    sees: 'orders.canView',
  },
  mendCarrier: {
    routes: ['POST /orders/:id/carrier'],
    right: 'orders.canEdit',
    sees: 'orders.canView',
  },
  outsideDelivered: {
    routes: ['POST /orders/:id/outside-done'],
    right: 'orders.canEdit',
    sees: 'orders.canView',
  },
  markDelivered: {
    routes: ['POST /orders/:id/delivered'],
    right: 'orders.canEdit',
    sees: 'orders.canView',
  },
  moveOrderStatus: {
    routes: ['POST /orders/:id/status'],
    right: 'orders.canEdit',
    sees: 'orders.canView',
  },
  correctOrder: { routes: ['PUT /orders/:id/correct'], right: 'orders.canEdit' },
  returnOrder: { routes: ['POST /orders/:id/return'], right: 'orders.canEdit' },
  moveDelivery: { routes: ['POST /deliveries/:id/day'], right: 'orders.canEdit' },
  changeDriver: {
    routes: ['POST /deliveries/:id/driver'],
    right: 'orders.canEdit',
    sees: 'orders.canView',
  },
  changeDayDriver: {
    routes: ['POST /rounds/:day/driver'],
    right: 'orders.canEdit',
    sees: 'orders.canView',
  },
  saveDeliveryFields: { routes: ['POST /deliveries/:id/fields'], right: 'orders.canEdit' },
  setDriverNote: { routes: ['POST /deliveries/:id/driver-note'], right: 'orders.canEdit' },
  setPoint: { routes: ['POST /deliveries/:id/point'], right: 'orders.canEdit' },
  orderRound: { routes: ['POST /rounds/:day/order'], right: 'deliveries.canArrange' },
  cancelOrder: {
    routes: ['POST /orders/:id/cancel'],
    right: 'orders.canDelete',
    sees: 'orders.canView',
  },
  addOrderMemo: { routes: ['POST /orders/:id/memos'], right: 'orders.canView' },
  deleteOrderMemo: { routes: ['DELETE /orders/:id/memos/:memoId'], right: 'orders.canView' },
  recordPayment: { routes: ['POST /orders/:id/payments'], right: 'payments.canEdit' },
  cancelPayment: {
    routes: ['POST /orders/:id/payments/:paymentId/cancel'],
    right: 'payments.canEdit',
  },
  deliver: { routes: ['POST /deliveries/:id/deliver'], right: 'deliveries.canDeliver' },
  failDelivery: { routes: ['POST /deliveries/:id/fail'], right: 'deliveries.canDeliver' },
  seenDelivery: { routes: ['POST /deliveries/:id/seen'], right: 'deliveries.canDeliver' },
  askPhotoAddress: {
    routes: ['POST /deliveries/:id/photo-address'],
    right: 'deliveries.canDeliver',
  },
  photoSent: { routes: ['POST /deliveries/:id/photo-sent'], right: 'deliveries.canDeliver' },
  askOrderPhotoAddress: {
    routes: ['POST /orders/:id/photo-address'],
    right: ['orders.canCreate', 'orders.canEdit'],
  },
  orderPhotoSent: {
    routes: ['POST /orders/:id/photo-sent'],
    right: ['orders.canCreate', 'orders.canEdit'],
  },
  getOrderPhotos: { routes: ['GET /orders/:id/photos'], right: 'orders.canView' },
  getNotePhotos: {
    routes: ['GET /deliveries/:id/message-photos'],
    right: ['deliveries.canView', 'deliveries.canDeliver'],
  },
  cancelDelivery: {
    routes: ['POST /deliveries/:id/cancel'],
    right: 'deliveries.canDelete',
    sees: 'deliveries.canView',
  },
  closeDay: {
    routes: ['POST /reconciliations/:day/:driverId/close'],
    right: 'deliveries.canEdit',
  },
  moveDeliveryStatus: {
    routes: ['POST /deliveries/:id/status'],
    right: ['deliveries.canDeliver', 'deliveries.canEdit'],
    sees: 'deliveries.canView',
  },
  getDeliveryPhoto: {
    routes: ['GET /deliveries/:id/photo'],
    right: ['deliveries.canView', 'deliveries.canDeliver'],
  },
};
