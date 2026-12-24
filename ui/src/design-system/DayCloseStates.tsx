import { type DeliveryRequest, gapOf, toCollectOf } from '@credo/shared';
import { Stack } from '@mantine/core';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { FormMessage } from '../components/molecules/FormMessage';
import { PageHeader } from '../components/organisms/PageHeader';
import { shownDay } from '../day';
import { MOST_DAYS } from '../copies';
import { useCollectWords } from '../number';
import {
  ClosedBox,
  DayBar,
  DayConfirm,
  DayLayout,
  DayPress,
  MoneyCard,
  NoteCard,
} from '../parts/DayClose';
import { deliveriesAddress, deliveryPath } from '../parts/DayDeliveries';
import { DaysBox } from '../parts/DaysBox';
import { NotesCard } from '../parts/NotesCard';
import { PageShell } from '../parts/PageShell';
import { useMatches } from '../useMatches';
import { usePhone } from '../usePhone';
import { InPlace } from './InPlace';
import { DAY, noteOf } from './noteSample';
import { useLanguage, SAMPLES, NOTHING } from './samples';
import { WIDE_QUERY } from './tokens';

/** The day's three notes: two delivered and one waiting. */
function useNotes(): DeliveryRequest[] {
  const language = useLanguage();
  const shop = SAMPLES[language].shop;
  return [
    noteOf(language, { state: 'delivered' }),
    noteOf(language, {
      id: 'r2',
      number: 'GH-261216-002',
      order: { id: 'order-2', day: DAY, number: 'DH-261216-002', urgent: true },
      customer: { walkIn: true, name: shop, extra: {} },
    }),
    noteOf(language, { id: 'r3', number: 'GH-261216-003', state: 'delivered' }),
  ];
}

/** The day's drivers as the delivery notes page draws them: the title, the day in its box and a card a driver (`NotesCard`), the second driver's day closed. */
function Drivers() {
  const { t, i18n } = useTranslation();
  const language = useLanguage();
  const [days, setDays] = useState({ day: DAY, to: DAY });
  const wide = useMatches(null, WIDE_QUERY);
  const people = SAMPLES[language].people;
  const notes = useNotes();
  const cards = [
    { driver: { id: 'd1', name: people[1].name }, mine: notes.slice(0, 2), closed: false },
    { driver: { id: 'd2', name: people[2].name }, mine: notes.slice(2), closed: true },
  ];
  return (
    <Stack p="md" gap="lg">
      <PageHeader title={t('nav.deliveries')} />
      <DaysBox
        label={t('orders.sendDay')}
        day={days.day}
        to={days.to}
        most={MOST_DAYS}
        onChange={setDays}
        w="100%"
        maw={280}
      />
      {cards.map(({ driver, mine, closed }) => {
        const delivered = mine.filter((note) => note.state === 'delivered');
        const toCollect = delivered.reduce((sum, note) => sum + toCollectOf(note)!, 0);
        return (
          <NotesCard
            key={driver.id}
            driver={driver}
            notes={mine}
            day={DAY}
            today={DAY}
            whole
            wide={wide}
            collects
            toCollect={toCollect}
            delivered={delivered.length}
            closed={
              closed
                ? {
                    id: driver.id,
                    day: DAY,
                    driver: { ...driver, code: 'EMP-0007' },
                    requests: [],
                    toCollect,
                    handedIn: toCollect,
                    difference: 0,
                    closedBy: { id: null, code: null, name: people[0].name },
                    closedAt: Date.parse(`${DAY}T17:30:00`),
                  }
                : undefined
            }
            language={i18n.language as 'vi' | 'en'}
            cells={['customer', 'address', 'order', 'total', 'state']}
            word={() => undefined}
            colour={() => undefined}
            icon={() => undefined}
            onQuick={NOTHING}
          />
        );
      })}
    </Stack>
  );
}

/** One driver's day as the app draws it (`DriverDayPage`), from `DayClose`: the money card with the gap under the cash, the delivered and the waiting each a card, the close at the foot on a phone and under the card from 768, and its confirm window; `asked` draws the window open. */
function OneDay({ closed, asked }: { closed?: boolean; asked?: boolean }) {
  const { t, i18n } = useTranslation();
  const language = useLanguage();
  const phone = usePhone();
  const collectWords = useCollectWords();
  const notes = useNotes();
  const delivered = notes.filter((note) => note.state === 'delivered');
  const waiting = notes.filter((note) => note.state === 'waiting');
  const toCollect = delivered.reduce((sum, note) => sum + toCollectOf(note)!, 0);
  const [cash, setCash] = useState<number | ''>(asked ? toCollect - 5000 : '');
  const [asking, setAsking] = useState(asked === true);
  const driver = SAMPLES[language].people[1].name;
  const day = t('orders.forDay', { day: shownDay(DAY, i18n.language as 'vi' | 'en') });
  const back = deliveriesAddress(DAY);
  const handedIn = closed ? toCollect : cash === '' ? undefined : cash;
  const gap = handedIn === undefined ? null : gapOf(toCollect, handedIn);
  const off = handedIn === undefined;
  const rows = (mine: DeliveryRequest[], right: (note: DeliveryRequest) => ReactNode) =>
    mine.map((note) => ({
      key: note.id,
      name: note.customer.name,
      number: note.number,
      to: deliveryPath(note),
      right: right(note),
    }));
  return (
    <Stack p="md">
      <PageShell
        title={t('reconcile.open')}
        subtitle={`${driver} · ${day}`}
        back={{ href: back, children: t('reconcile.back') }}
        card={{ words: `${driver} · ${day}`, parent: t('nav.short.deliveries') }}
        status="ready"
      >
        {closed && <FormMessage kind="success">{t('reconcile.closedNow')}</FormMessage>}
        <DayLayout
          side={
            <>
              {closed && (
                <ClosedBox
                  title={t('reconcile.closedTitle')}
                  text={t('reconcile.closedLine', {
                    name: t('reconcile.byRoot', { name: SAMPLES[language].people[0].name }),
                    time: '17:30',
                    day: shownDay(DAY, i18n.language as 'vi' | 'en'),
                  })}
                  recorded={t('reconcile.cashRecorded', { n: delivered.length })}
                />
              )}
              <MoneyCard
                count={delivered.length}
                toCollect={toCollect}
                cash={cash}
                onCash={setCash}
                readOnly={asking}
                closed={closed ? { handedIn: toCollect } : null}
                gap={gap}
              >
                {!closed && !phone && (
                  <DayPress
                    off={off}
                    onClose={() => setAsking(true)}
                    words={t('reconcile.close')}
                  />
                )}
              </MoneyCard>
            </>
          }
          main={
            <>
              <NoteCard
                title={t('reconcile.deliveredHead', { n: delivered.length })}
                aside={t('reconcile.collect')}
                rows={rows(delivered, (note) => collectWords(toCollectOf(note)))}
              />
              <NoteCard
                title={t(closed ? 'reconcile.undeliveredHead' : 'reconcile.waitingHead', {
                  n: waiting.length,
                })}
                line={t(closed ? 'reconcile.undeliveredLine' : 'reconcile.waitingLine')}
                rows={rows(waiting, (note) => (
                  <StatusBadge status={note.state} size="sm" />
                ))}
              />
            </>
          }
        />
        {phone && (
          <DayBar
            back={back}
            backLabel={t('reconcile.back')}
            onClose={closed ? null : () => setAsking(true)}
            off={off}
            words={t('reconcile.close')}
          />
        )}
        {!closed && handedIn !== undefined && (
          <DayConfirm
            opened={asking}
            onClose={() => setAsking(false)}
            title={t('reconcile.closeAsk', { name: driver })}
            toCollect={toCollect}
            handedIn={handedIn}
            waiting={waiting.length}
            busy={false}
            onConfirm={() => setAsking(false)}
          />
        )}
      </PageShell>
    </Stack>
  );
}

/** The day sheet's states: the day's drivers, one driver's day, its close asked and the day closed, then one driver's day and the closed one on a phone. */
export const DaySheetStates = [
  { name: 'The day’s drivers', node: <Drivers /> },
  { name: 'One driver’s day', node: <OneDay /> },
  {
    name: 'The close asked',
    node: (
      <InPlace>
        <OneDay asked />
      </InPlace>
    ),
  },
  { name: 'Closed', node: <OneDay closed /> },
  { name: 'One driver’s day on a phone', node: <OneDay />, phone: true as const },
  { name: 'Closed, on a phone', node: <OneDay closed />, phone: true as const },
];
