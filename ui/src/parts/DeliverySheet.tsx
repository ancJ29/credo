import type { DeliveryRequest, FlowColour, FlowIcon, Language } from '@credo/shared';
import { isWalkIn, phoneShown } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { Sheet } from '../components/organisms/Sheet';
import { dayOf, minuteOf, shownDay } from '../day';
import { textIn } from '../listSheet';
import { customerCodeNow, type CodesNow } from '../codeNow';
import { Tag } from '../components/atoms/Tag';
import { LinesTable, mapTarget, mapUrlOf } from './OrderParts';
import { MapLink } from '../components/atoms/MapLink';
import { PersonName } from '../components/atoms/PersonName';
import type { PageProps } from '../page';
import { ownSection } from './ownFields';
import { type NoteFields, noteSources } from './NoteOwn';
import { ownHeld } from './RecordOwn';
import { customerPathFor, orderPathFor, productPathFor, staffPathFor } from './personPaths';
import { toCollectShown } from '../number';

/** A delivery's quick view over a list of deliveries, drawn from the request the list already holds, with no call of its own: its number, its state's badge, the customer and the day, no act, the driver, the order it was made from and for a delivered one the time, the customer's code as it is today, phone and address as the delivery itself kept them, the map under the address (a phone the page fills from the customer's record is the page's), the goods as rows with the money to collect last, and at its foot the full page. For the driver's own list (`own`) a waiting delivery's foot is "Open to deliver", which leads to the page where the photo and the press are. Its photo and its way to the order stay on the page. */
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
  onClose,
  onOpen,
}: {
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
  /** The own fields a note reads (`useNoteFields`): none draws none. */
  fields?: NoteFields | undefined;
  onClose: () => void;
  onOpen: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { customer, deliveredAt } = request;
  const phone = textIn(customer.extra['phone']);
  const address = textIn(customer.extra['address']);
  const map = mapTarget(mapUrlOf(request), address);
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
        </>
      }
      acts={[]}
      sections={[
        {
          title: t('orders.sentTitle'),
          fields: [
            {
              label: t('orders.driver'),
              value: linked(request.driver.name, user && staffPathFor(user, request.driver.id)),
            },
            {
              label: t('orders.fromOrder'),
              value: linked(request.order.number, user && orderPathFor(user, request.order.id)),
            },
            { label: t('orders.driverNote'), value: request.driverNote },
            { label: t('orders.note'), value: own ? undefined : request.note },
            {
              label: t('orders.state.delivered'),
              value:
                deliveredAt === undefined
                  ? undefined
                  : `${minuteOf(deliveredAt, language)}, ${dayOf(deliveredAt, language)}`,
            },
          ],
        },
        {
          title: t('orders.customer'),
          fields: [
            { label: t('lists.columns.code'), value: customerCodeNow(codes, customer) },
            { label: t('lists.columns.phone'), value: phone && phoneShown(phone) },
            {
              label: t('lists.columns.address'),
              value:
                map === '' ? undefined : (
                  <>
                    {address}
                    <MapLink url={map} />
                  </>
                ),
            },
          ],
        },
        ...(fields ? noteSources(fields, request) : []).flatMap((source) =>
          ownSection(
            t('own.title'),
            ownHeld(source.fields, source.extra, language).map(({ field }) => field),
            source.extra,
            language,
          ),
        ),
        {
          title: t('orders.lines'),
          body: (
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
          ),
        },
      ]}
      foot={{
        main: {
          label: own && request.state === 'waiting' ? t('myDeliveries.open') : t('parts.openPage'),
          onClick: onOpen,
        },
      }}
    />
  );
}
