import { can, CODE_TAKEN } from '@credo/shared';
import { Box, Stack, Text, Title } from '@mantine/core';
import { IconLink, IconPencil, IconTrash } from '@tabler/icons-react';
import { PageState } from '../../components/organisms/PageState';
import { type ReactNode, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';
import type { RecordSaved } from '../../api';
import type { RecordCard } from '../../components/organisms/PageHeader';
import { type EditAct, RecordActs } from '../../components/molecules/RecordActs';
import { RecordSections } from '../../components/organisms/SectionCard';
import { ICON_SIZES, TOKENS, TYPE } from '../../design-system/tokens';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import { dropDoc, useCopy, useSought } from '../../copies';
import { useListFields } from '../../listFields';
import type { ListKind } from '../../listSheet';
import { Loaded } from '../../frame/Loaded';
import type { PageProps } from '../../page';
import { seesPrices } from '../../sees';
import { useBefore } from '../../useBefore';
import { useRecordEdit } from '../../useRecordEdit';
import { FormMessage } from '../../components/molecules/FormMessage';
import { DangerZone } from '../../components/organisms/DangerZone';
import { DeleteRecordDialog } from '../../parts/DeleteRecordDialog';
import { SaveMessage } from '../../components/organisms/SaveMessage';
import { ActionButton } from '../../components/atoms/ActionButton';
import { BackLink } from '../../components/atoms/BackLink';
import headClasses from '../../parts/OrderHead.module.css';
import { RecordHead } from '../../parts/RecordHead';
import { TrackLinkDialog } from '../../parts/TrackLinkDialog';
import { EditFoot } from '../../parts/EditFoot';
import { PageShell } from '../../parts/PageShell';
import { CUSTOMER, PRODUCT, type Spec } from './recordSpecs';
import { pinOn } from '../../pin';

/**
 * One customer or product: the name and code over its form. From 768, while read, it is drawn as an order's page is:
 * the head, one row of acts ("Sửa" first, the delete at its end) and one card of facts (`Spec.facts`); the form is a
 * phone's and the edit's. Whoever may
 * edit orders changes the fields and saves them over the version read: a conflict, a failure or a
 * refusal keeps what was typed. A record is read first at every width: "Sửa" in the head (the pencil on a phone) turns
 * the details into boxes, the save bar counts the changes with an undo, the danger zone is not drawn while the boxes are
 * open, and the address's state can say `edit: true` to open the page editing. On a phone the head is the card (the
 * pencil for whoever may edit), the sections are folded rows with their grey lines, a pull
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
  const [linking, setLinking] = useState(false);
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
  // Who makes a link can open it, so it takes both rights, as the server asks; off, nothing is drawn.
  const linkable =
    spec.linked &&
    page.tracks === true &&
    can(user, 'customers.canEdit') &&
    can(user, 'orders.canView');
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
  const card: RecordCard = {
    code: head.code,
    parent: t(`nav.${kind}`),
    edit,
    // a phone's "⋯" holds the tracking link
    more: linkable
      ? {
          label: t('person.moreActs'),
          acts: [
            {
              label: t('track.send'),
              icon: <IconLink size={ICON_SIZES.button} />,
              onClick: () => setLinking(true),
            },
          ],
        }
      : undefined,
  };
  // What the page says of the last write, and of an add pressed again.
  const said = (
    <>
      {before && <FormMessage kind="warning">{t('parts.savedBefore')}</FormMessage>}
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
    </>
  );
  const asked = asking && (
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
  );
  const linkWindow = linking && (
    <TrackLinkDialog
      page={page}
      customer={{ id, name: head.name, code: head.code }}
      onClose={() => setLinking(false)}
    />
  );
  const linkIcon = <IconLink size={ICON_SIZES.button} />;
  const heading = (
    <div className={headClasses.heading}>
      <Title order={2} className={headClasses.number}>
        {head.name}
      </Title>
      <Text span {...TYPE.caption} style={TOKENS.codeFace}>
        {head.code}
      </Text>
    </div>
  );
  // Read from 768: the head, its one row of acts and the card, with no form.
  if (!onPhone && !editing) {
    return (
      <Loaded status={status} onRetry={copy.reload}>
        <Stack gap="md">
          <RecordHead back={back} title={heading}>
            {edit && (
              <div data-act="press">
                <ActionButton
                  meaning="main"
                  tall
                  icon={<IconPencil size={ICON_SIZES.button} />}
                  onClick={edit.onEdit}
                >
                  {edit.edit}
                </ActionButton>
              </div>
            )}
            {linkable && (
              <div data-act="press">
                <ActionButton meaning="other" tall icon={linkIcon} onClick={() => setLinking(true)}>
                  {t('track.send')}
                </ActionButton>
              </div>
            )}
            {deletable && (
              <div data-act="take">
                <ActionButton
                  meaning="other"
                  actColour="danger"
                  icon={<IconTrash size={ICON_SIZES.button} />}
                  onClick={() => setAsking(true)}
                >
                  {t(`lists.${kind}.delete`)}
                </ActionButton>
              </div>
            )}
          </RecordHead>
          {said}
          {spec.facts(page, doc, own.fields)}
          {asked}
          {linkWindow}
        </Stack>
      </Loaded>
    );
  }
  // The danger zone: the form places it, and draws none while the boxes are open.
  const danger = deletable ? (
    <DangerZone
      collapsible
      rows={[
        {
          title: t(`lists.${kind}.delete`),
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
        subtitle={
          <Text span inherit style={TOKENS.codeFace}>
            {head.code}
          </Text>
        }
        // From 768 an edited record keeps the read head, so "Hủy" stands where "Sửa" stood.
        head={
          onPhone || !edit ? undefined : (
            <Box pb="xs">
              <RecordHead back={back} title={heading}>
                <div data-act="press">
                  <RecordActs acts={[]} edit={edit} />
                </div>
              </RecordHead>
            </Box>
          )
        }
        back={back}
        card={card}
        foot={onPhone && edit && <EditFoot edit={edit} />}
        status="ready"
        onRetry={copy.reload}
      >
        {pulling}
        {said}
        <RecordSections
          editing={editing}
          foldEditing={onPhone}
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
            prices: seesPrices(page.user),
            pricesRequired: page.pricesRequired !== false,
            stockKept: page.stockKept !== false,
            pinOn: pinOn(page),
            usualPlaces: page.usualPlaces === true,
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
        {asked}
        {linkWindow}
      </PageShell>
    </Loaded>
  );
}
