import {
  type CustomerDoc,
  can,
  normalisePhone,
  type ProductDoc,
  type SaveProductRequest,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { PageState } from '../../components/organisms/PageState';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import type { Api, DeleteResult } from '../../api';
import { IconPhone } from '@tabler/icons-react';
import { QuickActs, type QuickAct } from '../../components/atoms/QuickActs';
import type { RecordCard } from '../../components/organisms/PageHeader';
import type { EditAct } from '../../components/molecules/RecordActs';
import { RecordSections } from '../../components/organisms/SectionCard';
import { ICON_SIZES } from '../../design-system/tokens';
import { callHref } from '../../staffNames';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import { type CopyData, dropDoc, putDoc, useCopy } from '../../copies';
import { type ListKind, textIn } from '../../listSheet';
import { Loaded } from '../../frame/Loaded';
import type { PageProps } from '../../page';
import { useRecordEdit } from '../../useRecordEdit';
import { DangerZone } from '../../components/organisms/DangerZone';
import { CustomerForm } from '../../parts/CustomerForm';
import { DeleteRecordDialog } from '../../parts/DeleteRecordDialog';
import { ProductForm } from '../../parts/ProductForm';
import { SaveMessage } from '../../components/organisms/SaveMessage';
import { BackLink } from '../../components/atoms/BackLink';
import { PageShell } from '../../parts/PageShell';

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
  /** The delete for good over the version read: deleted (already deleted is the same end) or a newer record. */
  remove: (api: Api, id: string, read: D) => Promise<DeleteResult>;
  head: (doc: D) => { name: string; code: string };
  /** The number a phone's quick act calls and the words naming the row of acts; null for a kind with no call. */
  call: { words: 'lists.customers.acts'; number: (doc: D) => string } | null;
  /** The sections (by the form's fold ids) a save changed, drawn open after it on a phone. */
  changed: (read: D, values: V) => string[];
  /** The words for a 400, when it is one of this kind's outcomes (a product the server refuses). */
  refusedOn400: boolean;
  refusedWords: 'lists.products.saveRefused' | 'lists.customers.saveFailed';
  form: (props: {
    formKey: number | string;
    doc: D;
    editable: boolean;
    saving: boolean;
    reading: boolean;
    onDirty: (dirty: boolean) => void;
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
  remove: (api, id, read) => api.deleteCustomer(id, read.version),
  head: (doc) => doc.customer,
  call: { words: 'lists.customers.acts', number: (doc) => textIn(doc.customer.extra['phone']) },
  changed: (read, { extra }) =>
    (
      [
        ['contacts', 'phone'],
        ['address', 'address'],
        ['note', 'note'],
      ] as const
    )
      .filter(([, key]) => {
        const was = textIn(read.customer.extra[key]);
        const now = textIn(extra[key]);
        return key === 'phone' ? normalisePhone(was) !== normalisePhone(now) : was !== now;
      })
      .map(([section]) => section),
  refusedOn400: false,
  refusedWords: 'lists.customers.saveFailed', // never shown: a customer has no refused outcome
  form: ({ formKey, doc, editable, saving, reading, onDirty, onSave }) => (
    <CustomerForm
      key={formKey}
      doc={doc}
      editable={editable}
      saving={saving}
      reading={reading}
      onDirty={onDirty}
      onSave={(name, extra) => onSave({ name, extra })}
    />
  ),
};

const PRODUCT: Spec<ProductDoc, ProductValues> = {
  find: (data, id) =>
    (data as CopyData['products']).products.find((doc) => doc.product.id === id) ?? null,
  put: (client, doc) => putDoc(client, 'products', doc),
  save: (api, id, read, values) => api.saveProduct(id, { version: read.version, ...values }),
  remove: (api, id, read) => api.deleteProduct(id, read.version),
  head: (doc) => doc.product,
  call: null,
  changed: (read, values) => [
    ...(read.product.unit !== values.unit || read.product.price !== values.price
      ? ['unitPrice']
      : []),
    ...(read.product.stocked !== values.stocked ? ['stock'] : []),
    ...(textIn(read.product.extra['note']) !== textIn(values.extra?.['note']) ? ['note'] : []),
  ],
  refusedOn400: true,
  refusedWords: 'lists.products.saveRefused',
  form: ({ formKey, doc, editable, saving, reading, onDirty, onSave }) => (
    <ProductForm
      key={formKey}
      doc={doc}
      editable={editable}
      saving={saving}
      reading={reading}
      onDirty={onDirty}
      onSave={onSave}
    />
  ),
};

/**
 * One customer or product as the old app's cards: the name and code over its form. Whoever may
 * edit orders changes the fields and saves them over the version read: a conflict, a failure or a
 * refusal keeps what was typed. On a phone the page is read first: the head is the card (the pencil
 * for whoever may edit, a customer's call under it), the sections are folded rows with their grey
 * lines, a pull from the top checks the copy, and the pencil opens every box, a save opening the
 * rows it changed. The note card is drawn for whoever may edit, empty or not, else a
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
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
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
  const record = useRecordEdit(page, doc, { refusedOn400: spec.refusedOn400 });
  const onPhone = usePhone();
  // The form holds typed changes not saved yet: it stays drawn, as a phone's edit, if the window narrows.
  const [typed, setTyped] = useState(false);
  const editing = record.editing || (onPhone && typed);
  const editable = can(user, `${kind}.canEdit`);
  const deletable = can(user, `${kind}.canDelete`);
  // A pull from the page's top checks the list's copy while the record is read, never over typed boxes.
  const pulling = usePullMark(
    () => copy.check(),
    onPhone && !editing && doc !== null,
    t('common.copyRefresh'),
  );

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

  const edit: EditAct | undefined = editable
    ? {
        editing,
        edit: t('person.edit'),
        stop: t('person.stopEdit'),
        onEdit: () => record.edit(true),
        onStop: () => record.edit(false),
      }
    : undefined;
  // On a phone the head is the card: the title row (the way back, the pencil or its cancel) over the name and the code.
  const card: RecordCard = { code: spec.head(doc).code, parent: t(`nav.${kind}`), edit };
  const number = spec.call?.number(doc) ?? '';
  const call = callHref(number);
  const quick: QuickAct[] =
    call && !editing
      ? [
          {
            key: 'call',
            label: t('staff.call'),
            icon: <IconPhone size={ICON_SIZES.button} />,
            href: call,
            only: 'phone' as const,
          },
        ]
      : [];

  return (
    <Loaded status={status} onRetry={copy.reload}>
      <PageShell
        title={spec.head(doc).name}
        subtitle={spec.head(doc).code}
        back={back}
        card={card}
        status="ready"
        onRetry={copy.reload}
      >
        {pulling}
        {onPhone && spec.call && quick.length > 0 && (
          <QuickActs label={t(spec.call.words)} acts={quick} />
        )}
        <SaveMessage
          outcome={record.outcome}
          words={{
            saved: t(`lists.${kind}.saved`),
            failed: t(`lists.${kind}.saveFailed`),
            forbidden: t(`lists.${kind}.saveForbidden`),
            refused: t(spec.refusedWords),
            conflict: t(`lists.${kind}.conflict`),
            reload: t(`lists.${kind}.conflictReload`),
          }}
          // The check brings their newer record; the form starts afresh from it.
          onReload={() => void record.reload(() => copy.check())}
        />
        <RecordSections
          editing={editing}
          keptOpen={onPhone && !editing ? record.keptOpen : []}
          nothing={t('person.nothingYet')}
        >
          {spec.form({
            // Read on a phone, a newer record (a pull, the copy's own check) draws the form afresh; an open form keeps its boxes and meets the conflict on save.
            formKey: onPhone && !editing ? `${record.formKey}:${doc.version}` : record.formKey,
            doc,
            editable,
            saving: record.saving,
            reading: onPhone && !editing,
            onDirty: setTyped,
            onSave: (values) =>
              void record.save(
                // `drawn` is set in the render that first has the record, before the form can be pressed.
                () => spec.save(api, id, record.drawn!, values),
                {
                  // `typed` goes false with the record the save took, so a phone draws the read at once, not one more form
                  put: (written) => {
                    setTyped(false);
                    spec.put(client, written);
                  },
                  sections: spec.changed(record.drawn!, values),
                },
              ),
          })}
        </RecordSections>
        {deletable && (
          <DangerZone
            collapsible
            rows={[
              {
                title: t(`lists.${kind}.delete`),
                line: t('lists.deleteLine'),
                icon: <IconTrash size={ICON_SIZES.field} />,
                onAct: () => setAsking(true),
              },
            ]}
          />
        )}
        {asking && (
          <DeleteRecordDialog
            page={page}
            kind={kind}
            name={spec.head(doc).name}
            code={spec.head(doc).code}
            remove={() => spec.remove(api, id, doc)}
            onClose={() => setAsking(false)}
            onConflict={() => void copy.check()}
            onDeleted={() => {
              // The list, which says who went; the copy then drops the record, so the page never draws itself without it.
              void navigate(`/${kind}`, { state: { deleted: spec.head(doc).name } });
              dropDoc(client, kind, id);
            }}
          />
        )}
      </PageShell>
    </Loaded>
  );
}
