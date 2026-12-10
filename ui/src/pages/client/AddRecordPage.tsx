import {
  type AddCustomerRequest,
  type AddProductRequest,
  type CustomerDoc,
  type ProductDoc,
} from '@credo/shared';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import type { Api } from '../../api';
import { putDoc } from '../../copies';
import type { ListKind } from '../../listSheet';
import type { PageProps } from '../../page';
import { CustomerForm } from '../../parts/CustomerForm';
import { ProductForm } from '../../parts/ProductForm';
import { PageShell } from '../../parts/PageShell';
import { useSave } from '../../useSave';
import { RecordSections } from '../../components/organisms/SectionCard';
import { FormMessage } from '../../components/molecules/FormMessage';

/** What one kind of record gives the add page: its add call, its form over a blank record. */
type Spec<V> = {
  /** The add call: the record's doc goes into the list's copy, and the id of the record added is
   * answered, or null when its code is taken. */
  add: (api: Api, client: QueryClient, values: V, code: string) => Promise<string | null>;
  form: (props: {
    saving: boolean;
    taken: boolean;
    /** "Hủy": back to the list. */
    onCancel: () => void;
    onSave: (values: V, code: string) => void;
  }) => ReactNode;
};

/** No customer yet: the form of a customer's page with nothing in it. */
const BLANK_CUSTOMER: CustomerDoc = {
  customer: { id: '', code: '', name: '', extra: {} },
  version: '',
};

/** No product yet: the form of a product's page with nothing in it, the stock switch on, as an import's blank stock cell reads. */
const BLANK_PRODUCT: ProductDoc = {
  product: { id: '', code: '', name: '', unit: '', price: 0, stocked: true, extra: {} },
  version: '',
};

type CustomerValues = Pick<AddCustomerRequest, 'name' | 'extra'>;
type ProductValues = Omit<AddProductRequest, 'code'>;

const CUSTOMER: Spec<CustomerValues> = {
  add: async (api, client, values, code) => {
    const result = await api.addCustomer({ code, ...values });
    if (result.kind === 'taken') return null;
    putDoc(client, 'customers', result.doc);
    return result.doc.customer.id;
  },
  form: ({ saving, taken, onCancel, onSave }) => (
    <CustomerForm
      doc={BLANK_CUSTOMER}
      editable
      saving={saving}
      adding={{ taken, onCancel }}
      onSave={(name, extra, code) => onSave({ name, extra }, code)}
    />
  ),
};

const PRODUCT: Spec<ProductValues> = {
  add: async (api, client, values, code) => {
    const result = await api.addProduct({ code, ...values });
    if (result.kind === 'taken') return null;
    putDoc(client, 'products', result.doc);
    return result.doc.product.id;
  },
  form: ({ saving, taken, onCancel, onSave }) => (
    <ProductForm
      doc={BLANK_PRODUCT}
      editable
      saving={saving}
      adding={{ taken, onCancel }}
      onSave={onSave}
    />
  ),
};

/**
 * Adding a customer or a product: the kind's own form with the code box open, over no version.
 * Whoever may add the kind types the code and the rest; the import's rule for a row is the rule here,
 * and a code the list already holds is refused with every box as typed. The product's stock switch
 * starts on, as the import reads a blank stock cell (`readStocked`), so the two ways in agree on a
 * product nobody said anything about; its unit and price are asked, as the import asks them. A
 * record added is put into the list's copy and opens on its own page.
 */
export function AddRecordPage({ kind, ...page }: PageProps & { kind: ListKind }) {
  return PAGES[kind](kind, page);
}

/** One entry for each kind: a kind added to the list table without one is a type error. */
const PAGES: Record<ListKind, (kind: ListKind, page: PageProps) => ReactNode> = {
  customers: (kind, page) => <Add kind={kind} spec={CUSTOMER} page={page} />,
  products: (kind, page) => <Add kind={kind} spec={PRODUCT} page={page} />,
};

function Add<V>({ kind, spec, page }: { kind: ListKind; spec: Spec<V>; page: PageProps }) {
  const { api } = page;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { busy, outcome, run } = useSave<null>(page);
  /** The code typed is one the list already holds. */
  const [taken, setTaken] = useState(false);

  async function add(values: V, code: string) {
    setTaken(false);
    const done = await run(async () => {
      const id = await spec.add(api, client, values, code);
      return id === null ? ({ kind: 'taken' } as const) : ({ kind: 'added', id } as const);
    });
    if (done?.kind === 'taken') setTaken(true);
    else if (done) void navigate(`/${kind}/${done.id}`);
  }

  return (
    <PageShell
      title={t(`lists.${kind}.newTitle`)}
      back={{ href: `/${kind}`, children: t(`lists.${kind}.back`) }}
      subtitle={t(`lists.${kind}.newIntro`)}
      status="ready"
    >
      {taken && <FormMessage kind="warning">{t(`lists.${kind}.codeTaken`)}</FormMessage>}
      {outcome !== null && (
        <FormMessage kind="error">
          {t(
            outcome.kind === 'forbidden'
              ? `lists.${kind}.createForbidden`
              : `lists.${kind}.createFailed`,
          )}
        </FormMessage>
      )}
      <RecordSections editing>
        {spec.form({
          saving: busy,
          taken,
          onCancel: () => void navigate(`/${kind}`),
          onSave: (values, code) => void add(values, code),
        })}
      </RecordSections>
    </PageShell>
  );
}
