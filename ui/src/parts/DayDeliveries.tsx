import { type DeliveryRequest, type FlowColour, type FlowIcon, pointOf } from '@credo/shared';
import { Anchor, Group, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { DataTable } from '../components/molecules/DataTable';
import type { CodesNow } from '../codeNow';
import { lineParts } from '../lineParts';
import { useCollectWords, toCollectShown } from '../number';
import { plainPress, useQuick } from '../quick';
import { isLate, isUrgent } from '../deliveryMarks';
import { TYPE } from '../design-system/tokens';
import type { Stops } from '../stops';
import { DeliverySheet } from './DeliverySheet';
import type { NoteFields } from './NoteOwn';
import { StatusMarked } from './StatusMarked';
import { NoteMark } from '../components/atoms/NoteMark';
import { StopNumber } from '../components/atoms/StopNumber';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { addressOf, mapOf, mapUrlOf } from './OrderParts';
import { MapLink } from '../components/atoms/MapLink';
import classes from './DayDeliveries.module.css';
import { PersonName } from '../components/atoms/PersonName';
import type { PageProps } from '../page';
import { customerPathFor, orderPathFor, staffPathFor } from './personPaths';

/** A delivery request's own page: the office's, or the driver's (`own`). The id says the day it was made, which finds it. */
export const deliveryPath = ({ id }: { id: string }, own = false) =>
  `/${own ? 'my-deliveries' : 'deliveries'}/${id}`;

/** The keys the delivery notes list's address holds its days under, and the address of the page: the page reads the keys, and every
 * page that links back writes the address. One day is `?day=`, as every old link writes it; a range adds `to`, written
 * only when it is after `day`. They are plain keys and not rule 15's `?f=`: the page has no search, status, sort or
 * page to keep, and a second plain key leaves every old link and scene path as it is. */
export const DAY_KEY = 'day';
export const TO_KEY = 'to';
export const deliveriesAddress = (day: string, to?: string) =>
  to !== undefined && to > day
    ? `/deliveries?${DAY_KEY}=${day}&${TO_KEY}=${to}`
    : `/deliveries?${DAY_KEY}=${day}`;

/** The sort page's address: the driver (their id) and the day, each only once chosen. */
export const DRIVER_KEY = 'driver';
export const sortAddress = (driver?: string, day?: string) => {
  const query = new URLSearchParams({
    ...(driver === undefined ? {} : { [DRIVER_KEY]: driver }),
    ...(day === undefined ? {} : { [DAY_KEY]: day }),
  }).toString();
  return query === '' ? '/deliveries/sort' : `/deliveries/sort?${query}`;
};

/** A driver's day, where its close is: the page of that driver's notes of a delivery day. */
export const driverDayPath = (day: string, driverId: string) =>
  `/deliveries/${day}/drivers/${driverId}`;

/** The quick view of a page that lists delivery requests: `open` opens it on one of `requests` by its id, found among
 * all the page holds and not only the rows drawn, and `sheet` is the view for the page to draw, its foot the way to the
 * request's page. */
export function useDeliveryQuick(
  requests: readonly DeliveryRequest[],
  codes: CodesNow,
  {
    own = false,
    word,
    colour,
    icon,
    prices = true,
    collects = true,
    user,
    page,
    fields,
  }: {
    /** For the photos of a note's message; left out, none are drawn. */
    page?: PageProps;
    /** Who reads: the view's names are links for whoever may open them. */
    user?: PageProps['user'];
    /** The own fields a note reads (`useNoteFields`). */
    fields: NoteFields;
    own?: boolean;
    /** Draw the goods' prices and amounts, and the sum to collect: off for a person who is not drawn them. */
    prices?: boolean;
    collects?: boolean;
    word?: (request: DeliveryRequest) => string | undefined;
    colour?: (request: DeliveryRequest) => FlowColour | undefined;
    icon?: (request: DeliveryRequest) => FlowIcon | undefined;
  },
): { open: (id: string) => void; sheet: ReactNode } {
  const navigate = useNavigate();
  const { shown, open, close } = useQuick(requests, ({ id }) => id);
  const sheet = shown && (
    <DeliverySheet
      page={page}
      user={user}
      fields={fields}
      own={own}
      codes={codes}
      prices={prices}
      collects={collects}
      request={shown}
      word={word?.(shown)}
      colour={colour?.(shown)}
      icon={icon?.(shown)}
      onClose={close}
      onOpen={() => {
        close();
        void navigate(deliveryPath(shown, own));
      }}
    />
  );
  return { open, sheet };
}

/** A request's state with its marks, today being `today`. */
function Marked({
  request,
  word,
  colour,
  icon,
  today,
  pills = false,
}: {
  request: DeliveryRequest;
  word: string | undefined;
  colour: FlowColour | undefined;
  icon: FlowIcon | undefined;
  today: string;
  /** The marks are the solid pills of `NoteMark`, after the badge on one line, in place of the tags. */
  pills?: boolean;
}) {
  if (pills) {
    return (
      <Group gap={6} wrap="nowrap" component="span">
        <StatusBadge status={request.state} word={word} stepColour={colour} stepIcon={icon} />
        {isLate(request, today) && <NoteMark kind="late" />}
        {isUrgent(request) && <NoteMark kind="urgent" />}
      </Group>
    );
  }
  return (
    <StatusMarked
      status={request.state}
      word={word}
      stepColour={colour}
      stepIcon={icon}
      late={isLate(request, today)}
      urgent={isUrgent(request)}
    />
  );
}

/** What a table of requests may say of one after its number. */
const CELLS = {
  driver: { heading: 'orders.driver', oneLine: false, number: false },
  customer: { heading: 'orders.customer', oneLine: false, number: false },
  address: { heading: 'orders.addressHeading', oneLine: false, number: false },
  order: { heading: 'orders.orderNumber', oneLine: true, number: false },
  total: { heading: 'orders.collectTotal', oneLine: true, number: true },
  state: { heading: 'orders.stateHeading', oneLine: true, number: false },
} as const;
export type Cell = keyof typeof CELLS;

/** Delivery requests as the app's table from 768, on the office's day and on one driver's: each its number, which
 * opens the quick view (`onQuick`) at a plain press and its page in a new tab, then the cells the page asks for. */
export function DeliveryTable({
  requests,
  cells,
  label,
  word,
  colour,
  icon,
  today,
  onQuick,
  pills,
  user,
  stops,
}: {
  /** The driver's round, where these are one driver's notes and the company has one: each number's stop before it. */
  stops?: Stops | null | undefined;
  /** Who reads: the customer, the driver and the order are links to their pages for whoever may open them; left out, words. */
  user?: PageProps['user'];
  requests: readonly DeliveryRequest[];
  cells: readonly Cell[];
  label?: string;
  /** The company's own word for where a delivery stands, where it has one. */
  word?: (request: DeliveryRequest) => string | undefined;
  /** The company's own colour for where a delivery stands, where it has one. */
  colour?: (request: DeliveryRequest) => FlowColour | undefined;
  /** The company's own icon for where a delivery stands, where it has one. */
  icon?: (request: DeliveryRequest) => FlowIcon | undefined;
  /** Today's day: the state is drawn with "Quá hạn" and "Gấp" where they hold. */
  today: string;
  onQuick: (id: string) => void;
  /** The marks are drawn as `NoteMark`'s solid pills after the badge; left out, the tags as before. */
  pills?: boolean;
}) {
  const { t } = useTranslation();
  const collectWords = useCollectWords();
  const drawn = (request: DeliveryRequest): Record<Cell, ReactNode> => ({
    driver: (
      <PersonName
        quiet
        name={request.driver.name}
        to={user && staffPathFor(user, request.driver.id)}
      />
    ),
    customer: (
      <PersonName
        quiet
        name={request.customer.name}
        to={user && customerPathFor(user, request.customer)}
      />
    ),
    address: (
      <>
        {addressOf(request)}
        {stops?.noPlace(request) && <Text {...TYPE.caption}>{t('stops.noPlace')}</Text>}
        {stops?.notYet(request) && <Text {...TYPE.caption}>{t('stops.notYet')}</Text>}
        {/* a link where the note holds one or a pinned point, never a search made up from the words */}
        {addressOf(request) !== '' &&
          (mapUrlOf(request) !== '' || pointOf(request.customer.extra) !== undefined) && (
            <div onClick={(event) => event.stopPropagation()}>
              <MapLink url={mapOf(request.customer.extra)} />
            </div>
          )}
      </>
    ),
    order: (
      <PersonName
        quiet
        name={request.order.number}
        to={user && orderPathFor(user, request.order.id)}
      />
    ),
    total: collectWords(toCollectShown(request)) ?? '',
    state: (
      <Marked
        request={request}
        word={word?.(request)}
        colour={colour?.(request)}
        icon={icon?.(request)}
        today={today}
        pills={pills}
      />
    ),
  });
  // The range's table, with the driver's column, is the widest: it gives back room at a tablet's width.
  const tight = cells.includes('driver');
  const table = (
    <DataTable
      label={label}
      columns={[
        { heading: t('orders.requestNumber'), oneLine: true },
        ...cells.map((cell) => ({ ...CELLS[cell], heading: t(CELLS[cell].heading) })),
      ]}
      rows={requests.map((request) => {
        const says = drawn(request);
        const slot = stops?.slot(request);
        const number = (
          <Anchor
            key="number"
            component={Link}
            to={deliveryPath(request)}
            underline="never"
            className={classes.number}
            data-note={stops ? request.id : undefined}
            onClick={plainPress(() => onQuick(request.id))}
          >
            {request.number}
          </Anchor>
        );
        return {
          key: request.id,
          cells: [
            slot ? (
              <Group key="number" gap={8} wrap="nowrap">
                <StopNumber n={slot.n} />
                {number}
              </Group>
            ) : (
              number
            ),
            ...cells.map((cell) => says[cell]),
          ],
        };
      })}
    />
  );
  return tight ? <div className={classes.tight}>{table}</div> : table;
}

/** One request as a phone's row: its customer, under it the request's number first and the parts the page gives after it, its state as the tag
 * where the page asks for it, and the whole row the way to its page. */
export function useDeliveryRow(
  today: string,
  word: (request: DeliveryRequest) => string | undefined,
  colour: (request: DeliveryRequest) => FlowColour | undefined,
  icon: (request: DeliveryRequest) => FlowIcon | undefined,
) {
  const navigate = useNavigate();
  return (
    request: DeliveryRequest,
    rest: (string | undefined)[],
    { state = false }: { state?: boolean } = {},
  ) => ({
    key: request.id,
    name: request.customer.name,
    line: lineParts([request.number, ...rest]),
    ...(state
      ? {
          tag: (
            <Marked
              request={request}
              word={word(request)}
              colour={colour(request)}
              icon={icon(request)}
              today={today}
            />
          ),
        }
      : {}),
    onOpen: () => void navigate(deliveryPath(request)),
  });
}
