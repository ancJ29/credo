import {
  type CopyMoved,
  type CustomerDoc,
  type CustomField,
  normalisePhone,
  type ProductDoc,
  sameValue,
  type SaveProductRequest,
} from '@credo/shared';
import type { ReactNode } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import type { Api, DeleteRecordResult, SaveRecordResult } from '../../api';
import { type CopyData, putDoc } from '../../copies';
import type { ListKind } from '../../listSheet';
import { textIn } from '../../listSheet';
import type { PageProps } from '../../page';
import { seesPrices } from '../../sees';
import type { PinOn } from '../../pin';
import { CustomerFacts } from '../../parts/CustomerFacts';
import { CustomerForm } from '../../parts/CustomerForm';
import { ProductFacts } from '../../parts/ProductFacts';
import { ProductForm } from '../../parts/ProductForm';
import { ProductStockOf } from '../../parts/ProductStock';

/** What one kind of record gives the page: its read, its save, its form and its outcomes. */
export type Spec<D, V> = {
  /** The record's doc in the list's copy, or null when the copy lacks it. */
  find: (data: CopyData[ListKind], id: string) => D | null;
  /** A doc a write answered, or a refusal carried, put into the copy. */
  put: (client: QueryClient, doc: D, copy?: CopyMoved) => void;
  /** The save over the version read: the document as stored, or the newer one it met. */
  save: (api: Api, id: string, read: D, values: V) => Promise<SaveRecordResult<D>>;
  /** The delete for good over the version read: deleted (already deleted is the same end) or a newer record. */
  remove: (api: Api, id: string, read: D) => Promise<DeleteRecordResult<D>>;
  /** The name of whoever holds a code in the list's copy, other than this record: null where none does. */
  holderOf: (data: CopyData[ListKind], id: string, code: string) => string | null;
  /** Whether the record is one a private link may be given for: a customer, who has orders of their own. */
  linked: boolean;
  /** The name the page is headed by and the code, the line under the title. */
  head: (doc: D) => { name: string; code: string };
  /** The sections (by the form's fold ids) a save changed, drawn open after it on a phone. */
  changed: (read: D, values: V) => string[];
  /** The words for a 400, when it is one of this kind's outcomes (a product the server refuses). */
  refusedOn400: boolean;
  refusedWords: 'lists.products.saveRefused' | 'lists.customers.saveFailed';
  /** What the record's page draws besides its form's own facts (a product's figures): none for a kind with none. */
  stock: (page: PageProps, doc: D) => ReactNode;
  /** The record read from 768: its card of facts, in place of the form. */
  facts: (page: PageProps, doc: D, fields: readonly CustomField[]) => ReactNode;
  form: (props: {
    formKey: number | string;
    doc: D;
    /** The company's own fields of this kind of record, as the form is drawn. */
    fields: readonly CustomField[];
    /** Whether the details are boxes: a record is read until "Sửa". */
    editing: boolean;
    saving: boolean;
    /** The save just made was refused as a code another record holds, and whose it is. */
    taken: boolean;
    holderOf: (code: string) => string | null;
    /** The danger zone: the form places it, and it is none while editing. */
    danger: ReactNode;
    /** The stock card's figures, which the form places in its card; none for a kind with none. */
    stock: ReactNode;
    /** Whether the person sees prices: a product's price box and line are drawn only then. */
    prices: boolean;
    /** Whether the company requires a price: a product's price box is required then. */
    pricesRequired: boolean;
    /** Whether the company manages inventory: a product's stock card is drawn only then. */
    stockKept: boolean;
    /** What a customer's address is pinned with; none draws no press. */
    pinOn: PinOn | undefined;
    /** Whether a customer may have a usual delivery address (`keepsUsualPlaces`). */
    usualPlaces: boolean;
    /** The save bar's undo: the edit ends, what was typed is dropped. */
    onUndo: () => void;
    onSave: (values: V) => void;
  }) => ReactNode;
};

/** Whether any key but the form's own differs between two bags: one of the company's own fields changed. */
const ownChanged = (
  was: Record<string, unknown>,
  now: Record<string, unknown> | undefined,
  built: readonly string[],
) =>
  [...new Set([...Object.keys(was), ...Object.keys({ ...now })])].some(
    (key) => !built.includes(key) && JSON.stringify(was[key]) !== JSON.stringify(now?.[key]),
  );
/** The keys of a customer's bag its address section draws. */
const ADDRESS_KEYS = ['address', 'mapUrl', 'lat', 'lng', 'addresses', 'usualPlace', 'photoPins'];

type CustomerValues = { code: string; name: string; extra: Record<string, unknown> };
type ProductValues = Omit<SaveProductRequest, 'version'>;

export const CUSTOMER: Spec<CustomerDoc, CustomerValues> = {
  find: (data, id) =>
    (data as CopyData['customers']).records.find(({ record }) => record.id === id) ?? null,
  put: (client, doc, copy) => putDoc(client, 'customers', doc, copy),
  save: (api, id, read, values) => api.saveCustomer(id, { version: read.v, ...values }),
  remove: (api, id, read) => api.deleteCustomer(id, read.v),
  holderOf: (data, id, code) =>
    (data as CopyData['customers']).records.find(
      ({ record }) => record.id !== id && record.code === code,
    )?.record.name ?? null,
  linked: true,
  head: ({ record: customer }) => ({
    name: customer.name,
    code: customer.code,
  }),
  changed: (read, { extra }) => {
    const moved = (key: string) => !sameValue(read.record.extra[key], extra[key]);
    return [
      ...(normalisePhone(textIn(read.record.extra['phone'])) !==
      normalisePhone(textIn(extra['phone']))
        ? ['contacts']
        : []),
      ...(ADDRESS_KEYS.some(moved) ? ['address'] : []),
      ...(textIn(read.record.extra['note']) !== textIn(extra['note']) ? ['note'] : []),
      ...(ownChanged(read.record.extra, extra, ['phone', ...ADDRESS_KEYS, 'note']) ? ['own'] : []),
    ];
  },
  refusedOn400: false,
  refusedWords: 'lists.customers.saveFailed', // never shown: a customer has no refused outcome
  stock: () => null,
  facts: (page, { record }, fields) => (
    <CustomerFacts customer={record} fields={fields} usualPlaces={page.usualPlaces === true} />
  ),
  form: ({
    formKey,
    doc,
    fields,
    editing,
    saving,
    taken,
    holderOf,
    danger,
    onUndo,
    onSave,
    pinOn,
    usualPlaces,
  }) => (
    <CustomerForm
      key={formKey}
      pinOn={pinOn}
      usualPlaces={usualPlaces}
      doc={doc}
      fields={fields}
      editing={editing}
      saving={saving}
      danger={danger}
      onUndo={onUndo}
      onSave={onSave}
      taken={taken}
      holderOf={holderOf}
    />
  ),
};

export const PRODUCT: Spec<ProductDoc, ProductValues> = {
  find: (data, id) =>
    (data as CopyData['products']).records.find(({ record }) => record.id === id) ?? null,
  put: (client, doc, copy) => putDoc(client, 'products', doc, copy),
  save: (api, id, read, values) => api.saveProduct(id, { version: read.v, ...values }),
  remove: (api, id, read) => api.deleteProduct(id, read.v),
  holderOf: (data, id, code) =>
    (data as CopyData['products']).records.find(
      ({ record }) => record.id !== id && record.code === code,
    )?.record.name ?? null,
  linked: false,
  head: ({ record }) => ({ name: record.name, code: record.code }),
  changed: (read, values) => [
    ...(read.record.unit !== values.unit || read.record.price !== values.price
      ? ['unitPrice']
      : []),
    ...(read.record.stocked !== values.stocked ? ['stock'] : []),
    ...(textIn(read.record.extra['note']) !== textIn(values.extra?.['note']) ? ['note'] : []),
    ...(ownChanged(read.record.extra, values.extra, ['note']) ? ['own'] : []),
  ],
  refusedOn400: true,
  refusedWords: 'lists.products.saveRefused',
  stock: (page, doc) => <ProductStockOf page={page} id={doc.record.id} unit={doc.record.unit} />,
  facts: (page, doc, fields) => (
    <ProductFacts
      product={doc.record}
      fields={fields}
      prices={seesPrices(page.user)}
      pricesRequired={page.pricesRequired !== false}
      stock={<ProductStockOf page={page} id={doc.record.id} unit={doc.record.unit} />}
      stockKept={page.stockKept !== false}
    />
  ),
  form: ({
    formKey,
    doc,
    fields,
    editing,
    saving,
    taken,
    holderOf,
    danger,
    stock,
    prices,
    pricesRequired,
    stockKept,
    onUndo,
    onSave,
  }) => (
    <ProductForm
      key={formKey}
      doc={doc}
      fields={fields}
      editing={editing}
      saving={saving}
      danger={danger}
      stock={stock}
      prices={prices}
      pricesRequired={pricesRequired}
      stockKept={stockKept}
      onUndo={onUndo}
      onSave={onSave}
      taken={taken}
      holderOf={holderOf}
    />
  ),
};
