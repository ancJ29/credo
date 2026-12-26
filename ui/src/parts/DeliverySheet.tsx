import type { DeliveryRequest, FlowColour, FlowIcon, Language } from '@credo/shared';
import { isWalkIn, phoneShown, toCollectOf } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { Sheet } from '../components/organisms/Sheet';
import { dayOf, minuteOf, shownDay } from '../day';
import { textIn } from '../listSheet';
import { customerCodeNow, type CodesNow } from '../codeNow';
import { Tag } from '../components/atoms/Tag';
import { LinesTable, mapTarget, mapUrlOf } from './OrderParts';
import { MapLink } from '../components/atoms/MapLink';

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
  onClose,
  onOpen,
}: {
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
  onClose: () => void;
  onOpen: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const { customer, deliveredAt } = request;
  const phone = textIn(customer.extra['phone']);
  const address = textIn(customer.extra['address']);
  const map = mapTarget(mapUrlOf(request), address);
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
      line={`${customer.name} · ${shownDay(request.day, language)}`}
      acts={[]}
      sections={[
        {
          title: t('orders.sentTitle'),
          fields: [
            { label: t('orders.driver'), value: request.driver.name },
            { label: t('orders.fromOrder'), value: request.order.number },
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
        {
          title: t('orders.lines'),
          body: (
            <LinesTable
              lines={request.lines}
              total={toCollectOf(request)}
              totalLabel={t('orders.collectTotal')}
              zero={t('myDeliveries.noCollect')}
              codes={codes}
              prices={prices}
              totalShown={collects}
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
