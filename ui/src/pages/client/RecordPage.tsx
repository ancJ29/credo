import { type CustomerDoc, can, type ProductDoc, type SaveProductRequest } from '@credo/shared';
import { Stack } from '@mantine/core';
import { PageState } from '../../components/organisms/PageState';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ApiError, type Api } from '../../api';
import type { ListKind } from '../../listSheet';
import { Loaded } from '../../frame/Loaded';
import { type PageProps, refusal, useLoad } from '../../page';
import { CustomerForm } from '../../parts/CustomerForm';
import { ProductForm } from '../../parts/ProductForm';
import { ActionButton } from '../../components/atoms/ActionButton';
import { FormMessage } from '../../components/molecules/FormMessage';
import { BackLink } from '../../components/atoms/BackLink';
import { PageShell } from '../../parts/PageShell';

type Outcome = 'saved' | 'failed' | 'forbidden' | 'refused' | 'conflict' | null;

/** What one kind of record gives the page: its read, its save, its form and its outcomes. */
type Spec<D, V> = {
  load: (api: Api, id: string) => Promise<D | null>;
  /** The save over the version read: a conflict, or the document as stored. */
  save: (
    api: Api,
    id: string,
    read: D,
    values: V,
  ) => Promise<{ kind: 'conflict' } | { kind: 'saved'; doc: D }>;
  head: (doc: D) => { name: string; code: string };
  /** The words for a 400, when it is one of this kind's outcomes (a product the server refuses). */
  refusedOn400: boolean;
  refusedWords: 'lists.products.saveRefused' | 'lists.customers.saveFailed';
  form: (props: {
    formKey: number;
    doc: D;
    editable: boolean;
    saving: boolean;
    onSave: (values: V) => void;
  }) => ReactNode;
};

type CustomerValues = { name: string; extra: Record<string, unknown> };
type ProductValues = Omit<SaveProductRequest, 'version'>;

const CUSTOMER: Spec<CustomerDoc, CustomerValues> = {
  load: (api, id) => api.getCustomer(id),
  save: (api, id, read, values) => api.saveCustomer(id, { version: read.version, ...values }),
  head: (doc) => doc.customer,
  refusedOn400: false,
  refusedWords: 'lists.customers.saveFailed', // never shown: a customer has no refused outcome
  form: ({ formKey, doc, editable, saving, onSave }) => (
    <CustomerForm
      key={formKey}
      doc={doc}
      editable={editable}
      saving={saving}
      onSave={(name, extra) => onSave({ name, extra })}
    />
  ),
};

const PRODUCT: Spec<ProductDoc, ProductValues> = {
  load: (api, id) => api.getProduct(id),
  save: (api, id, read, values) => api.saveProduct(id, { version: read.version, ...values }),
  head: (doc) => doc.product,
  refusedOn400: true,
  refusedWords: 'lists.products.saveRefused',
  form: ({ formKey, doc, editable, saving, onSave }) => (
    <ProductForm key={formKey} doc={doc} editable={editable} saving={saving} onSave={onSave} />
  ),
};

/**
 * One customer or product as the old app's cards: the name and code over its form. Whoever may
 * edit orders changes the fields and saves them over the version read: a conflict, a failure or a
 * refusal keeps what was typed. The note card is drawn for whoever may edit, empty or not, else a
 * note could never be added; for a reader only when it has text. The code is not here: a new code
 * is its own act.
 */
export function RecordPage({ kind, ...page }: PageProps & { kind: ListKind }) {
  return PAGES[kind](kind, page);
}

/** One entry for each kind: a kind added to the list table without one is a type error. */
const PAGES: Record<ListKind, (kind: ListKind, page: PageProps) => ReactNode> = {
  customers: (kind, page) => <Record kind={kind} spec={CUSTOMER} page={page} />,
  products: (kind, page) => <Record kind={kind} spec={PRODUCT} page={page} />,
};

function Record<D extends { version: string }, V>({
  kind,
  spec,
  page,
}: {
  kind: ListKind;
  spec: Spec<D, V>;
  page: PageProps;
}) {
  const { api, user } = page;
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const loaded = useLoad(['record', kind, id], () => spec.load(api, id), page);
  const [current, setCurrent] = useState<D | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [saving, setSaving] = useState(false);
  // The form starts afresh from the stored record when this changes: after a save or a reload.
  const [formKey, setFormKey] = useState(0);
  const doc = current ?? loaded.data;

  async function save(read: D, values: V) {
    setSaving(true);
    setOutcome(null);
    try {
      const result = await spec.save(api, id, read, values);
      if (result.kind === 'conflict') {
        setOutcome('conflict');
      } else {
        setCurrent(result.doc);
        setFormKey((n) => n + 1);
        setOutcome('saved');
      }
    } catch (error) {
      const forbidden = refusal(error, page) === 'forbidden';
      const refused = spec.refusedOn400 && error instanceof ApiError && error.status === 400;
      setOutcome(forbidden ? 'forbidden' : refused ? 'refused' : 'failed');
    }
    setSaving(false);
  }

  const back = { href: `/${kind}`, children: t(`lists.${kind}.back`) };

  // Without the record (loading, failed or not found) the way back is drawn here, above the state; with it, the shell draws it.
  if (!doc) {
    return (
      <Stack gap="lg">
        <BackLink {...back} />
        <Loaded status={loaded.status} onRetry={loaded.reload}>
          <PageState state="notFound">{t(`lists.${kind}.notThere`)}</PageState>
        </Loaded>
      </Stack>
    );
  }

  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      <PageShell
        title={spec.head(doc).name}
        subtitle={spec.head(doc).code}
        back={back}
        status="ready"
        onRetry={loaded.reload}
      >
        {outcome === 'saved' && <FormMessage kind="saved">{t(`lists.${kind}.saved`)}</FormMessage>}
        {(outcome === 'failed' || outcome === 'forbidden' || outcome === 'refused') && (
          <FormMessage kind="error">
            {t(
              outcome === 'failed'
                ? `lists.${kind}.saveFailed`
                : outcome === 'forbidden'
                  ? `lists.${kind}.saveForbidden`
                  : spec.refusedWords,
            )}
          </FormMessage>
        )}
        {outcome === 'conflict' && (
          <FormMessage
            kind="warning"
            act={
              <ActionButton
                meaning="other"
                onClick={() => {
                  setCurrent(null);
                  setOutcome(null);
                  setFormKey((n) => n + 1);
                  loaded.reload();
                }}
              >
                {t(`lists.${kind}.conflictReload`)}
              </ActionButton>
            }
          >
            {t(`lists.${kind}.conflict`)}
          </FormMessage>
        )}
        {spec.form({
          formKey,
          doc,
          editable: can(user, 'orders.canEdit'),
          saving,
          onSave: (values) => void save(doc, values),
        })}
      </PageShell>
    </Loaded>
  );
}
