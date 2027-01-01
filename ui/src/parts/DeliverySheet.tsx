import type { DeliveryRequest, FlowColour, FlowIcon, Language } from '@credo/shared';
import { MessagePhotos } from './MessagePhotos';
import { isWalkIn } from '@credo/shared';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { Sheet } from '../components/organisms/Sheet';
import { dayOf, minuteOf, shownDay } from '../day';
import { customerCodeNow, type CodesNow } from '../codeNow';
import { Tag } from '../components/atoms/Tag';
import { NoteMark } from '../components/atoms/NoteMark';
import { useOpenedNote } from '../useChanged';
import { customerFields } from './customerFields';
import { LinesTable } from './OrderParts';
import { OrderMessage } from './OrderMessage';
import { PersonName } from '../components/atoms/PersonName';
import type { PageProps } from '../page';
import { ownSection } from './ownFields';
import { type NoteFields, noteSources } from './NoteOwn';
import { ownHeld } from './RecordOwn';
import { customerPathFor, orderPathFor, productPathFor, staffPathFor } from './personPaths';
import { toCollectShown } from '../number';
import { useWide } from '../useWide';
import { isLate, isUrgent } from '../deliveryMarks';

/** A delivery's quick view over a list of deliveries, drawn from the request the list already holds, with no call of its own: its number, its state's badge, the customer and the day, no act, the driver, the order it was made from and for a delivered one the time, the customer's code as it is today, phone and address as the delivery itself kept them, the map under the address (a phone the page fills from the customer's record is the page's), the goods as rows with the money to collect last, and at its foot the full page (on a PC the driver's own has no foot: that page is not for a PC). For the driver's own list (`own`) the driver, the order and the customer's code are left out and a waiting delivery's foot is "Open to deliver", which leads to the page where the photo and the press are. Its photo and its way to the order stay on the page. */
export function DeliverySheet({
  request,
  word,
  colour,
  icon,
  own,
  codes,
  prices = true,
  collects = true,
  fields,
  user,
  page,
  onClose,
  onOpen,
}: {
  /** For the photos of the note's message; left out, none are drawn. */
  page?: PageProps | undefined;
  /** Who reads: the customer, the driver, the order and the goods are links for whoever may open them; left out, words. */
  user?: PageProps['user'] | undefined;
  request: DeliveryRequest;
  /** The company's own word for where the delivery stands, where it has one. */
  word?: string | undefined;
  colour?: FlowColour | undefined;
  icon?: FlowIcon | undefined;
  own?: boolean;
  /** The customer's and the goods' codes as they are today (`useCodesNow`). */
  codes: CodesNow;
  /** Draw the goods' prices and amounts, and the sum to collect: off for a person who is not drawn them. */
  prices?: boolean;
  collects?: boolean;
  /** The own fields a note reads (`useNoteFields`). */
  fields: NoteFields;
  onClose: () => void;
  onOpen: () => void;
}) {
  const { t, i18n } = useTranslation();
  // The driver's page is a phone's and a tablet's (its route's `phoneOnly`, the same `lg` break): a PC is offered no way to it.
  const refused = useWide() && own === true;
  const language = i18n.language as Language;
  // Seen by the note's own driver alone, and marked as on their page.
  const changed = useOpenedNote(own ? page : undefined, request);
  const { customer, deliveredAt } = request;
  // The driver's row says where a photo is still on this device: the view says the same, once the device has answered
  // for this note, and lets go of an answer for a note no longer shown.
  const [unsent, setUnsent] = useState<string>();
  const held = own ? page?.held : undefined;
  useEffect(() => {
    let live = true;
    void held?.deliveries().then((ids) => {
      if (live) setUnsent(ids.includes(request.id) ? request.id : undefined);
    });
    return () => {
      live = false;
    };
  }, [held, request.id]);
  /** A field's value: the words, or with a page to go to their link, which closes the view. */
  const linked = (name: string, to: string | undefined) =>
    to === undefined ? name : <PersonName quiet name={name} to={to} onClick={onClose} />;
  return (
    <Sheet
      opened
      onClose={onClose}
      title={t('orders.requestTitle', { number: request.number })}
      whole={request.number}
      tags={
        <>
          <StatusBadge status={request.state} word={word} stepColour={colour} stepIcon={icon} />
          {unsent === request.id && <NoteMark kind="unsent" />}
          {page && isLate(request, page.today()) && <NoteMark kind="late" />}
          {isUrgent(request) && <NoteMark kind="urgent" />}
          {isWalkIn(customer) && <Tag>{t('orders.walkIn')}</Tag>}
        </>
      }
      line={
        <>
          <PersonName
            quiet
            name={customer.name}
            to={user && customerPathFor(user, customer)}
            onClick={onClose}
          />
          {` · ${shownDay(request.day, language)}`}
          {changed?.day && (
            <>
              {' '}
              <NoteMark kind="changed" />
            </>
          )}
        </>
      }
      acts={[]}
      sections={[
        // why a cancelled note was cancelled comes first, as its page's box does
        ...(request.state === 'cancelled' && request.cancelReason !== undefined
          ? [{ title: t('orders.whyTitle'), body: request.cancelReason }]
          : []),
        {
          title: t('orders.tabInfo'),
          fields: [
            // the driver reads only what the delivery needs
            {
              label: t('orders.driver'),
              value: own
                ? undefined
                : linked(request.driver.name, user && staffPathFor(user, request.driver.id)),
            },
            {
              label: t('orders.fromOrder'),
              value: own
                ? undefined
                : linked(request.order.number, user && orderPathFor(user, request.order.id)),
            },
            { label: t('orders.driverNote'), value: request.driverNote },
            { label: t('orders.note'), value: own ? undefined : request.note },
            {
              label: t('orders.state.delivered'),
              value:
                deliveredAt === undefined
                  ? undefined
                  : `${minuteOf(deliveredAt, language)} · ${dayOf(deliveredAt, language)}`,
            },
          ],
        },
        {
          title: t('orders.customer'),
          fields: customerFields(t, own ? undefined : customerCodeNow(codes, customer), customer),
        },
        ...noteSources(fields, request).flatMap((source) =>
          ownSection(
            t('own.title'),
            ownHeld(source.fields, source.extra, language).map(({ field }) => field),
            source.extra,
            language,
          ),
        ),
        {
          title: t('orders.lines'),
          flag: changed?.goods ? <NoteMark kind="changed" /> : undefined,
          body: (
            <OrderMessage
              ruledAbove
              count={request.lines.length}
              message={request.message}
              photos={
                page && (
                  <MessagePhotos
                    page={page}
                    of={{ note: request.id }}
                    ids={request.message?.photos}
                  />
                )
              }
            >
              <LinesTable
                lines={request.lines}
                total={toCollectShown(request)}
                totalLabel={t('orders.collectTotal')}
                zero={t('myDeliveries.noCollect')}
                codes={codes}
                prices={prices}
                totalShown={collects}
                productTo={user && ((id) => productPathFor(user, id))}
                rows
              />
            </OrderMessage>
          ),
        },
      ]}
      {...(refused
        ? {}
        : {
            foot: {
              main: {
                label:
                  own && request.state === 'waiting' ? t('myDeliveries.open') : t('parts.openPage'),
                onClick: onOpen,
              },
            },
          })}
    />
  );
}
