import { type CustomerDoc, can, type ProductDoc, type SaveProductRequest } from '@credo/shared';
import { Stack } from '@mantine/core';
import { PageState } from '../../components/organisms/PageState';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ApiError, type Api } from '../../api';
import { type CopyData, putDoc, useCopy } from '../../copies';
import type { ListKind } from '../../listSheet';
import { Loaded } from '../../frame/Loaded';
import { type PageProps, refusal } from '../../page';
import { CustomerForm } from '../../parts/CustomerForm';
import { ProductForm } from '../../parts/ProductForm';
import { ActionButton } from '../../components/atoms/ActionButton';
import { FormMessage } from '../../components/molecules/FormMessage';
import { BackLink } from '../../components/atoms/BackLink';
import { PageShell } from '../../parts/PageShell';

type Outcome = 'saved' | 'failed' | 'forbidden' | 'refused' | 'conflict' | null;

/** What one kind of record gives the page: its read, its save, its form and its outcomes. */
type Spec<D, V> = {
  /** The record's doc in the list's copy, or null when the copy lacks it. */
  find: (data: CopyData[ListKind], id: string) => D | null;
  /** A doc a write answered, put into the copy. */
  put: (client: QueryClient, doc: D) => void;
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
  find: (data, id) =>
    (data as CopyData['customers']).customers.find((doc) => doc.customer.id === id) ?? null,
  put: (client, doc) => putDoc(client, 'customers', doc),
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
  find: (data, id) =>
    (data as CopyData['products']).products.find((doc) => doc.product.id === id) ?? null,
  put: (client, doc) => putDoc(client, 'products', doc),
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
  const client = useQueryClient();
  const copy = useCopy(kind, page);
  const [opened] = useState(() => Date.now());
  const doc = copy.data ? spec.find(copy.data, id) : null;
  // A record the copy lacks may have been added since it was checked: it is checked once more, and
  // one still missing after a check made since this page opened is not there.
  const missing = copy.data !== null && doc === null;
  const checkedSince = copy.checkedAt !== null && copy.checkedAt >= opened;
  const asked = useRef(false);
  useEffect(() => {
    if (missing && !checkedSince && !copy.checking && !asked.current) {
      asked.current = true;
      copy.refresh();
    }
  }, [missing, checkedSince, copy]);
  const status =
    copy.status === 'failed'
      ? 'failed'
      : copy.data === null || (missing && !(checkedSince && !copy.checking))
        ? 'loading'
        : 'ready';
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [saving, setSaving] = useState(false);
  // The form starts afresh from the stored record when this changes: after a save or a reload.
  const [formKey, setFormKey] = useState(0);
  // The record the form was drawn from: a save goes out over its version, not the copy's newest, so
  // a newer record that lands under an open form meets a conflict instead of being overwritten.
  const [drawn, setDrawn] = useState<{ key: number; doc: D } | null>(null);
  if (doc && (drawn === null || drawn.key !== formKey)) setDrawn({ key: formKey, doc });

  async function save(read: D, values: V) {
    setSaving(true);
    setOutcome(null);
    try {
      const result = await spec.save(api, id, read, values);
      if (result.kind === 'conflict') {
        setOutcome('conflict');
      } else {
        spec.put(client, result.doc);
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
        <Loaded status={status} onRetry={copy.reload}>
          <PageState state="notFound">{t(`lists.${kind}.notThere`)}</PageState>
        </Loaded>
      </Stack>
    );
  }

  return (
    <Loaded status={status} onRetry={copy.reload}>
      <PageShell
        title={spec.head(doc).name}
        subtitle={spec.head(doc).code}
        back={back}
        status="ready"
        onRetry={copy.reload}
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
                  setOutcome(null);
                  // The check brings their newer record; the form starts afresh from it.
                  void copy.check().then(() => setFormKey((n) => n + 1));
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
          // `drawn` is set in the render that first has the record, before the form can be pressed.
          onSave: (values) => void save(drawn!.doc, values),
        })}
      </PageShell>
    </Loaded>
  );
}
