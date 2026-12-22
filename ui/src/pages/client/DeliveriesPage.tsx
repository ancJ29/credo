import {
  can,
  dayCopy,
  daySchema,
  type DeliveryRequest,
  driverDay,
  isWalkIn,
  type Language,
  phoneShown,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { MOST_DAYS, together, useCopy } from '../../copies';
import { shownDay } from '../../day';
import { customerCodeNow, useCodesNow } from '../../codeNow';
import { seesCollect, seesPrices, useDeliveriesFor, useStaff } from '../../sees';
import { NotesCard, sortedNotes } from '../../parts/NotesCard';
import { NotesDay, openDayBox } from '../../parts/NotesDay';
import { Loaded } from '../../frame/Loaded';
import { useMoney } from '../../number';
import type { PageProps } from '../../page';
import { Caption } from '../../components/atoms/Caption';
import { ActionButton } from '../../components/atoms/ActionButton';
import { SectionCard } from '../../components/organisms/SectionCard';
import { PageHeader } from '../../components/organisms/PageHeader';
import { TitleRow } from '../../components/molecules/TitleRow';
import { GroupedList } from '../../components/molecules/GroupedList';
import { usePhone } from '../../usePhone';
import { useMatches } from '../../useMatches';
import { WIDE_QUERY } from '../../design-system/tokens';
import { CopyFailed } from '../../parts/CopyAge';
import { MadeDays } from '../../parts/MadeDays';
import { useStateWord, useStatusWords } from '../../flow';
import { DELIVERY_CLEARED, deliverySetup, keepsNote } from '../../deliveryFilter';
import { holdsTyped } from '../../listSearch';
import { textIn } from '../../listSheet';
import { useListState } from '../../useListState';
import { useListNarrowing } from '../../parts/ListNarrowing';
import {
  NoteFilterDrawer,
  noteBarFilters,
  noteChoices,
  openFilter,
} from '../../parts/deliveryFilters';
import { addressOf } from '../../parts/OrderParts';
import {
  type Cell,
  DeliveryTable,
  useDeliveryQuick,
  useDeliveryRow,
} from '../../parts/DayDeliveries';

/** The keys the page's address holds its days under, and the address of the page: the page reads the keys, and every
 * page that links back writes the address. One day is `?day=`, as every old link writes it; a range adds `to`, written
 * only when it is after `day`. They are plain keys and not rule 15's `?f=`: the page has no search, status, sort or
 * page to keep, and a second plain key leaves every old link and scene path as it is. */
const DAY_KEY = 'day';
const TO_KEY = 'to';
export const deliveriesAddress = (day: string, to?: string) =>
  to !== undefined && to > day
    ? `/deliveries?${DAY_KEY}=${day}&${TO_KEY}=${to}`
    : `/deliveries?${DAY_KEY}=${day}`;

/** Where a request's way back goes: the range the list was last drawn for, kept on the device, when the request's day is in
 * it, else the request's own day. */
export function deliveriesBack(lists: PageProps['lists'], day: string) {
  const kept = lists?.read('deliveryDays');
  const from = daySchema.safeParse(kept?.['day']);
  const until = daySchema.safeParse(kept?.['to']);
  return from.success && until.success && from.data <= day && day <= until.data
    ? deliveriesAddress(from.data, until.data)
    : deliveriesAddress(day);
}

/** How many days `day` to `to` hold, both counted. */
const daysIn = (day: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(day)) / 86_400_000) + 1;

/** The cells a table asks for: the sum to collect, then the state, the sum left out for whoever is not drawn it. */
const withTotal = (before: readonly Cell[], collects: boolean): Cell[] => [
  ...before,
  ...(collects ? (['total'] as const) : []),
  'state',
];

/** The delivery requests of one day, or of a range of at most `MOST_DAYS` days (`?day=` and `&to=`), today unless another
 * is picked. A range is drawn by day, oldest first, each request naming its driver, with no cash to bring back and no
 * close: those belong to one day. One day is one group for each driver,
 * each request with its number, customer, address, order number, total and state; the office opens
 * one to read it. On a phone the group's first row is the driver's day (the cash to bring back, or
 * that it is reconciled and the gap) and each request a row with its total and state. */
export function DeliveriesPage(page: PageProps) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  // The sum a delivery collects is drawn to whoever delivers or sees prices.
  const seesSum = seesCollect(page.user);
  const [params, setParams] = useSearchParams();
  const asked = daySchema.safeParse(params.get(DAY_KEY));
  const day = asked.success ? asked.data : page.today();
  // A `to` that is no day, or not after `day`, is one day; a link of more than `MOST_DAYS` days is its first day, said so.
  const askedTo = daySchema.safeParse(params.get(TO_KEY));
  const longer = askedTo.success && askedTo.data > day ? daysIn(day, askedTo.data) : 0;
  const to = askedTo.success && askedTo.data > day && longer <= MOST_DAYS ? askedTo.data : day;
  const inRange = to !== day;
  // The range is kept on the device while it is drawn (and forgotten for one day), so a request opened from it goes back to it.
  useEffect(() => {
    page.lists?.write('deliveryDays', inRange ? { day, to } : {});
  }, [page.lists, inRange, day, to]);
  const language = i18n.language as Language;
  const phone = usePhone();
  const wide = useMatches(null, WIDE_QUERY);
  const codes = useCodesNow(page, ['customers', 'products', 'staff']);
  const copy = useDeliveriesFor(page, day, codes, to);
  const { made } = copy;
  // The days' closes belong to one day: a range reads none (a copy not enabled stays loading, so it is left out of what the page waits for).
  const closedCopy = useCopy(dayCopy('closed-days', day), page, { every: true, enabled: !inRange });
  const rows = copy.data?.records.map(({ record }) => record) ?? [];
  // A sum is drawn where some note holds a total: a company that typed no price sees no money on its notes.
  const collects = seesSum && rows.some((row) => row.total !== undefined);
  const closedDays = closedCopy.data?.records.map(({ record }) => record) ?? [];
  const dayRows = [...new Set(rows.map((row) => row.day))].map((one) => ({
    day: one,
    rows: rows.filter((row) => row.day === one),
  }));
  const words = useStatusWords(page);
  const wordOf = (request: DeliveryRequest) => words.of('request', request);
  const colourOf = (request: DeliveryRequest) => words.colourOf('request', request);
  const iconOf = (request: DeliveryRequest) => words.iconOf('request', request);
  const quick = useDeliveryQuick(rows, codes, {
    word: wordOf,
    colour: colourOf,
    icon: iconOf,
    prices: seesPrices(page.user),
    collects,
  });
  const rowOf = useDeliveryRow(page.today(), wordOf, colourOf, iconOf);
  // The search and the filters narrow the notes drawn; a driver's cash, count and close stay those of all their notes.
  const state = useListState(deliverySetup(page.lists, 'deliveries'));
  const { criteria } = state;
  const stateWord = useStateWord();
  const statusWord = (key: string) => words.named('request', key) ?? stateWord(key);
  // The customers' and the staff's copies name a chosen customer or driver no note names (where the viewer may see them).
  const customers = useCopy('customers', page, { enabled: can(page.user, 'customers.canView') });
  const staff = useStaff(page, { enabled: can(page.user, 'staff.canView') });
  const choices = noteChoices(
    rows,
    words.flow,
    statusWord,
    t,
    { driver: criteria.driver, customer: criteria.customer },
    {
      customer: (id) => customers.data?.records.find(({ record }) => record.id === id)?.record.name,
      driver: (id) => staff.data?.people.find(({ employee }) => employee.id === id)?.employee.name,
    },
  );
  const filters = noteBarFilters(criteria, choices, t, state.narrow);
  const filtered = filters.some(({ set }) => set);
  const narrowed = criteria.q.trim() !== '' || filtered;
  // A day known to hold no note has nothing to search or filter, unless something narrows it already (a link's): then the bar stays to clear it. Until every day is read it is drawn, so it never comes and goes.
  const barShown = rows.length > 0 || narrowed || !made.whole;
  const narrowing = useListNarrowing({
    list: state,
    words: {
      search: t('staff.search'),
      hint: t('notesBar.searchHint'),
      searchClear: t('staff.searchClear'),
      clear: t('staff.filtersClear'),
      noMatch: t('notesBar.noMatch'),
    },
    phone,
    narrowed,
    alsoCleared: DELIVERY_CLEARED,
  });
  // Every typed word among a note's number, its order's number, its customer's code (the kept one and today's), name, phone and address, its driver and its state's word.
  const typed = rows.filter((note) => {
    const phoneText = phoneShown(textIn(note.customer.extra['phone']));
    return holdsTyped(
      criteria.q,
      [
        note.number,
        note.order.number,
        isWalkIn(note.customer) ? t('orders.walkIn') : note.customer.code,
        customerCodeNow(codes, note.customer),
        note.customer.name,
        phoneText,
        note.driver.name,
        addressOf(note),
        wordOf(note) ?? stateWord(note.state),
      ],
      phoneText,
    );
  });
  const kept = typed.filter((note) => keepsNote(note, criteria, words.flow));
  const countWith = (patch: Partial<typeof criteria>) =>
    typed.filter((note) => keepsNote(note, { ...criteria, ...patch }, words.flow)).length;
  const keptDayRows = dayRows
    .map(({ day: one, rows: mine }) => ({
      day: one,
      rows: mine.filter((row) => kept.includes(row)),
    }))
    .filter(({ rows: mine }) => mine.length > 0);
  const drivers = [...new Map(kept.map((row) => [row.driver.id, row.driver])).values()];

  const control = (
    <NotesDay
      day={day}
      to={to}
      today={page.today()}
      error={
        longer > MOST_DAYS ? t('fields.daysTooMany', { most: MOST_DAYS, n: longer }) : undefined
      }
      onChange={(next) =>
        // The narrowing (`f`) stays: only the days change.
        setParams(
          (before) => {
            const after = new URLSearchParams(before);
            after.set(DAY_KEY, next.day);
            if (next.to > next.day) after.set(TO_KEY, next.to);
            else after.delete(TO_KEY);
            return after;
          },
          { replace: true },
        )
      }
    />
  );

  return (
    <Stack gap="lg">
      {phone ? (
        // The search row's room (8 px above) counts on the title row's own gap. The row is always drawn: "Lọc" holds the days, and the empty day's act opens it.
        <Stack gap="xs">
          <TitleRow title={t('nav.deliveries')} />
          <NoteFilterDrawer
            criteria={criteria}
            choices={choices}
            days={{ day, to }}
            today={page.today()}
            lead={narrowing.searchBox}
            countOf={countWith}
            narrow={state.narrow}
          />
        </Stack>
      ) : (
        <PageHeader title={t('nav.deliveries')} actions={wide ? control : undefined} />
      )}
      {!wide && !phone && control}
      {!phone && barShown && narrowing.bar(filters, undefined, true)}
      <CopyFailed failed={copy.checkFailed || (!inRange && closedCopy.checkFailed)} />
      <Loaded
        status={inRange ? copy.status : together(copy.status, closedCopy.status)}
        onRetry={() => {
          copy.reload();
          if (!inRange) closedCopy.reload();
        }}
      >
        <MadeDays {...made.line} />
        {rows.length === 0 ? (
          // Until every day is read the day may hold requests made earlier: no "there is none" before.
          made.whole &&
          (inRange ? (
            <Caption>{t('orders.noRequestsDays')}</Caption>
          ) : (
            <Stack gap="sm" align="flex-start">
              <Text>{t('orders.noNotes')}</Text>
              <ActionButton meaning="other" onClick={phone ? openFilter : openDayBox}>
                {t('orders.pickOtherDay')}
              </ActionButton>
            </Stack>
          ))
        ) : kept.length === 0 ? (
          narrowing.noMatch
        ) : inRange ? (
          phone ? (
            <GroupedList
              groups={keptDayRows.map(({ day: one, rows: mine }) => ({
                key: one,
                title: made.whole
                  ? `${shownDay(one, language)} · ${mine.length}`
                  : shownDay(one, language),
                rows: mine.map((request) =>
                  rowOf(
                    request,
                    [
                      collects && request.total !== undefined ? money(request.total) : undefined,
                      request.driver.name,
                    ],
                    { state: true },
                  ),
                ),
              }))}
            />
          ) : (
            keptDayRows.map(({ day: one, rows: mine }) => (
              <SectionCard key={one} record title={shownDay(one, language)}>
                <DeliveryTable
                  requests={mine}
                  word={wordOf}
                  colour={colourOf}
                  icon={iconOf}
                  today={page.today()}
                  cells={withTotal(['driver', 'customer', 'address', 'order'], collects)}
                  label={shownDay(one, language)}
                  onQuick={quick.open}
                  pills
                />
              </SectionCard>
            ))
          )
        ) : (
          <Stack gap="md">
            {drivers.map((driver) => {
              const mine = sortedNotes(
                kept.filter((row) => row.driver.id === driver.id),
                page.today(),
              );
              const figures = driverDay(rows, driver.id);
              // The one rule for a driver's sum: some delivered note holds a total (`driverDay`).
              const driverCollects = seesSum && figures.collects;
              const closed = closedDays.find((one) => one.driver.id === driver.id);
              return (
                <NotesCard
                  key={driver.id}
                  driver={driver}
                  notes={mine}
                  count={rows.filter((row) => row.driver.id === driver.id).length}
                  day={day}
                  today={page.today()}
                  whole={made.whole}
                  wide={wide}
                  collects={driverCollects}
                  // A closed day's sum is the one it was closed on: a delivery made beside it is not in it.
                  toCollect={closed?.toCollect ?? figures.toCollect}
                  delivered={figures.delivered.length}
                  closed={closed}
                  language={language}
                  cells={withTotal(['customer', 'address', 'order'], driverCollects)}
                  word={wordOf}
                  colour={colourOf}
                  icon={iconOf}
                  onQuick={quick.open}
                />
              );
            })}
          </Stack>
        )}
      </Loaded>
      {quick.sheet}
    </Stack>
  );
}
