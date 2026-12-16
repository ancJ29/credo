import {
  type CopyMoved,
  type CustomerDoc,
  type CustomField,
  can,
  CODE_TAKEN,
  normalisePhone,
  phoneShown,
  type ProductDoc,
  type SaveProductRequest,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { PageState } from '../../components/organisms/PageState';
import { type ReactNode, useState } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';
import type { Api, DeleteRecordResult, RecordSaved, SaveRecordResult } from '../../api';
import { IconPhone } from '@tabler/icons-react';
import { QuickActs, type QuickAct } from '../../components/atoms/QuickActs';
import type { RecordCard } from '../../components/organisms/PageHeader';
import { type EditAct, RecordActs } from '../../components/molecules/RecordActs';
import { RecordSections } from '../../components/organisms/SectionCard';
import { ICON_SIZES } from '../../design-system/tokens';
import { callHref } from '../../staffNames';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import { type CopyData, dropDoc, putDoc, useCopy, useSought } from '../../copies';
import { useListFields } from '../../listFields';
import type { ListKind } from '../../listSheet';
import { textIn } from '../../listSheet';
import { Loaded } from '../../frame/Loaded';
import type { PageProps } from '../../page';
import { useBefore } from '../../useBefore';
import { useRecordEdit } from '../../useRecordEdit';
import { FormMessage } from '../../components/molecules/FormMessage';
import { DangerZone } from '../../components/organisms/DangerZone';
import { CustomerForm } from '../../parts/CustomerForm';
import { DeleteRecordDialog } from '../../parts/DeleteRecordDialog';
import { ProductForm } from '../../parts/ProductForm';
import { ProductStockOf } from '../../parts/ProductStock';
import { SaveMessage } from '../../components/organisms/SaveMessage';
import { BackLink } from '../../components/atoms/BackLink';
import { PageShell } from '../../parts/PageShell';

/** What one kind of record gives the page: its read, its save, its form and its outcomes. */
type Spec<D, V> = {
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
  /** The name and the code the page is headed by, and the line under the title from 768 (a customer's code and phone, a product's code). */
  head: (doc: D) => { name: string; code: string; line: string };
  /** The number a phone's quick act calls and the words naming the row of acts; null for a kind with no call. */
  call: { words: 'lists.customers.acts'; number: (doc: D) => string } | null;
  /** The sections (by the form's fold ids) a save changed, drawn open after it on a phone. */
  changed: (read: D, values: V) => string[];
  /** The words for a 400, when it is one of this kind's outcomes (a product the server refuses). */
  refusedOn400: boolean;
  refusedWords: 'lists.products.saveRefused' | 'lists.customers.saveFailed';
  /** What the record's page draws besides its form's own facts (a product's figures): none for a kind with none. */
  stock: (page: PageProps, doc: D) => ReactNode;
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
type CustomerValues = { code: string; name: string; extra: Record<string, unknown> };
type ProductValues = Omit<SaveProductRequest, 'version'>;

const CUSTOMER: Spec<CustomerDoc, CustomerValues> = {
  find: (data, id) =>
    (data as CopyData['customers']).records.find(({ record }) => record.id === id) ?? null,
  put: (client, doc, copy) => putDoc(client, 'customers', doc, copy),
  save: (api, id, read, values) => api.saveCustomer(id, { version: read.v, ...values }),
  remove: (api, id, read) => api.deleteCustomer(id, read.v),
  holderOf: (data, id, code) =>
    (data as CopyData['customers']).records.find(
      ({ record }) => record.id !== id && record.code === code,
    )?.record.name ?? null,
  head: ({ record: customer }) => ({
    name: customer.name,
    code: customer.code,
    line: [customer.code, phoneShown(textIn(customer.extra['phone']))].filter(Boolean).join(' · '),
  }),
  call: { words: 'lists.customers.acts', number: (doc) => textIn(doc.record.extra['phone']) },
  changed: (read, { extra }) => [
    ...(
      [
        ['contacts', 'phone'],
        ['address', 'address'],
        ['note', 'note'],
      ] as const
    )
      .filter(([, key]) => {
        const was = textIn(read.record.extra[key]);
        const now = textIn(extra[key]);
        return key === 'phone' ? normalisePhone(was) !== normalisePhone(now) : was !== now;
      })
      .map(([section]) => section),
    ...(ownChanged(read.record.extra, extra, ['phone', 'address', 'note']) ? ['own'] : []),
  ],
  refusedOn400: false,
  refusedWords: 'lists.customers.saveFailed', // never shown: a customer has no refused outcome
  stock: () => null,
  form: ({ formKey, doc, fields, editing, saving, taken, holderOf, danger, onUndo, onSave }) => (
    <CustomerForm
      key={formKey}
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

const PRODUCT: Spec<ProductDoc, ProductValues> = {
  find: (data, id) =>
    (data as CopyData['products']).records.find(({ record }) => record.id === id) ?? null,
  put: (client, doc, copy) => putDoc(client, 'products', doc, copy),
  save: (api, id, read, values) => api.saveProduct(id, { version: read.v, ...values }),
  remove: (api, id, read) => api.deleteProduct(id, read.v),
  holderOf: (data, id, code) =>
    (data as CopyData['products']).records.find(
      ({ record }) => record.id !== id && record.code === code,
    )?.record.name ?? null,
  head: ({ record }) => ({ name: record.name, code: record.code, line: record.code }),
  call: null,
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
      onUndo={onUndo}
      onSave={onSave}
      taken={taken}
      holderOf={holderOf}
    />
  ),
};

/**
 * One customer or product: the name and code over its form. Whoever may
 * edit orders changes the fields and saves them over the version read: a conflict, a failure or a
 * refusal keeps what was typed. A record is read first at every width: "Sửa" in the head (the pencil on a phone) turns
 * the details into boxes, the save bar counts the changes with an undo, the danger zone is not drawn while the boxes are
 * open, and the address's state can say `edit: true` to open the page editing. On a phone the head is the card (the
 * pencil for whoever may edit, a customer's call under it), the sections are folded rows with their grey lines, a pull
 * from the top checks the copy, and a save opens the rows it changed. The code is a box of the form, saved with the rest in the same write.
 */
export function RecordPage({ kind, ...page }: PageProps & { kind: ListKind }) {
  return PAGES[kind](kind, page);
}

/** One entry for each kind: a kind added to the list table without one is a type error. */
const PAGES: Record<ListKind, (kind: ListKind, page: PageProps) => ReactNode> = {
  customers: (kind, page) => <OwnRecord kind={kind} spec={CUSTOMER} page={page} />,
  products: (kind, page) => <OwnRecord kind={kind} spec={PRODUCT} page={page} />,
};

/** What a record's page holds of its list's own fields: the fields, whether the copy of them has answered,
 * and its version. */
type OwnFields = ReturnType<typeof useListFields>;

/** A record's page: the company's own fields of its kind are read with it, and the page waits for the copy of them. */
function OwnRecord<D extends { v: string }, V>({
  kind,
  spec,
  page,
}: {
  kind: ListKind;
  spec: Spec<D, V>;
  page: PageProps;
}) {
  const own = useListFields(kind, page);
  return <Record kind={kind} spec={spec} page={page} own={own} />;
}

function Record<D extends { v: string }, V>({
  kind,
  spec,
  page,
  own,
}: {
  kind: ListKind;
  spec: Spec<D, V>;
  page: PageProps;
  /** The own fields of the kind, which the form draws. */
  own: OwnFields;
}) {
  const { api, user } = page;
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const copy = useCopy(kind, page);
  // The record is read from the copy, so a page that has the record has the copy it came from.
  const seen = copy.data ? { data: copy.data, doc: spec.find(copy.data, id) } : null;
  const doc = seen?.doc ?? null;
  const sought = useSought(copy, doc !== null);
  // The form takes its boxes once, as it is drawn: the page waits for the fields' copy, answered or failed.
  const status = !own.answered ? ('loading' as const) : sought;
  // The page opens editing where the address's state says so (the list's "Sửa thông tin"); one who may not edit reads.
  const routed = useLocation().state as { edit?: unknown } | null;
  const record = useRecordEdit(page, doc, {
    refusedOn400: spec.refusedOn400,
    editing: routed?.edit === true,
  });
  // An add pressed again that met its earlier press opened this page: said until the record is saved here.
  const { before, drop } = useBefore();
  const onPhone = usePhone();
  const editable = can(user, `${kind}.canEdit`);
  const deletable = can(user, `${kind}.canDelete`);
  // The edit asks no width: a record is read until "Sửa", at every width.
  const editing = editable && record.editing;
  // A pull from the page's top checks the list's copy while the record is read, never over typed boxes.
  const pulling = usePullMark(
    () => copy.check(),
    onPhone && !editing && doc !== null,
    t('common.copyRefresh'),
  );

  // A code another record holds is said at the form's box, with whose it is, and no second message is drawn.
  const taken = record.detail === CODE_TAKEN;
  const back = { href: `/${kind}`, children: t(`lists.${kind}.back`) };

  // Without the record (loading, failed or not found) the way back is drawn here, above the state; with it, the shell draws it.
  if (!seen || !doc) {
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
  const head = spec.head(doc);
  // On a phone the head is the card: the title row (the way back, the pencil or its cancel) over the name and the code.
  const card: RecordCard = { code: head.code, parent: t(`nav.${kind}`), edit };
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

  // The danger zone: the form places it, and draws none while the boxes are open.
  const danger = deletable ? (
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
  ) : undefined;

  return (
    <Loaded status={status} onRetry={copy.reload}>
      <PageShell
        title={head.name}
        subtitle={head.line}
        actions={edit ? <RecordActs acts={quick} edit={edit} /> : undefined}
        back={back}
        card={card}
        status="ready"
        onRetry={copy.reload}
      >
        {pulling}
        {before && <FormMessage kind="warning">{t('parts.savedBefore')}</FormMessage>}
        {onPhone && spec.call && quick.length > 0 && (
          <QuickActs label={t(spec.call.words)} acts={quick} />
        )}
        <SaveMessage
          outcome={taken ? null : record.outcome}
          words={{
            saved: t(`lists.${kind}.saved`),
            failed: t(`lists.${kind}.saveFailed`),
            forbidden: t(`lists.${kind}.saveForbidden`),
            refused: t(spec.refusedWords),
            conflict: t(`lists.${kind}.conflict`),
            reload: t(`lists.${kind}.conflictReload`),
          }}
          // The refusal carried their newer record: the copy takes it, unless a check has brought it, or a newer one,
          // since the form was drawn. The form starts afresh from it.
          onReload={() => {
            if (doc.v === record.drawn!.v) spec.put(client, record.theirs!);
            record.reload();
          }}
        />
        <RecordSections
          editing={editing}
          keptOpen={onPhone && !editing ? record.keptOpen : []}
          nothing={t('person.nothingYet')}
        >
          {spec.form({
            // Read, a newer record (a pull, the copy's own check) draws the form afresh; an open form keeps its boxes and meets the conflict on save.
            formKey: !editing ? `${record.formKey}:${doc.v}:${own.version}` : record.formKey,
            doc,
            fields: own.fields,
            editing,
            saving: record.saving,
            taken,
            holderOf: (code) => spec.holderOf(seen.data, id, code),
            danger: !editing ? danger : undefined,
            stock: spec.stock(page, doc),
            onUndo: () => record.edit(false),
            onSave: (values) =>
              void record.save<RecordSaved<D>>(
                // `drawn` is set in the render that first has the record, before the form can be pressed.
                () => spec.save(api, id, record.drawn!, values),
                {
                  put: (written, { copy: moved }) => {
                    spec.put(client, written, moved);
                    drop();
                  },
                  sections: spec.changed(record.drawn!, values),
                },
              ),
          })}
        </RecordSections>
        {asking && (
          <DeleteRecordDialog
            page={page}
            kind={kind}
            name={head.name}
            code={head.code}
            remove={() => spec.remove(api, id, doc)}
            onClose={() => setAsking(false)}
            onConflict={(theirs) => spec.put(client, theirs)}
            onDeleted={(moved) => {
              // The list, which says who went; the copy then drops the record, so the page never draws itself without it.
              void navigate(`/${kind}`, { state: { deleted: head.name } });
              dropDoc(client, kind, id, moved);
            }}
          />
        )}
      </PageShell>
    </Loaded>
  );
}
