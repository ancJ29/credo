import { useEffect, useRef, useState } from 'react';
import {
  type DeliveryRequest,
  FLOW_KINDS,
  type Language,
  statusAct,
  statusActColour,
  statusIcon,
  statusOf,
} from '@credo/shared';
import { Stack, VisuallyHidden } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { namedDay, shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { useCollectWords, toCollectShown } from '../../number';
import { readState, writeState } from '../../addressState';
import { useStateWord, useStatusWords } from '../../flow';
import { NoteMark } from '../../components/atoms/NoteMark';
import { StopNumber } from '../../components/atoms/StopNumber';
import { PageTabs } from '../../components/organisms/PageTabs';
import { DriverFilterBar } from '../../parts/DriverFilterBar';
import { DriverGroup } from '../../parts/DriverGroup';
import {
  driverTabKeys,
  firstFilled,
  groupOf,
  isWaitingTab,
  NO_FILTER,
  passes,
  tabRows,
  takesFirst,
  WAITING_GROUPS,
  type DriverFilter,
} from '../../driverTabs';
import { isLate, isUrgent } from '../../deliveryMarks';
import type { PageProps } from '../../page';
import { PageHeader } from '../../components/organisms/PageHeader';
import { PageState } from '../../components/organisms/PageState';
import { ActionButton } from '../../components/atoms/ActionButton';
import { CopyFailed } from '../../parts/CopyAge';
import { MadeDays } from '../../parts/MadeDays';
import { useCodesNow } from '../../codeNow';
import { deliveryPath, useDeliveryQuick } from '../../parts/DayDeliveries';
import { addressOf } from '../../parts/OrderParts';
import { plainPress } from '../../quick';
import { seesPrices, useCarried } from '../../sees';
import { useStops } from '../../stops';
import { RoundLine } from '../../parts/RoundLine';
import { usePhone } from '../../usePhone';
import classes from './MyDeliveriesPage.module.css';
import { useNoteFields } from '../../parts/NoteOwn';
import { useChangedNotes, useToldNotes } from '../../useChanged';
import { useTakeNotes } from '../../useTakeNotes';
import { CallAndMap } from '../../parts/CallAndMap';
import { FilledCustomer } from '../../parts/CustomerContact';
import { TakeFoot, TickedRow, ToldNote } from '../../parts/TakeNotes';

const TAB_KEY = 'tab';

/** One card of the list: its rows, the one day of its round (`of`), and whether each row says its day. */
type Group = {
  key: string;
  title: string;
  rows: DeliveryRequest[];
  of?: string | undefined;
  dated?: boolean;
};

/** What "Lọc" holds in a state: the group of days and whether only the urgent show; a part it does not know is not set. */
const filterOf = (state: Record<string, unknown>): DriverFilter => ({
  day: WAITING_GROUPS.find((group) => group === state['day']) ?? '',
  urgent: state['urgent'] === true,
});

/** The filter as a state, a part that is not set left out. */
const stateOf = ({ day, urgent }: DriverFilter) => ({
  ...(day === '' ? {} : { day }),
  ...(urgent ? { urgent } : {}),
});

/** The list's address query: the filter in the address's state, the tab beside it, neither where not set. */
function paramsOf(filter: DriverFilter, tab: string | null) {
  const params = writeState(stateOf(filter));
  if (tab !== null) params.set(TAB_KEY, tab);
  return params;
}

/** Where a delivery's way back goes: the list as it was last drawn, kept on the device (its tab and filter), or the bare list. */
export function myDeliveriesBack(lists: PageProps['lists']) {
  const kept = lists?.read('myDeliveries') ?? {};
  const tab = kept['tab'];
  const query = paramsOf(filterOf(kept), typeof tab === 'string' ? tab : null).toString();
  return query === '' ? '/my-deliveries' : `/my-deliveries?${query}`;
}

/** The signed-in driver’s own requests as tabs by where each stands (each status of the waiting stage, the delivered and the cancelled), each tab with its count once every day is read. A waiting tab holds every waiting request of the driver, of any day, in groups by how soon (late, today, tomorrow, later) and is narrowed by "Lọc"; the other two the last seven days, a group a day. Each is a card to open with its number, customer, address and the total to collect, and its day in the groups that hold more than one (late, later). */
export function MyDeliveriesPage(page: PageProps) {
  const { t, i18n } = useTranslation();
  const collectWords = useCollectWords();
  const day = page.today();
  const { all, made, ...copies } = useCarried(page);
  // Over everything carried, never a tab's rows: one number for one note on every tab.
  const stops = useStops(page, all);
  // A phone's press goes to the page at once.
  const codes = useCodesNow(page, ['customers', 'products']);
  const words = useStatusWords(page);
  const stateWord = useStateWord();
  const noteFields = useNoteFields(page);
  const first = takesFirst(words.flow);
  const quick = useDeliveryQuick(all, codes, {
    // a cancelled note opened is written down only where one is told
    page: first ? page : { ...page, told: undefined },
    user: page.user,
    fields: noteFields,
    own: true,
    prices: seesPrices(page.user),
    word: (request) => words.of('request', request),
    colour: (request) => words.colourOf('request', request),
  });
  const changed = useChangedNotes(page, Boolean(quick.sheet));
  const phone = usePhone();
  // The deliveries with a photo still on this device, read once as the list opens.
  const [unsent, setUnsent] = useState<readonly string[]>([]);
  const held = useRef(page.held);
  useEffect(() => {
    void held.current?.deliveries().then(setUnsent);
  }, []);
  const [params, setParams] = useSearchParams();
  const keys = driverTabKeys(words.flow);
  const rowsOf = (tab: string) => tabRows(words.flow, all, tab, day);
  const asked = params.get(TAB_KEY);
  const filter = filterOf(readState(params));
  const setFilter = (next: DriverFilter) => setParams(paramsOf(next, asked), { replace: true });
  // Kept on the device as drawn, so a delivery opened from the list goes back to it as it was left.
  useEffect(() => {
    page.lists?.write('myDeliveries', {
      ...stateOf({ day: filter.day, urgent: filter.urgent }),
      ...(asked === null ? {} : { tab: asked }),
    });
  }, [page.lists, filter.day, filter.urgent, asked]);
  // the cancelled the driver has not opened stand over the tabs of what is still to do
  const untold = useToldNotes(page, Boolean(quick.sheet));
  const told = first ? rowsOf('cancelled').filter(untold) : [];
  const open =
    asked !== null && keys.includes(asked)
      ? asked
      : firstFilled(keys, (tab) => rowsOf(tab).length + (isWaitingTab(tab) ? told.length : 0));
  // Where the goods are taken first, the notes at the step before they leave are ticked and taken together.
  const taking = first && isWaitingTab(open) && open !== 'left';
  const take = useTakeNotes(page, {
    flow: words.flow,
    docs: made.docs,
    waiting: first ? rowsOf('waiting') : [],
    ready: first && made.whole,
    reread: () => made.check(),
  });
  // The press that took the notes goes away with them: the hand goes to the open tab, never from somewhere else.
  const pageBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!take.last?.done) return;
    const at = document.activeElement;
    if (at && at !== document.body && !at.closest('[role="tablist"], [data-testid="page-foot"]')) {
      return;
    }
    pageBox.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
  }, [take.last, open]);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const label = (tab: string) =>
    tab === 'cancelled'
      ? t('myDeliveries.tabNot')
      : (words.named('request', tab) ?? stateWord(tab));

  // `dated`: a row of a group that is not one day's says which day it is for.
  const card = (request: DeliveryRequest, dated: boolean) => {
    const late = isLate(request, day);
    const address = addressOf(request);
    const slot = stops?.slot(request);
    const mark = stops?.noPlace(request)
      ? t('stops.noPlace')
      : stops?.notYet(request)
        ? t('stops.notYet')
        : undefined;
    const body = (
      <>
        <span className={classes.top}>
          <span className={classes.customer}>{request.customer.name}</span>
          {toCollectShown(request) !== undefined && (
            <span className={classes.amount}>{collectWords(toCollectShown(request))}</span>
          )}
        </span>
        {address !== '' && <span className={classes.address}>{address}</span>}
        <span className={classes.meta}>
          {unsent.includes(request.id) && <NoteMark kind="unsent" />}
          {request.state === 'waiting' && (
            <>
              {late && <NoteMark kind="late" />}
              {isUrgent(request) && <NoteMark kind="urgent" />}
              {changed(request) && <NoteMark kind="changed" />}
            </>
          )}
          {/* the dot ends the number's piece: where the day takes the next line, it never starts it */}
          <span className={classes.number}>
            {request.number}
            {(dated || mark !== undefined) && ' ·'}
          </span>
          {dated && (
            <span>
              {t('myDeliveries.sinceShort', {
                date: shownDay(request.day, i18n.language as Language),
              })}
            </span>
          )}
          {mark !== undefined && <span>{mark}</span>}
        </span>
        {request.state === 'cancelled' && request.cancelReason !== undefined && (
          <span className={classes.why}>
            {t('orders.cancelledWhy', { reason: request.cancelReason })}
          </span>
        )}
      </>
    );
    const link = (
      <Link
        key={request.id}
        to={deliveryPath(request, true)}
        className={classes.row}
        data-late={late}
        data-testid="driver-card"
        data-stop={slot ? '' : undefined}
        data-note={stops ? request.id : undefined}
        onClick={phone ? undefined : plainPress(() => quick.open(request.id))}
      >
        {slot ? (
          <>
            <StopNumber n={slot.n} />
            <span className={classes.body}>{body}</span>
          </>
        ) : (
          body
        )}
      </Link>
    );
    if (!first || request.state !== 'waiting') return link;
    // on its way: who to call and where to go, under the row and outside its link
    if (statusOf(FLOW_KINDS, words.flow, 'request', request) === 'left') {
      return (
        <div key={request.id} className={classes.going}>
          {link}
          <div className={classes.calls}>
            <FilledCustomer page={page} customer={request.customer}>
              {(customer) => <CallAndMap customer={customer} />}
            </FilledCustomer>
          </div>
        </div>
      );
    }
    return (
      <TickedRow
        key={request.id}
        number={request.number}
        checked={take.ticked.has(request.id)}
        disabled={take.going}
        onChange={(on) => take.tick(request.id, on)}
      >
        {link}
      </TickedRow>
    );
  };

  const filtered = filter.day !== '' || filter.urgent;
  /** A group's card: its name (the late one in the danger's ink) and how many notes it holds, then its rows. `of` is
   * the one day the group holds, where it has a round's line. */
  const group = ({ key, title, rows, of, dated = false }: Group) => (
    <DriverGroup
      key={key}
      title={title}
      count={t('orders.notesOf', { n: rows.length })}
      late={key === 'late'}
      line={
        stops &&
        of !== undefined && (
          <RoundLine
            page={page}
            stops={stops}
            driver={rows[0].driver}
            day={of}
            notes={all.filter((one) => one.day === of)}
            drawn={rows}
            whole={made.whole}
          />
        )
      }
    >
      {rows.map((one) => card(one, dated))}
    </DriverGroup>
  );

  const groupWords = {
    late: t('orders.late'),
    today: t('orders.dayToday'),
    tomorrow: t('orders.dayTomorrow'),
    later: t('myDeliveries.later'),
  };
  const kept = (tab: string, narrowed: DriverFilter) =>
    rowsOf(tab).filter((one) => passes(one, narrowed, day));
  const panel = (tab: string) => {
    const rows = isWaitingTab(tab) ? kept(tab, filter) : rowsOf(tab);
    const dayGroups = (held: DeliveryRequest[], prefix = '') =>
      [...new Set(held.map((one) => one.day))].map((one) => ({
        key: `${prefix}${one}`,
        title: namedDay(t, one, day, i18n.language as Language),
        rows: held.filter((row) => row.day === one),
      }));
    const groups: Group[] = isWaitingTab(tab)
      ? WAITING_GROUPS.flatMap((group): Group[] => {
          // The urgent first in a group, the rest as the tab holds them (by day, then number): a stable sort.
          const held = rows
            .filter((one) => groupOf(one, day) === group)
            .sort((a, b) => Number(isUrgent(b)) - Number(isUrgent(a)));
          // With a round, its order; the late stay as the line above left them.
          const sorted = stops ? stops.sort(held) : held;
          // A round is one day's: with one, "later" is a group for each day.
          if (stops && group === 'later') {
            return dayGroups(sorted, 'later-').map((one) => ({ ...one, of: one.rows[0].day }));
          }
          return [
            {
              key: group,
              title: groupWords[group],
              rows: sorted,
              of: group === 'late' ? undefined : sorted[0]?.day,
              dated: group === 'late' || group === 'later',
            },
          ];
        })
      : dayGroups(rows);
    // Where they have no tab, the cancelled of the last seven days are the last card under "delivered".
    const cancelled = first && tab === 'delivered' ? rowsOf('cancelled') : [];
    if (cancelled.length > 0) {
      groups.push({
        key: 'cancelled',
        title: t('myDeliveries.tabNot'),
        rows: cancelled,
        dated: true,
      });
    }
    return (
      <Stack gap="md">
        {isWaitingTab(tab) &&
          told.map((one) => (
            <ToldNote
              key={one.id}
              note={one}
              to={deliveryPath(one, true)}
              onClick={phone ? undefined : plainPress(() => quick.open(one.id))}
            />
          ))}
        {/* Nothing to narrow, no filter: it stays while one is set, so it can be taken off. */}
        {isWaitingTab(tab) && (rowsOf(tab).length > 0 || filtered) && (
          <DriverFilterBar
            filter={filter}
            urgent={filter.urgent || rowsOf(tab).some(isUrgent)}
            onChange={setFilter}
          />
        )}
        {groups.filter(({ rows: held }) => held.length > 0).map(group)}
        {/* Until every day is read the list may be missing a request made long ago: no "none" before. */}
        {rows.length === 0 &&
          cancelled.length === 0 &&
          made.whole &&
          // Rows the filter alone leaves out: said as nothing matching, with the way out of the filter.
          (rowsOf(tab).length > 0 ? (
            <PageState
              state="empty"
              title={t('notesBar.noMatch')}
              add={
                <ActionButton meaning="other" onClick={() => setFilter(NO_FILTER)}>
                  {t('staff.filtersClear')}
                </ActionButton>
              }
            />
          ) : (
            <PageState state="empty" title={t('myDeliveries.tabEmpty')} />
          ))}
      </Stack>
    );
  };

  const takeAct =
    statusAct(words.flow, 'request', 'left', i18n.language as Language) ??
    t('orders.nextTo', { status: label('left') });
  /** The ticked of what is drawn, taken; where none is left to take, the notes on their way are shown. */
  async function takeTicked() {
    const drawn = kept(open, filter);
    const all = drawn.filter(({ id }) => take.ticked.has(id)).length === rowsOf(open).length;
    if ((await take.take(drawn)) && all && here.current) {
      setParams(paramsOf(filter, 'left'), { replace: true });
    }
  }

  return (
    <Stack gap="md" className={classes.page} ref={pageBox}>
      <PageHeader title={t('nav.myDeliveries')} />
      {first && (
        // there before anything is said in it, so that what comes is read out
        <VisuallyHidden aria-live="polite">
          {take.last && take.last.went > 0
            ? t(take.last.went === 1 ? 'myDeliveries.takenOne' : 'myDeliveries.taken', {
                act: takeAct,
                count: take.last.went,
              })
            : ''}
        </VisuallyHidden>
      )}
      <CopyFailed failed={copies.checkFailed} />
      <Loaded status={copies.status} onRetry={copies.reload}>
        <PageTabs
          tally
          tabs={keys.map((tab) => ({
            value: tab,
            label: label(tab),
            // Only the open tab's rows are worked out.
            panel: tab === open ? panel(tab) : null,
            ...(made.whole ? { count: rowsOf(tab).length } : {}),
          }))}
          value={open}
          onChange={(next) => setParams(paramsOf(filter, next), { replace: true })}
        />
        <MadeDays {...made.line} />
        {taking && (
          <TakeFoot
            act={takeAct}
            count={kept(open, filter).filter(({ id }) => take.ticked.has(id)).length}
            colour={statusActColour(words.flow, 'request', 'left')}
            icon={statusIcon(words.flow, 'request', 'left')}
            going={take.going}
            problems={take.problems}
            onPress={() => void takeTicked()}
          />
        )}
      </Loaded>
      {quick.sheet}
    </Stack>
  );
}
