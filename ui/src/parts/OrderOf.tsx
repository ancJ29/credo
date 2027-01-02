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
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Text } from '@mantine/core';
import {
  IconArrowsExchange,
  IconCopy,
  IconHistory,
  IconListCheck,
  IconMessages,
  IconPencil,
} from '@tabler/icons-react';
import { useNavigate } from 'react-router';
import { failedWords } from '../failedWords';
import { Loaded } from '../frame/Loaded';
import { type SendChoice } from './OrderSend';
import { AddPersonDialog } from './AddPersonDialog';
import { Editor } from './OrderForm';
import { OrderStatusRow, useReopenAct } from './OrderSteps';
import { type PhonePresses, PhoneOrderPresses } from './OrderFoot';
import { useBackAct } from './StatusMoves';
import { deliveryPathFor } from './personPaths';
import { putOrder, showDelivery } from '../copies';
import { NAME_MARK, NamedIn, PersonName } from '../components/atoms/PersonName';
import { useCustomerReturn } from './CustomerReturn';
import { GoodsBack, mayReceiveBack, useGoodsBack } from './GoodsBack';
import { useDayMove } from './DeliveryDayMove';
import { OrderCorrect } from './OrderCorrect';
import { UnsavedEdit } from './UnsavedOrders';
import { linesAndNoteAlone } from './keptEdit';
import { OpenToDeliver, opensToDeliver } from './OpenToDeliver';
import { deliveryPath } from './DayDeliveries';
import { useWide } from '../useWide';
import { NotThere } from './NotThere';
import { SaveMessage, type RecordOutcome } from '../components/organisms/SaveMessage';
import { type EditAct } from '../components/molecules/RecordActs';
import { ActionMenu, type MenuAct } from '../components/atoms/ActionMenu';
import { ActionButton } from '../components/atoms/ActionButton';
import { useListFields } from '../listFields';
import { useCountActs } from './useCountActs';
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
import { OrderHistoryOver } from './OrderOnPhone';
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

/** What a press came to, brought into view where it appeared on a phone. The width it appeared at is kept: a phone
 * turned upright, or a window made narrow, some time later brings an old message into view no more. */
function DoneSaid({ phone, children }: { phone: boolean; children: ReactNode }) {
  const [reveal] = useState(phone);
  return (
    <FormMessage kind="success" reveal={reveal}>
      {children}
    </FormMessage>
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
    historyOver,
    openHistory,
    closeHistory,
    dropTab,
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
  // The browser's forward may ask for the history while a form stands, which shows none: the word leaves the address,
  // or the history would open by itself once the form is saved.
  const asksUnseen = historyOver && (correcting || keptForm);
  useEffect(() => {
    if (asksUnseen) dropTab();
  }, [asksUnseen, dropTab]);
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
  const counted = useCountActs(page, doc?.record);
  const returns = useCustomerReturn(page, doc, (saved) => putOrder(client, saved), onTheirs);
  const goods = useGoodsBack(page, doc, (saved) => putOrder(client, saved), onTheirs);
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
  // counting again at the shortage's step, and another answer to one already answered, until a note is made
  const countActs = [
    ...(counted.recount
      ? [
          {
            label: t('orders.countAgain'),
            icon: <IconListCheck size={ICON_SIZES.button} />,
            onClick: () => setAsking('count'),
          },
        ]
      : []),
    ...(doc?.record.count?.answer !== undefined && counted.answers.length > 0
      ? [
          {
            label: t('orders.shortChange'),
            icon: <IconArrowsExchange size={ICON_SIZES.button} />,
            onClick: () => setAsking('short'),
          },
        ]
      : []),
  ];
  const orderActs = [...copyAct, ...countActs, ...back.acts, ...reopenActs];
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
  // The "⋯" menu: the copy, the correction and the move back to draft at every width; a phone adds the edit of a draft
  // first, and its foot's other presses after the correction (`phoneMenu`).
  const editActs =
    phone && edit && !edit.editing
      ? [
          {
            label: edit.edit,
            icon: <IconPencil size={ICON_SIZES.button} />,
            onClick: edit.onEdit,
          },
        ]
      : [];
  const menuActs = [...editActs, ...correctActs, ...urgentActs, ...orderActs];
  const historyAct = {
    label: t('history.title'),
    icon: <IconHistory size={ICON_SIZES.button} />,
    onClick: openHistory,
  };
  /** A phone's "⋯": the foot's other presses stand after the edit and the correction, the history last. */
  const phoneMenu = (rest: MenuAct[]) => [
    ...editActs,
    ...correctActs,
    ...rest,
    ...urgentActs,
    ...orderActs,
    historyAct,
  ];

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

  // From 768 the one act the "⋯" menu would hold is a press of the head's row; a phone's "⋯" holds it even where alone.
  const lone = !phone && menuActs.length === 1 && !correcting ? menuActs[0] : undefined;

  // From 768 every status button of the order is in one row, at the top of the page under the customer's line.
  const statusRow = doc && (
    <OrderStatusRow
      key={`moves:${rowsAt}`}
      page={page}
      doc={doc}
      steps={steps}
      choice={choice}
      unsaved={typed && drafting}
      filled={!otherMain && !backMain}
      urgent={wide ? urgent.act : undefined}
      lone={lone}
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

  // From 768 the head holds every act in one row: the steps', the press to the driver's page, the return, "⋯", the take-away.
  const acts = (
    <>
      {statusRow}
      <div data-act="press">
        {doc?.record.state === 'confirmed' && doc.record.request && (
          <OpenToDeliver page={page} request={{ ...doc.record.request, state: 'waiting' }} />
        )}
      </div>
      <div data-act="press">{returns.press}</div>
      {cancelRow}
    </>
  );
  // A phone draws the press to the driver's page at its foot.
  const request = doc?.record.state === 'confirmed' ? doc.record.request : undefined;
  const toDriver =
    request && opensToDeliver(page.user, { ...request, state: 'waiting' }, wide)
      ? {
          key: 'driver',
          word: t('myDeliveries.open'),
          meaning: 'main' as const,
          to: deliveryPath(request, true),
        }
      : undefined;

  /** The order's page, given what a phone's presses draw of it. */
  function drawn(atFoot: PhonePresses) {
    const order = doc!;
    return (
      <Box maw={tablet && (keptForm || correcting) ? 640 : undefined}>
        <PageShell
          title={t('orders.orderTitle', { number: order.record.number })}
          back={{ href: '/orders', children: t('orders.back') }}
          head={
            // from 768 what comes under the acts stands as far from them as under a note's
            <Box mb={phone ? undefined : 'xs'}>
              <OrderHead
                number={t('orders.orderTitle', { number: order.record.number })}
                code={order.record.number}
                status={order.record.state}
                statusWord={words.of('order', order.record)}
                statusColour={words.colourOf('order', order.record)}
                // from 768 the day stands in the card, and the total in the goods' table
                facts={
                  phone
                    ? [
                        t('orders.orderedOnRow', {
                          day: shownDay(orderDayOf(order.record), i18n.language as Language),
                        }),
                        ...(seesPrices(page.user) && order.record.total !== undefined
                          ? [money(order.record.total)]
                          : []),
                      ].join(' · ')
                    : ''
                }
                menu={
                  !phone && menuActs.length > 1 && !correcting ? (
                    <ActionMenu label={t('person.moreActs')} acts={menuActs} />
                  ) : undefined
                }
                back={{
                  href: '/orders',
                  children: t('orders.back'),
                  parent: t('nav.orders'),
                }}
                tags={<OrderMarks order={order.record} page={page} />}
                rest={
                  shownStatusOf(words.flow, order.record) === 'parted'
                    ? t('orders.restAt', {
                        step:
                          words.named('order', unpartedStatusOf(words.flow, order.record)) ??
                          stateWord(order.record.state),
                      })
                    : undefined
                }
                buttons={
                  correcting
                    ? undefined
                    : !phone
                      ? acts
                      : atFoot.turn !== null && <Text>{atFoot.turn}</Text>
                }
              />
            </Box>
          }
          card={{
            words: order.record.customer.name,
            parent: t('nav.orders'),
            edit: edit && { ...edit, onStop: letEditGo },
            // what is typed in a draft's edit is kept, so the way back stays
            kept: true,
            more: correcting
              ? undefined
              : { label: t('person.moreActs'), acts: phoneMenu(atFoot.menu) },
          }}
          foot={phone && !correcting && atFoot.foot}
          status="ready"
          onRetry={copy.reload}
        >
          {pulling}
          {order.record.copiedFrom && (
            <Text>
              <PersonName
                name={t('orders.copiedFrom', { number: order.record.copiedFrom.number })}
                to={`/orders/${order.record.copiedFrom.id}`}
              />
            </Text>
          )}
          <CopyFailed failed={copy.checkFailed} />
          {/* a cancel is said by the badge and the box under the head */}
          {done && done.what !== 'cancelled' && (
            <DoneSaid key={done.v} phone={phone}>
              <NamedIn
                quiet
                sentence={t(`orders.done.${done.what}`, {
                  number: NAME_MARK,
                  step: words.of('order', done.record) ?? stateWord(done.record.state),
                })}
                name={order.record.request?.number ?? ''}
                to={
                  (done.what === 'given' || done.what === 'sent') && order.record.request
                    ? deliveryPathFor(page.user, order.record.request.id)
                    : undefined
                }
              />
            </DoneSaid>
          )}
          {before && <FormMessage kind="warning">{t('parts.savedBefore')}</FormMessage>}
          <SaveSays
            outcome={record.outcome}
            detail={record.detail}
            onReload={() => record.theirs && onTheirs(record.theirs)}
          />
          {!phone && steps.refusal && (
            <FormMessage kind="error">
              {t(presses.on ? 'orders.pressForbidden' : steps.refusal)}
            </FormMessage>
          )}
          {phone && !correcting && atFoot.says}
          {unsavedEdit}
          {dayMove.says}
          {ownWindow.says}
          {/* A correction is an edit: the head and the correction alone, no press on the order beside it until it is saved or cancelled. */}
          {!correcting && (
            <>
              <GoodsBack
                doc={order}
                act={
                  !phone &&
                  goods.press && (
                    <ActionButton
                      meaning={backMain ? 'main' : 'other'}
                      busy={goods.busy}
                      onClick={goods.press}
                    >
                      {t('orders.receivedBack')}
                    </ActionButton>
                  )
                }
              />
              {!phone && goods.says}
              {returns.says}
              {phone && atFoot.windows}
              {returns.window}
            </>
          )}
          {(mayCorrect || correcting) && (
            <OrderCorrect
              key={`correct:${order.record.id}`}
              locked={correctLocked}
              edit={kept}
              page={page}
              doc={order}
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
                key={`${order.record.id}:${record.formKey}`}
                page={page}
                existing={{ doc: order, onDirty: setTyped, edit: kept, mayCorrect }}
                saving={record.saving}
                onSave={save}
              />
            </RecordSections>
          ) : correcting ? null : (
            <OrderView
              onTypeProducts={
                correctActs.length > 0 ? () => setAskedCorrect((was) => was + 1) : undefined
              }
              doc={order}
              mayOpenRequest={can(page.user, 'deliveries.canView')}
              sayMoved={phone && drafting}
              viewer={page}
              tab={tab}
              onTab={onTab}
              onMoveDay={dayMove.ask}
              own={ownWindow.act}
              onMend={outside.mend}
            />
          )}
          {/* From 768 a draft's form has no tabs: its memos stand in a card under it, outside the form. */}
          {!phone && keptForm && kept.ready && (page.memos || order.memos?.length) ? (
            // as far under the form's foot as the form's cards stand from each other: the page's own gap here is the head's
            <Box mt="calc(var(--mantine-spacing-lg) - var(--mantine-spacing-xs))">
              <RecordSections editing={false}>
                <SectionCard
                  icon={<IconMessages size={ICON_SIZES.inline} />}
                  title={t('memos.title')}
                >
                  <OrderMemos key={order.record.id} page={page} doc={order} />
                </SectionCard>
              </RecordSections>
            </Box>
          ) : null}
          {phone && !correcting && cancelRow}
          <AddingPerson page={page} choice={choice} />
        </PageShell>
        {historyOver && !correcting && !keptForm && (
          <OrderHistoryOver page={page} doc={order} onClose={closeHistory} />
        )}
      </Box>
    );
  }

  return (
    <Loaded status={copy.status} onRetry={copy.reload}>
      {doc === null ? (
        <NotThere back={{ href: '/orders', children: t('orders.back') }}>
          {t('orders.orderNotThere')}
        </NotThere>
      ) : (
        // a tablet holds a draft's form and the correction to a column; the order read takes the page's width.
        // A phone's presses are its foot's and "⋯"'s; from 768 the head's row draws its own.
        <PhoneOrderPresses
          page={page}
          doc={doc}
          steps={steps}
          choice={choice}
          filled={!otherMain && !backMain}
          outside={outside}
          asking={asking}
          onAsk={setAsking}
          onTheirs={onTheirs}
          onDone={stored}
          toDriver={toDriver}
          goods={goods}
          goodsMain={backMain}
          returnAct={returns.act}
          back={back}
          says={urgent.says}
        >
          {drawn}
        </PhoneOrderPresses>
      )}
    </Loaded>
  );
}
