import {
  can,
  dayCopy,
  daySchema,
  type DeliveryRequest,
  driverDay,
  isWalkIn,
  type Language,
  mayArrange,
  phoneShown,
} from '@credo/shared';
import { Box, Group, Stack, Text } from '@mantine/core';
import { everyChoices } from '../../listChoices';
import { departmentOf } from '../../staffNames';
import { PageState } from '../../components/organisms/PageState';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { MOST_DAYS, together, useCopy } from '../../copies';
import { shownDay } from '../../day';
import { customerCodeNow, useCodesNow } from '../../codeNow';
import { seesCollect, seesPrices, useDeliveriesFor, useStaff } from '../../sees';
import { NotesCard, sortedNotes } from '../../parts/NotesCard';
import { NotesDay, openDayBox } from '../../parts/NotesDay';
import { Loaded } from '../../frame/Loaded';
import { useCollectWords, toCollectShown } from '../../number';
import type { PageProps } from '../../page';
import { ActionButton } from '../../components/atoms/ActionButton';
import { SectionCard } from '../../components/organisms/SectionCard';
import { PageHeader } from '../../components/organisms/PageHeader';
import { TitleRow } from '../../components/molecules/TitleRow';
import { GroupedList } from '../../components/molecules/GroupedList';
import { usePhone } from '../../usePhone';
import { useMatches } from '../../useMatches';
import { ICON_SIZES, TYPE, WIDE_QUERY } from '../../design-system/tokens';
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
  DAY_KEY,
  deliveriesAddress,
  DeliveryTable,
  sortAddress,
  TO_KEY,
  useDeliveryQuick,
  useDeliveryRow,
} from '../../parts/DayDeliveries';
import { useNoteFields } from '../../parts/NoteOwn';
import { useStops } from '../../stops';
import { LeadingLine, RoundLine } from '../../parts/RoundLine';
import { useDriverDayChange, useMayChangeDriver, waitingOf } from '../../parts/DriverChange';
import { usePresses } from '../../presses';
import { IconArrowsSort, IconPrinter, IconTruckDelivery } from '@tabler/icons-react';
import { useSlips } from '../../useSlips';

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
 * one to read it. On a phone one day stands under its own heading, written as a range's day heading is, and the group's first row is the driver's day (the cash to bring back, or
 * that it is reconciled and the gap) and each request a row with its total and state. */
export function DeliveriesPage(page: PageProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const collectWords = useCollectWords();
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
  // The days' closes belong to one day of a company that reconciles: a range, and a company that does not, read none (a copy not enabled stays loading, so it is left out of what the page waits for).
  const readsCloses = !inRange && page.reconciles !== false;
  const closedCopy = useCopy(dayCopy('closed-days', day), page, {
    every: true,
    enabled: readsCloses,
  });
  const rows = copy.data?.records.map(({ record }) => record) ?? [];
  // Over every note read, never the narrowed ones: the numbers are the driver's own.
  const stops = useStops(page, rows);
  // A sum is drawn where some note holds a total: a company that typed no price sees no money on its notes.
  const collects = seesSum && rows.some((row) => row.total !== undefined);
  // A copy held from before the company stopped reconciling is not drawn.
  const closedDays = readsCloses
    ? (closedCopy.data?.records.map(({ record }) => record) ?? [])
    : [];
  const dayRows = [...new Set(rows.map((row) => row.day))].map((one) => ({
    day: one,
    rows: rows.filter((row) => row.day === one),
  }));
  const words = useStatusWords(page);
  const wordOf = (request: DeliveryRequest) => words.of('request', request);
  const colourOf = (request: DeliveryRequest) => words.colourOf('request', request);
  const iconOf = (request: DeliveryRequest) => words.iconOf('request', request);
  const noteFields = useNoteFields(page);
  const quick = useDeliveryQuick(rows, codes, {
    page,
    user: page.user,
    fields: noteFields,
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
  /** A driver's department's colour, as the staff's list draws the person. */
  const slotOfDriver = (id: string) => {
    const person = staff.data?.people.find(({ employee }) => employee.id === id)?.employee;
    return person && (departmentOf(person.department, staff.data!.setup.departments)?.slot ?? null);
  };
  // What the phone's drawer offers while its draft names other days; no other width draws the drawer.
  const every = phone
    ? everyChoices({
        customers: customers.data,
        staff: staff.data,
        drivers: rows.map(({ driver }) => driver),
        chosen: criteria.driver,
        walkIn: t('orders.walkIn'),
      })
    : {};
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
    filtered,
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
  const inKept = new Set(kept);
  const keptDayRows = dayRows
    .map(({ day: one, rows: mine }) => ({
      day: one,
      rows: mine.filter((row) => inKept.has(row)),
    }))
    .filter(({ rows: mine }) => mine.length > 0);
  const drivers = [...new Map(kept.map((row) => [row.driver.id, row.driver])).values()];
  /** Every note of one driver on the days read, narrowed or not. */
  const notesOf = (id: string) => rows.filter((row) => row.driver.id === id);
  // The one way into the sort mode, whatever the list shows. It carries only what the person chose: a day of the
  // address and a driver of the filter.
  const sorts = stops !== null && mayArrange(page.user);
  const sortPress = sorts && (
    <ActionButton
      meaning="other"
      icon={<IconArrowsSort size={ICON_SIZES.button} aria-hidden />}
      wide={phone}
      to={sortAddress(criteria.driver || undefined, asked.success && !inRange ? day : undefined)}
    >
      {t('stops.sort')}
    </ActionButton>
  );
  // The first order changed on the sort page and not saved, from today on: its key is `driver/day`. Of a day this list
  // has read whole, a driver with nothing left waiting has no order to save.
  const nothingToSort = (driver: string, on: string) =>
    made.whole &&
    on >= day &&
    on <= to &&
    !rows.some((row) => row.driver.id === driver && row.day === on && row.state === 'waiting');
  const [unsaved] = Object.keys((sorts && page.lists?.read('roundDrafts')) || {})
    .map((key) => key.split('/') as [string, string])
    .filter(([driver, on]) => on >= page.today() && !nothingToSort(driver, on))
    .sort(([, a], [, b]) => a.localeCompare(b));
  const unsavedLine = unsaved && (
    <LeadingLine onClick={() => void navigate(sortAddress(...unsaved))}>
      {t('stops.unsavedList')}
    </LeadingLine>
  );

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

  // With a round, the sort mode's press stands beside the day box from a tablet up.
  const daysAndPress = stops ? (
    // One row at every width from a tablet up: below a computer's the day box gives way to the press, never the press to it.
    <Group gap="sm" align="flex-start" wrap="nowrap">
      <Box flex={wide ? '0 0 auto' : '1 1 60%'} miw={0}>
        {control}
      </Box>
      {!phone && sortPress && <Box flex={wide ? '0 0 auto' : '0 1 auto'}>{sortPress}</Box>}
    </Group>
  ) : (
    control
  );

  const presses = usePresses(page);
  const mayChangeDriver = useMayChangeDriver(page, presses);
  const driverChange = useDriverDayChange(page, presses.page, {
    day,
    notes: rows,
    sorts: sorts === true,
  });

  const slips = useSlips(page, codes);
  /** Every note of a driver's day still waiting, in the order driven, whatever narrows the list: what their slips are printed of. */
  const slipNotes = (id: string) => {
    const byRank = sortedNotes(
      notesOf(id).filter((note) => note.state === 'waiting'),
      page.today(),
    );
    return stops ? stops.sort(byRank) : byRank;
  };

  /** A day's heading on a phone: its date, and how many notes it shows once every day is read; no count of none. */
  const headingOf = (one: string, count: number) =>
    made.whole && count > 0 ? `${shownDay(one, language)} · ${count}` : shownDay(one, language);
  const notes =
    rows.length === 0 ? (
      // Until every day is read the day may hold requests made earlier: no "there is none" before.
      made.whole && (
        <PageState
          state="empty"
          title={t(inRange ? 'orders.noRequestsDays' : 'orders.noNotes')}
          add={
            <ActionButton meaning="other" onClick={phone ? openFilter : openDayBox}>
              {t('orders.pickOtherDay')}
            </ActionButton>
          }
        />
      )
    ) : kept.length === 0 ? (
      narrowing.noMatch
    ) : inRange ? (
      // Below a computer's width the days are rows, as one day is: the table needs more than a tablet holds.
      !wide ? (
        <GroupedList
          groups={keptDayRows.map(({ day: one, rows: mine }) => ({
            key: one,
            title: headingOf(one, mine.length),
            rows: mine.map((request) =>
              rowOf(
                request,
                [collects ? collectWords(toCollectShown(request)) : undefined, request.driver.name],
                { state: true },
              ),
            ),
          }))}
        />
      ) : (
        keptDayRows.map(({ day: one, rows: mine }) => (
          <SectionCard key={one} record title={shownDay(one, language)}>
            <DeliveryTable
              user={page.user}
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
          const byRank = sortedNotes(
            kept.filter((row) => row.driver.id === driver.id),
            page.today(),
          );
          const mine = stops ? stops.sort(byRank) : byRank;
          const figures = driverDay(rows, driver.id);
          // The one rule for a driver's sum: some delivered note holds a total (`driverDay`).
          const driverCollects = seesSum && figures.collects;
          const closed = closedDays.find((one) => one.driver.id === driver.id);
          const parcels = slips.may && made.whole ? slipNotes(driver.id) : [];
          return (
            <NotesCard
              key={driver.id}
              // no count would be true until every day is read
              acts={[
                ...(mayChangeDriver && made.whole && waitingOf(rows, driver.id).length > 0
                  ? [
                      {
                        label: t('driverChange.day'),
                        icon: <IconTruckDelivery size={ICON_SIZES.field} />,
                        onClick: () => driverChange.ask(driver),
                      },
                    ]
                  : []),
                ...(parcels.length > 0
                  ? [
                      {
                        label: t(parcels.length === 1 ? 'slip.printOne' : 'slip.printMany', {
                          count: parcels.length,
                        }),
                        icon: <IconPrinter size={ICON_SIZES.field} />,
                        disabled: slips.busy,
                        onClick: () => slips.print(parcels),
                      },
                    ]
                  : []),
              ]}
              user={page.user}
              driver={driver}
              slot={slotOfDriver(driver.id)}
              notes={mine}
              stops={stops}
              line={
                stops && (
                  <RoundLine
                    page={page}
                    stops={stops}
                    driver={driver}
                    day={day}
                    notes={notesOf(driver.id)}
                    drawn={mine}
                    whole={made.whole}
                    office
                  />
                )
              }
              count={notesOf(driver.id).length}
              day={day}
              today={page.today()}
              whole={made.whole}
              wide={wide}
              collects={driverCollects}
              // A closed day's sum is the one it was closed on: a delivery made beside it is not in it.
              toCollect={closed?.toCollect ?? figures.toCollect}
              delivered={figures.delivered.length}
              closed={closed}
              reconciles={page.reconciles}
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
            every={every}
            days={{ day, to }}
            today={page.today()}
            lead={narrowing.searchBox}
            countOf={countWith}
            narrow={state.narrow}
          />
          {sortPress}
          {unsavedLine}
        </Stack>
      ) : (
        <PageHeader title={t('nav.deliveries')} actions={wide ? daysAndPress : undefined} />
      )}
      {!wide && !phone && daysAndPress}
      {!phone && unsavedLine}
      {!phone && barShown && narrowing.bar(filters, undefined, true)}
      <CopyFailed failed={copy.checkFailed || (readsCloses && closedCopy.checkFailed)} />
      <Loaded
        status={readsCloses ? together(copy.status, closedCopy.status) : copy.status}
        onRetry={() => {
          copy.reload();
          if (readsCloses) closedCopy.reload();
        }}
      >
        <MadeDays {...made.line} />
        {!inRange && driverChange.says}
        {phone && !inRange ? (
          // A phone has no day box in sight, so one day is headed as each day of a range is, over its notes or the words said in their place.
          <Stack gap="xs">
            <Text component="h3" m={0} {...TYPE.groupLabel}>
              {headingOf(day, kept.length)}
            </Text>
            {notes}
          </Stack>
        ) : (
          notes
        )}
      </Loaded>
      {quick.sheet}
      {mayChangeDriver && driverChange.window}
      {slips.paper}
    </Stack>
  );
}
