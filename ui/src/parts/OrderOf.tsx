import {
  can,
  correctable,
  orderDayOf,
  type EmployeeDoc,
  type Language,
  type SavedOrder,
  shownStatusOf,
  unpartedStatusOf,
} from '@credo/shared';
import { useOrderOf } from './useOrderOf';
import { useTranslation } from 'react-i18next';
import { Box, Group, Text } from '@mantine/core';
import { IconCopy, IconMessages, IconPencil } from '@tabler/icons-react';
import { useNavigate } from 'react-router';
import { failedWords } from '../failedWords';
import { Loaded } from '../frame/Loaded';
import { type SendChoice } from './OrderSend';
import { AddPersonDialog } from './AddPersonDialog';
import { Editor } from './OrderForm';
import { OrderStatusRow, useReopenAct } from './OrderSteps';
import { useBackAct } from './StatusMoves';
import { deliveryPathFor } from './personPaths';
import { putOrder, showDelivery } from '../copies';
import { NAME_MARK, NamedIn, PersonName } from '../components/atoms/PersonName';
import { mayReturnOf, useCustomerReturn } from './CustomerReturn';
import { GoodsBack, mayReceiveBack } from './GoodsBack';
import { useDayMove } from './DeliveryDayMove';
import { OrderCorrect } from './OrderCorrect';
import { UnsavedEdit } from './UnsavedOrders';
import { linesAndNoteAlone } from './keptEdit';
import { OpenToDeliver, opensToDeliver } from './OpenToDeliver';
import { useWide } from '../useWide';
import { NotThere } from './NotThere';
import { SaveMessage, type RecordOutcome } from '../components/organisms/SaveMessage';
import { type EditAct } from '../components/molecules/RecordActs';
import { ActionMenu } from '../components/atoms/ActionMenu';
import { ActionButton } from '../components/atoms/ActionButton';
import { useListFields } from '../listFields';
import { useOwnWindow } from './RecordOwn';
import { OrderHead } from './OrderHead';
import { shownDay } from '../day';
import { seesPrices } from '../sees';
import { ICON_SIZES } from '../design-system/tokens';
import type { PageProps } from '../page';
import { CopyFailed } from './CopyAge';
import { PageShell } from './PageShell';
import { FormMessage } from '../components/molecules/FormMessage';
import { RecordSections, SectionCard } from '../components/organisms/SectionCard';
import { OrderView } from './OrderView';
import { OrderMemos } from './OrderMemos';
import { OrderMarks } from './OrderSays';

/** What a draft's save left, said once: saved, failed (a deleted record named), not allowed, or over someone else's newer order, which its act shows. */
export function SaveSays({
  outcome,
  detail,
  onReload,
}: {
  outcome: RecordOutcome;
  detail: string | null;
  onReload: () => void;
}) {
  const { t } = useTranslation();
  return (
    <SaveMessage
      outcome={outcome}
      words={{
        saved: t('orders.done.saved'),
        failed: failedWords(t, t('orders.saveFailed'), detail),
        forbidden: t('orders.saveForbidden'),
        conflict: t('orders.conflict'),
        reload: t('orders.showTheirs'),
      }}
      onReload={onReload}
    />
  );
}

/** The window that adds a person, drawn once by the order's page whatever the card or the dialog under it: the window's number is held by the draw its press was made in, so an answer that lands after the window closed chooses nobody. */
function AddingPerson({ page, choice }: { page: PageProps; choice: SendChoice }) {
  const { t } = useTranslation();
  const { adding } = choice;
  if (!adding) return null;
  return (
    <AddPersonDialog
      page={page}
      start={adding.typed}
      onClose={() => choice.closeAdding(adding.window)}
      over={{
        back: t('orders.toOrder'),
        onAdded: (added: EmployeeDoc, already) =>
          choice.add(adding.window, added.employee.id, added.employee.name, already),
      }}
    />
  );
}

/** The page of an order whose id is one, its day read from it. */
export function OrderOf({ page, id, day }: { page: PageProps; id: string; day: string }) {
  const { t } = useTranslation();
  const wide = useWide();
  const {
    client,
    copy,
    doc,
    done,
    editor,
    presses,
    words,
    stateWord,
    phone,
    tablet,
    money,
    i18n,
    tab,
    onTab,
    record,
    before,
    drafting,
    typed,
    setTyped,
    correcting,
    setCorrecting,
    askedCorrect,
    setAskedCorrect,
    asking,
    setAsking,
    editing,
    pulling,
    steps,
    choice,
    onTheirs,
    urgent,
    outside,
    rowsAt,
    kept,
    letEditGo,
    save,
  } = useOrderOf(page, id, day);
  // The delivery's day is changed beside the day, in the information tab: the window and its message are the page's.
  const dayMove = useDayMove(page, copy.live ?? null, (current) => showDelivery(client, current));

  // The order's own values are changed in a window of the page's, on any order not cancelled; a draft's are boxes of its form.
  const ownFields = useListFields('orders', page).fields;
  const ownWindow = useOwnWindow(page, {
    fields: ownFields,
    record: doc && { v: doc.v, extra: doc.record.extra },
    may: editor && doc !== null && !['draft', 'cancelled'].includes(doc.record.state),
    write: (extra, version) => page.api.saveOrderFields(id, { version, extra }),
    onSaved: (saved: SavedOrder) => putOrder(client, saved),
    onTheirs,
  });

  const navigate = useNavigate();
  // Whoever may create orders may copy this one: the new order's form opens filled from it.
  // With no line, the customer's words are what a copy takes, where the company takes orders by them; photos alone are
  // not copied, so such an order has nothing to copy.
  const copyable =
    doc?.record.lines.length !== 0 ||
    (page.byMessage === true && doc.record.message?.text !== undefined);
  const copyAct =
    can(page.user, 'orders.canCreate') && copyable
      ? [
          {
            label: t('orders.copy'),
            icon: <IconCopy size={ICON_SIZES.button} />,
            onClick: () => void navigate(`/orders/new?copy=${encodeURIComponent(id)}`),
          },
        ]
      : [];
  const mayCorrect = doc !== null && editor && correctable(doc.record, copy.live?.record);
  // An open correction goes when the order can no longer be changed: a delivery not read yet locks nothing.
  const correctLocked = !(
    doc !== null &&
    editor &&
    correctable(doc.record, copy.live?.record ?? { state: 'waiting' })
  );
  // A draft's form, kept while something typed stands in it, even once the order is no draft any more.
  const keptForm = !correcting && (drafting ? !phone || editing : typed);
  // An edit that came back: a draft's form takes it, a confirmed order's correction its lines and note.
  const mayGoOn = drafting || (!correctLocked && !!kept.kept && linesAndNoteAlone(kept.kept));
  const unsavedEdit = doc && kept.came && kept.kept && !correcting && !(phone && keptForm) && (
    <UnsavedEdit
      page={page}
      at={kept.kept.at}
      subject={t('orders.sendSubject', {
        number: doc.record.number,
        name: doc.record.customer.name,
      })}
      locked={!mayGoOn && !keptForm}
      // a draft's kept edit on an order confirmed since: it cannot go on, and the order is still put right
      confirmed={mayCorrect}
      onGoOn={
        !mayGoOn || keptForm
          ? undefined
          : drafting
            ? () => record.edit(true)
            : () => setAskedCorrect((was) => was + 1)
      }
      onLetGo={letEditGo}
    />
  );
  const reopen = useReopenAct(page, doc);
  const returns = useCustomerReturn(page, doc, (saved) => putOrder(client, saved), onTheirs);
  const stored = (saved: Parameters<typeof putOrder>[1]) => putOrder(client, saved);
  // the step before is a menu act too, pressed at once
  const back = useBackAct(
    page,
    'order',
    doc,
    (status) => page.api.moveOrderStatus(doc!.record.id, { version: doc!.v, status }),
    stored,
    onTheirs,
  );
  // "Chuyển về nháp" is a menu act at every width, after the copy.
  const reopenActs = reopen
    ? [
        {
          label: reopen.word,
          icon: reopen.icon,
          onClick: () => setAsking('reopen'),
        },
      ]
    : [];
  // "Sửa đơn" leads the menu; then, at every width, the copy, the move back and the reopen.
  const correctActs =
    mayCorrect && !(typed && !drafting)
      ? [
          {
            label: t('orders.correct'),
            icon: <IconPencil size={ICON_SIZES.button} />,
            onClick: () => setAskedCorrect((was) => was + 1),
          },
        ]
      : [];
  const orderActs = [...copyAct, ...back.acts, ...reopenActs];
  const edit: EditAct | undefined = drafting
    ? {
        editing,
        // the draft's edit reads as the correction of a confirmed order does
        edit: t('orders.correct'),
        stop: t('person.stopEdit'),
        onEdit: () => record.edit(true),
      }
    : undefined;

  // Below a PC the urgent mark is in the menu, so that the row of acts stays one row.
  const urgentActs =
    !wide && urgent.act
      ? [
          {
            label: urgent.act.word,
            icon: urgent.act.icon,
            onClick: urgent.act.onPress,
            disabled: urgent.act.disabled,
          },
        ]
      : [];
  // The "⋯" menu: the copy, the correction and the move back to draft at every width; a phone adds the edit of a draft first.
  const menuActs = phone
    ? [
        ...(edit && !edit.editing
          ? [
              {
                label: edit.edit,
                icon: <IconPencil size={ICON_SIZES.button} />,
                onClick: edit.onEdit,
              },
            ]
          : []),
        ...correctActs,
        ...urgentActs,
        ...orderActs,
      ]
    : [...correctActs, ...urgentActs, ...orderActs];

  // The page's own main act, besides the next move: the press to the driver's page, or the confirm and the send (a card, a dialog or a quick act).
  // A confirmed order's give is not one: the row's next step is filled, the give only at a step with none.
  const otherMain =
    doc !== null &&
    ((doc.record.state === 'confirmed' &&
      doc.record.request !== null &&
      opensToDeliver(page.user, { ...doc.record.request, state: 'waiting' }, wide)) ||
      presses.acts(doc.record).has('confirm'));

  // The notices' acts, each filled only where nothing before it is: the page has one filled button.
  const backMain = doc !== null && !otherMain && mayReceiveBack(page, doc);

  // The one act the "⋯" menu would hold stands with the order's other presses: in the status row; on a delivered order
  // beside "Khách trả hàng"; on a cancelled one under its box.
  const lone = menuActs.length === 1 && !correcting ? menuActs[0] : undefined;
  // From 768 every act stands in the head's one row, so the lone one is there too.
  const lonePlace = !phone
    ? 'row'
    : doc && mayReturnOf(page.user, doc.record)
      ? 'return'
      : doc?.record.state === 'cancelled' && !keptForm
        ? 'box'
        : 'row';
  const lonePress = lone && lonePlace !== 'row' && (
    <ActionButton meaning="other" icon={lone.icon} onClick={lone.onClick}>
      {lone.label}
    </ActionButton>
  );

  // Every status button of the order in one row, at the top of the page under the customer's line, at every width.
  const statusRow = doc && (
    <OrderStatusRow
      key={`moves:${rowsAt}`}
      page={page}
      doc={doc}
      steps={steps}
      choice={choice}
      inline={!phone}
      unsaved={typed && drafting}
      filled={!otherMain && !backMain}
      urgent={wide ? urgent.act : undefined}
      lone={lonePlace === 'row' ? lone : undefined}
      outside={outside}
      back={back}
      says={urgent.says}
      asking={asking}
      onAsk={setAsking}
      onDone={stored}
      onTheirs={onTheirs}
    />
  );

  // The take-away ("Hủy"): a phone's last part, after the tabs and their open panel; from 768 at the end of the acts' row.
  const cancelRow = doc && (
    <OrderStatusRow
      key={`cancel:${rowsAt}`}
      part="cancel"
      inline={!phone}
      page={page}
      doc={doc}
      steps={steps}
      choice={choice}
      unsaved={typed && drafting}
      filled={false}
      asking={asking}
      onAsk={setAsking}
      onDone={stored}
      onTheirs={onTheirs}
    />
  );

  const toDriver = doc?.record.state === 'confirmed' && doc.record.request && (
    <OpenToDeliver page={page} request={{ ...doc.record.request, state: 'waiting' }} />
  );
  // From 768 the head holds every act in one row: the steps', the press to the driver's page, the return, "⋯", the take-away.
  const acts = phone ? (
    statusRow
  ) : (
    <>
      {statusRow}
      <div data-act="press">{toDriver}</div>
      <div data-act="press">{returns.press}</div>
      {cancelRow}
    </>
  );

  return (
    <Loaded status={copy.status} onRetry={copy.reload}>
      {doc === null ? (
        <NotThere back={{ href: '/orders', children: t('orders.back') }}>
          {t('orders.orderNotThere')}
        </NotThere>
      ) : (
        // a tablet holds a draft's form and the correction to a column; the order read takes the page's width
        <Box maw={tablet && (keptForm || correcting) ? 640 : undefined}>
          <PageShell
            title={t('orders.orderTitle', { number: doc.record.number })}
            back={{ href: '/orders', children: t('orders.back') }}
            head={
              // from 768 what comes under the acts stands as far from them as under a note's
              <Box mb={phone ? undefined : 'xs'}>
                <OrderHead
                  number={t('orders.orderTitle', { number: doc.record.number })}
                  code={doc.record.number}
                  status={doc.record.state}
                  statusWord={words.of('order', doc.record)}
                  statusColour={words.colourOf('order', doc.record)}
                  statusIcon={words.iconOf('order', doc.record)}
                  // from 768 the day stands in the card, and the total in the goods' table
                  facts={
                    phone
                      ? [
                          shownDay(orderDayOf(doc.record), i18n.language as Language),
                          ...(seesPrices(page.user) && doc.record.total !== undefined
                            ? [money(doc.record.total)]
                            : []),
                        ].join(' · ')
                      : ''
                  }
                  menu={
                    menuActs.length > 1 && !correcting ? (
                      <ActionMenu label={t('person.moreActs')} acts={menuActs} />
                    ) : undefined
                  }
                  back={{
                    href: '/orders',
                    children: t('orders.back'),
                    parent: t('nav.orders'),
                  }}
                  stopEdit={
                    phone && editing && drafting ? (
                      <ActionButton meaning="quiet" onClick={letEditGo}>
                        {t('person.stopEdit')}
                      </ActionButton>
                    ) : undefined
                  }
                  tags={<OrderMarks order={doc.record} page={page} />}
                  rest={
                    shownStatusOf(words.flow, doc.record) === 'parted'
                      ? t('orders.restAt', {
                          step:
                            words.named('order', unpartedStatusOf(words.flow, doc.record)) ??
                            stateWord(doc.record.state),
                        })
                      : undefined
                  }
                  buttons={correcting ? undefined : acts}
                />
              </Box>
            }
            card={{
              words: doc.record.customer.name,
              parent: t('nav.orders'),
              edit,
            }}
            status="ready"
            onRetry={copy.reload}
          >
            {pulling}
            {doc.record.copiedFrom && (
              <Text>
                <PersonName
                  name={t('orders.copiedFrom', { number: doc.record.copiedFrom.number })}
                  to={`/orders/${doc.record.copiedFrom.id}`}
                />
              </Text>
            )}
            <CopyFailed failed={copy.checkFailed} />
            {/* a cancel is said by the badge and the box under the head */}
            {done && done.what !== 'cancelled' && (
              <FormMessage kind="success">
                <NamedIn
                  quiet
                  sentence={t(`orders.done.${done.what}`, {
                    number: NAME_MARK,
                    step: words.of('order', done.record) ?? stateWord(done.record.state),
                  })}
                  name={doc.record.request?.number ?? ''}
                  to={
                    (done.what === 'given' || done.what === 'sent') && doc.record.request
                      ? deliveryPathFor(page.user, doc.record.request.id)
                      : undefined
                  }
                />
              </FormMessage>
            )}
            {before && <FormMessage kind="warning">{t('parts.savedBefore')}</FormMessage>}
            <SaveSays
              outcome={record.outcome}
              detail={record.detail}
              onReload={() => record.theirs && onTheirs(record.theirs)}
            />
            {steps.refusal && (
              <FormMessage kind="error">
                {t(presses.on ? 'orders.pressForbidden' : steps.refusal)}
              </FormMessage>
            )}
            {unsavedEdit}
            {dayMove.says}
            {ownWindow.says}
            {/* A correction is an edit: the head and the correction alone, no press on the order beside it until it is saved or cancelled. */}
            {!correcting && (
              <>
                {phone && toDriver}
                <GoodsBack
                  key={`back:${doc.v}`}
                  page={page}
                  doc={doc}
                  filled={backMain}
                  onDone={(saved) => putOrder(client, saved)}
                  onTheirs={onTheirs}
                />
                {returns.says}
                {phone && returns.press && (
                  <Group gap="xs">
                    {returns.press}
                    {lonePlace === 'return' && lonePress}
                  </Group>
                )}
                {returns.window}
              </>
            )}
            {(mayCorrect || correcting) && (
              <OrderCorrect
                key={`correct:${doc.record.id}`}
                locked={correctLocked}
                edit={kept}
                page={page}
                doc={doc}
                onDone={(saved) => putOrder(client, saved)}
                onTheirs={onTheirs}
                onOpen={setCorrecting}
                pressed={askedCorrect}
              />
            )}
            {dayMove.window}
            {ownWindow.window}
            {keptForm && !kept.ready ? null : keptForm ? (
              <RecordSections editing foldEditing={phone} nothing={t('person.nothingYet')}>
                <Editor
                  key={`${doc.record.id}:${record.formKey}`}
                  page={page}
                  existing={{ doc, onDirty: setTyped, edit: kept, mayCorrect }}
                  saving={record.saving}
                  onSave={save}
                />
              </RecordSections>
            ) : correcting ? null : (
              <OrderView
                onTypeProducts={
                  correctActs.length > 0 ? () => setAskedCorrect((was) => was + 1) : undefined
                }
                doc={doc}
                mayOpenRequest={can(page.user, 'deliveries.canView')}
                sayMoved={phone && drafting}
                viewer={page}
                tab={tab}
                onTab={onTab}
                onMoveDay={dayMove.ask}
                own={ownWindow.act}
                onMend={outside.mend}
                underBox={lonePlace === 'box' && lonePress && <Group>{lonePress}</Group>}
              />
            )}
            {/* From 768 a draft's form has no tabs: its memos stand in a card under it, outside the form. */}
            {!phone && keptForm && kept.ready && (page.memos || doc.memos?.length) ? (
              // as far under the form's foot as the form's cards stand from each other: the page's own gap here is the head's
              <Box mt="calc(var(--mantine-spacing-lg) - var(--mantine-spacing-xs))">
                <RecordSections editing={false}>
                  <SectionCard
                    icon={<IconMessages size={ICON_SIZES.inline} />}
                    title={t('memos.title')}
                  >
                    <OrderMemos key={doc.record.id} page={page} doc={doc} />
                  </SectionCard>
                </RecordSections>
              </Box>
            ) : null}
            {phone && !correcting && cancelRow}
            <AddingPerson page={page} choice={choice} />
          </PageShell>
        </Box>
      )}
    </Loaded>
  );
}
