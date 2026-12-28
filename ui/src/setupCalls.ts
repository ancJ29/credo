import type { ListSetupDoc, SaveListSetupRequest, SetupList } from '@credo/shared';
import type { Api } from './api';

type Setup = SaveListSetupRequest['setup'];

/** The calls that read and save a list's own fields, one entry for each list: the company's own (`get`, `save`) and, in the operator's console, a client's (`getFor`, `saveFor`). A list added to `SETUP_LISTS` without an entry is a type error. */
export const SETUP_CALLS: Record<
  SetupList,
  {
    get: (api: Api) => Promise<ListSetupDoc>;
    save: (api: Api, setup: Setup, version: string) => ReturnType<Api['saveCustomerSetup']>;
    getFor: (api: Api, code: string) => Promise<ListSetupDoc>;
    saveFor: (
      api: Api,
      code: string,
      setup: Setup,
      version: string,
    ) => ReturnType<Api['setClientCustomerSetup']>;
  }
> = {
  customers: {
    get: (api) => api.getCustomerSetup(),
    save: (api, setup, version) => api.saveCustomerSetup(setup, version),
    getFor: (api, code) => api.getClientCustomerSetup(code),
    saveFor: (api, code, setup, version) => api.setClientCustomerSetup(code, setup, version),
  },
  orders: {
    get: (api) => api.getDocumentFields('orders'),
    save: (api, setup, version) => api.saveDocumentFields('orders', setup, version),
    getFor: (api, code) => api.getClientDocumentFields(code, 'orders'),
    saveFor: (api, code, setup, version) =>
      api.setClientDocumentFields(code, 'orders', setup, version),
  },
  deliveries: {
    get: (api) => api.getDocumentFields('deliveries'),
    save: (api, setup, version) => api.saveDocumentFields('deliveries', setup, version),
    getFor: (api, code) => api.getClientDocumentFields(code, 'deliveries'),
    saveFor: (api, code, setup, version) =>
      api.setClientDocumentFields(code, 'deliveries', setup, version),
  },
  products: {
    get: (api) => api.getProductSetup(),
    save: (api, setup, version) => api.saveProductSetup(setup, version),
    getFor: (api, code) => api.getClientProductSetup(code),
    saveFor: (api, code, setup, version) => api.setClientProductSetup(code, setup, version),
  },
};
