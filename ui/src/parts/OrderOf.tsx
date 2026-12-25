import {
  can,
  correctable,
  orderDayOf,
  phoneShown,
  type EmployeeDoc,
  type Language,
  orderOpen,
} from '@credo/shared';
import { useOrderOf } from './useOrderOf';
import { useTranslation } from 'react-i18next';
import { Box, Text } from '@mantine/core';
import { IconCalendarEvent, IconCopy, IconPencil, IconPhone } from '@tabler/icons-react';
import { useNavigate } from 'react-router';
import { failedWords } from '../failedWords';
import { Loaded } from '../frame/Loaded';
import { type SendChoice } from './OrderSend';
import { AddPersonDialog } from './AddPersonDialog';
import { Editor } from './OrderForm';
import { orderCallHref, OrderStatusRow, useReopenAct } from './OrderSteps';
import { useBackAct } from './StatusMoves';
import { Dialog } from '../components/organisms/Dialog';
import { customerPathFor } from './personPaths';
import { putOrder } from '../copies';
import { NoteMark } from '../components/atoms/NoteMark';
import { PersonName } from '../components/atoms/PersonName';
import { Tag } from '../components/atoms/Tag';
import { textIn } from '../listSheet';
import { CustomerReturn } from './CustomerReturn';
import { GoodsBack, mayReceiveBack } from './GoodsBack';
import { OrderCorrected } from './CorrectedNotice';
import { DeliveryDayMove } from './DeliveryDayMove';
import { OrderCorrect } from './OrderCorrect';
import { PaymentTag } from './OrderPayments';
import { OpenToDeliver, opensToDeliver } from './OpenToDeliver';
import { NotThere } from './NotThere';
import { SaveMessage, type RecordOutcome } from '../components/organisms/SaveMessage';
import { type EditAct } from '../components/molecules/RecordActs';
import { ActionMenu } from '../components/atoms/ActionMenu';
import { ActionButton } from '../components/atoms/ActionButton';
import { OrderHead } from './OrderHead';
import { shownDay } from '../day';
import { seesPrices } from '../sees';
import { ICON_SIZES } from '../design-system/tokens';
import type { PageProps } from '../page';
import { CopyFailed } from './CopyAge';
import { PageShell } from './PageShell';
import { FormMessage } from '../components/molecules/FormMessage';
import { RecordSections } from '../components/organisms/SectionCard';
import { OrderView } from './OrderView';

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
  const {
    client,
    copy,
    doc,
    done,
    editor,
    presses,
    words,
    stateWord,
    turns,
    held,
    confirmFirst,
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
    movingDay,
    setMovingDay,
    asking,
    setAsking,
    editing,
    pulling,
    steps,
    choice,
    onTheirs,
    urgent,
    outside,
    save,
  } = useOrderOf(page, id, day);

  const navigate = useNavigate();
  // Whoever may create orders may copy this one: the new order's form opens filled from it.
  const copyAct = can(page.user, 'orders.canCreate')
    ? [
        {
          label: t('orders.copy'),
          icon: <IconCopy size={ICON_SIZES.button} />,
          onClick: () => void navigate(`/orders/new?copy=${encodeURIComponent(id)}`),
        },
      ]
    : [];
  const mayCorrect = doc !== null && editor && correctable(doc.record, copy.live?.record);
  const mayMoveDay = editor && !!copy.live;
  const call = doc ? orderCallHref(doc) : undefined;
  const reopen = useReopenAct(page, doc);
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
  // The acts after the copy, at every width: the correction and the delivery's day.
  const orderActs = [
    ...copyAct,
    ...back.acts,
    ...(mayCorrect
      ? [
          {
            label: t('orders.correct'),
            icon: <IconPencil size={ICON_SIZES.button} />,
            onClick: () => setAskedCorrect((was) => was + 1),
          },
        ]
      : []),
    ...(mayMoveDay
      ? [
          {
            label: t('orders.moveDay'),
            icon: <IconCalendarEvent size={ICON_SIZES.button} />,
            onClick: () => setMovingDay(true),
          },
        ]
      : []),
    ...reopenActs,
  ];
  // The call is a phone's act alone.
  const callActs = call
    ? [
        {
          label: t('staff.call'),
          icon: <IconPhone size={ICON_SIZES.button} />,
          onClick: () => window.location.assign(call),
        },
      ]
    : [];
  const edit: EditAct | undefined = drafting
    ? {
        editing,
        // the draft's edit reads as the correction of a confirmed order does
        edit: t('orders.correct'),
        stop: t('person.stopEdit'),
        onEdit: () => record.edit(true),
      }
    : undefined;

  // The "⋯" menu: the copy, the correction, the day and the move back to draft at every width; a phone adds the edit of a draft first, and the call last.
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
        ...(urgent.act
          ? [{ label: urgent.act.word, icon: urgent.act.icon, onClick: urgent.act.onPress }]
          : []),
        ...orderActs,
        ...callActs,
      ]
    : orderActs;

  // The page's own main act, besides the next move: the press to the driver's page, or the confirm and the send (a card, a dialog or a quick act).
  // Where a company confirms first, a confirmed order's give is not one: the row's next step is filled, the give only at a step with none.
  const otherMain =
    doc !== null &&
    (correcting ||
      (doc.record.state === 'confirmed' &&
        doc.record.request !== null &&
        opensToDeliver(page.user, { ...doc.record.request, state: 'waiting' })) ||
      (doc.record.state === 'draft' &&
        presses.may({ press: 'confirm', given: !confirmFirst }, doc.record)) ||
      (doc.record.state === 'confirmed' &&
        doc.record.request === null &&
        doc.record.outside === undefined &&
        !confirmFirst &&
        presses.may({ press: 'send' }, doc.record)));

  // The notices' acts, each filled only where nothing before it is: the page has one filled button.
  const backMain = doc !== null && !otherMain && mayReceiveBack(page, doc);
  // who the order's next step names reads the mark away; anybody where it has no list
  const mayRead = doc !== null && turns.reads(doc.record);
  const seenMain = doc?.record.corrected !== undefined && mayRead && !otherMain && !backMain;

  // Every status button of the order in one row, at the top of the page under the customer's line, at every width.
  const statusRow = doc && (
    <OrderStatusRow
      key={`moves:${doc.v}`}
      page={page}
      doc={doc}
      steps={steps}
      choice={choice}
      unsaved={typed}
      plain={correcting}
      filled={!otherMain && !backMain && !seenMain}
      confirmFirst={confirmFirst}
      urgent={phone ? undefined : urgent.act}
      outside={outside}
      back={back}
      asking={asking}
      onAsk={setAsking}
      onDone={stored}
      onTheirs={onTheirs}
    />
  );

  // The take-away ("Hủy") is the page's last part, after the tabs and their open panel, at every width.
  const cancelRow = doc && (
    <OrderStatusRow
      key={`cancel:${doc.v}`}
      part="cancel"
      page={page}
      doc={doc}
      steps={steps}
      choice={choice}
      unsaved={typed}
      plain={correcting}
      filled={false}
      asking={asking}
      onAsk={setAsking}
      confirmFirst={confirmFirst}
      onDone={stored}
      onTheirs={onTheirs}
    />
  );

  return (
    <Loaded status={copy.status} onRetry={copy.reload}>
      {doc === null ? (
        <NotThere back={{ href: '/orders', children: t('orders.back') }}>
          {t('orders.orderNotThere')}
        </NotThere>
      ) : (
        <Box maw={tablet ? 640 : undefined}>
          <PageShell
            title={t('orders.orderTitle', { number: doc.record.number })}
            back={{ href: '/orders', children: t('orders.back') }}
            head={
              <OrderHead
                number={t('orders.orderTitle', { number: doc.record.number })}
                code={doc.record.number}
                status={doc.record.state}
                statusWord={words.of('order', doc.record)}
                statusColour={words.colourOf('order', doc.record)}
                statusIcon={words.iconOf('order', doc.record)}
                facts={[
                  shownDay(orderDayOf(doc.record), i18n.language as Language),
                  ...(seesPrices(page.user) && doc.record.total !== undefined
                    ? [money(doc.record.total)]
                    : []),
                ].join(' · ')}
                menu={
                  menuActs.length > 0 ? (
                    <ActionMenu label={t('person.moreActs')} acts={menuActs} />
                  ) : undefined
                }
                customer={{
                  name: doc.record.customer.name,
                  to: customerPathFor(page.user, doc.record.customer),
                  reach: [
                    phoneShown(textIn(doc.record.customer.extra['phone'])),
                    textIn(doc.record.customer.extra['address']),
                  ]
                    .filter((one) => one !== '')
                    .join(' · '),
                }}
                back={{
                  href: '/orders',
                  children: t('orders.back'),
                  parent: t('nav.orders'),
                }}
                stopEdit={
                  phone && editing && drafting ? (
                    <ActionButton meaning="quiet" onClick={() => record.edit(false)}>
                      {t('person.stopEdit')}
                    </ActionButton>
                  ) : undefined
                }
                tags={
                  <>
                    {doc.record.urgent === true && orderOpen(doc.record) && (
                      <NoteMark kind="urgent" />
                    )}
                    {held ? (
                      <Tag meaning="warning">{t('orders.heldDays', { count: held })}</Tag>
                    ) : null}
                    <PaymentTag order={doc.record} />
                  </>
                }
                buttons={statusRow}
              />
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
            {done && (
              <FormMessage kind="success">
                {t(`orders.done.${done.what}`, {
                  number: doc.record.request?.number,
                  step: words.of('order', done.record) ?? stateWord(done.record.state),
                })}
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
            {urgent.says}
            {doc.record.state === 'confirmed' && doc.record.request && (
              <OpenToDeliver
                page={page}
                plain={correcting}
                request={{ ...doc.record.request, state: 'waiting' }}
              />
            )}
            <GoodsBack
              key={`back:${doc.v}`}
              page={page}
              doc={doc}
              filled={backMain}
              onDone={(saved) => putOrder(client, saved)}
              onTheirs={onTheirs}
            />
            <OrderCorrected
              key={`corrected:${doc.v}`}
              page={page}
              doc={doc}
              mayRead={mayRead}
              filled={seenMain}
              onDone={(saved) => putOrder(client, saved)}
              onTheirs={onTheirs}
            />
            <CustomerReturn
              page={page}
              doc={doc}
              onDone={(saved) => putOrder(client, saved)}
              onTheirs={onTheirs}
            />
            {mayCorrect && (
              <OrderCorrect
                key={`correct:${doc.v}`}
                page={page}
                doc={doc}
                onDone={(saved) => putOrder(client, saved)}
                onTheirs={onTheirs}
                onOpen={setCorrecting}
                pressed={askedCorrect}
              />
            )}
            {/* quiet: the box's calendar opens at a press, never by the window's own focus */}
            {mayMoveDay && movingDay && (
              <Dialog
                opened
                sheet
                quiet
                onClose={() => setMovingDay(false)}
                title={t('orders.moveDay')}
              >
                <DeliveryDayMove page={page} doc={copy.live!} />
              </Dialog>
            )}
            {drafting && (!phone || editing) ? (
              <RecordSections editing nothing={t('person.nothingYet')}>
                <Editor
                  key={`${doc.record.id}:${record.formKey}`}
                  page={page}
                  existing={{ doc, onDirty: setTyped }}
                  saving={record.saving}
                  onSave={save}
                />
              </RecordSections>
            ) : (
              <OrderView
                doc={doc}
                mayOpenRequest={can(page.user, 'deliveries.canView')}
                page={phone && drafting ? page : undefined}
                viewer={page}
                tab={tab}
                onTab={onTab}
              />
            )}
            {cancelRow}
            <AddingPerson page={page} choice={choice} />
          </PageShell>
        </Box>
      )}
    </Loaded>
  );
}
