import { arranged, type Language, pointOf, type RoundDay } from '@credo/shared';
import { Box, Stack, Text, UnstyledButton } from '@mantine/core';
import { IconArrowsSort, IconChevronDown } from '@tabler/icons-react';
import { type FunctionComponent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router';
import { useCodesNow } from '../../codeNow';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ButtonPopover } from '../../components/atoms/ButtonPopover';
import { Caption } from '../../components/atoms/Caption';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageFoot } from '../../components/organisms/PageFoot';
import {
  type PickerChoice,
  PickerChoices,
  PickerSheet,
} from '../../components/organisms/PickerSheet';
import { together, useCopy, useMadeDays } from '../../copies';
import { namedDay, timeOn } from '../../day';
import { TYPE, WIDTHS } from '../../design-system/tokens';
import { failedWords } from '../../failedWords';
import { useIconSizes } from '../../iconSizes';
import type { PageProps } from '../../page';
import { DAY_KEY, DRIVER_KEY } from '../../parts/DayDeliveries';
import { CopyFailed } from '../../parts/CopyAge';
import { MadeDays } from '../../parts/MadeDays';
import { PageShell } from '../../parts/PageShell';
import { SortStops } from '../../parts/SortStops';
import {
  dayView,
  draftKey,
  placedIds,
  readDrafts,
  type RoundDraft,
  sameStops,
} from '../../roundDraft';
import { byDriverThenNumber } from '../../sees';
import { usePhone } from '../../usePhone';
import { useSave } from '../../useSave';
import { deliveriesBack } from './DeliveriesPage';
import classes from './DeliverySortPage.module.css';

/** One of the page's two choices: open, a radio list on the page; made, a box that opens the same list. */
function Choice({
  title,
  choices,
  chosen,
  words,
  onPick,
}: {
  title: string;
  choices: PickerChoice[];
  chosen: string | undefined;
  /** What the box says, once made. */
  words: string;
  onPick: (value: string) => void;
}) {
  const phone = usePhone();
  const icons = useIconSizes();
  const [open, setOpen] = useState(false);
  if (chosen === undefined) {
    return (
      <Box className={classes.slot}>
        <Stack gap="xs" w="100%">
          <Text component="h3" m={0} {...TYPE.groupLabel}>
            {title}
          </Text>
          <PickerChoices label={title} choices={choices} chosen="" onPick={onPick} />
        </Stack>
      </Box>
    );
  }
  const box = (expanded: boolean) => (
    <UnstyledButton
      className={classes.box}
      aria-label={`${title}: ${words}`}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      onClick={phone ? () => setOpen(true) : undefined}
    >
      <span>{words}</span>
      <IconChevronDown size={icons.button} aria-hidden />
    </UnstyledButton>
  );
  return (
    <Box className={classes.slot}>
      {phone ? (
        <>
          {box(open)}
          <PickerSheet
            opened={open}
            onClose={() => setOpen(false)}
            title={title}
            choices={choices}
            chosen={chosen}
            onPick={(value) => {
              setOpen(false);
              onPick(value);
            }}
          />
        </>
      ) : (
        <ButtonPopover button={box} wide="choices">
          {(close) => (
            <div className={classes.choices}>
              <PickerChoices
                label={title}
                choices={choices}
                chosen={chosen}
                onPick={(value) => {
                  close();
                  onPick(value);
                }}
              />
            </div>
          )}
        </ButtonPopover>
      )}
    </Box>
  );
}

/** The sort mode (`/deliveries/sort?driver=&day=`, `sortAddress`): a driver, then a day, then that driver's stops put
 * in order. Nothing is stored until "Lưu"; what was changed and not saved is kept on the device by driver and day. A
 * company with no shop's place has no order to sort. */
export const DeliverySortPage: FunctionComponent<PageProps> = (page) => {
  if (!page.shop) return <Navigate to="/deliveries" replace />;
  return <Sort {...page} />;
};

function Sort(page: PageProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const icons = useIconSizes();
  const today = page.today();
  const [params, setParams] = useSearchParams();
  const codes = useCodesNow(page, ['staff']);
  // The days read for today hold every note from today on.
  const made = useMadeDays('deliveries', today, page, today);
  const rounds = useCopy('rounds', page, { every: true });
  const write = useSave<undefined>(page);
  /** The driver's day the last save was for: what it left is said over that day alone. */
  const [savedFor, setSavedFor] = useState<string>();
  // A reload draws the orders the device keeps, unchecked where they are under a minute old: they are checked once, so
  // that another's save is said.
  const [opened] = useState(() => Date.now());
  const checked = useRef(false);
  useEffect(() => {
    if (checked.current || rounds.checking || rounds.checkedAt === null) return;
    if (rounds.checkedAt >= opened) return;
    checked.current = true;
    rounds.refresh();
  }, [opened, rounds]);
  const [drafts, setDrafts] = useState(() => readDrafts(page.lists?.read('roundDrafts')));
  /** What each act took the place of, a driver's day each, for "Hoàn tác". */
  const [history, setHistory] = useState<Record<string, (RoundDraft | undefined)[]>>({});
  /** The driver's day saved last, said until the next act. */
  const [saved, setSaved] = useState<string>();

  const waiting = made.docs
    .map(({ record }) => record)
    .filter((note) => note.state === 'waiting' && note.day >= today)
    .sort(byDriverThenNumber(codes));
  const ready = made.status === 'ready' && made.whole && rounds.status === 'ready';
  const orderOf = (driver: string, day: string): RoundDay | undefined =>
    rounds.data?.records
      .find(({ record }) => record.id === driver)
      ?.record.days.find((one) => one.day === day);
  /** Every note of one driver and day, whatever its state. */
  const notesOf = (driver: string, day: string) =>
    made.docs
      .map(({ record }) => record)
      .filter((note) => note.driver.id === driver && note.day === day);
  /** The waiting stops the saved order numbers. */
  const savedStops = (driver: string, day: string) => {
    const order = orderOf(driver, day);
    return placedIds(dayView(notesOf(driver, day), order, order?.stops ?? []));
  };

  // Kept on the device as they stand in the page.
  useEffect(() => {
    page.lists?.write('roundDrafts', drafts);
  }, [page.lists, drafts]);
  const without = (held: Record<string, RoundDraft>, key: string) =>
    Object.fromEntries(Object.entries(held).filter(([other]) => other !== key));

  // A draft equal to the saved order is none, and so is one of a day with nothing left to sort.
  const none = ready
    ? Object.keys(drafts).filter((key) => {
        const [driver, day] = key.split('/') as [string, string];
        if (day < today) return true;
        const order = orderOf(driver, day);
        const view = dayView(notesOf(driver, day), order, drafts[key].stops);
        return sameStops(placedIds(view), savedStops(driver, day));
      })
    : [];
  if (none.length > 0) setDrafts((held) => none.reduce(without, held));

  const drivers = [...new Map(waiting.map(({ driver }) => [driver.id, driver])).values()];
  const daysOf = (id: string) =>
    [...new Set(waiting.filter((note) => note.driver.id === id).map((note) => note.day))].sort();
  const askedDriver = params.get(DRIVER_KEY);
  const driver =
    drivers.find(({ id }) => id === askedDriver) ?? (drivers.length === 1 ? drivers[0] : undefined);
  const days = driver ? daysOf(driver.id) : [];
  const askedDay = params.get(DAY_KEY);
  const day = days.find((one) => one === askedDay) ?? (days.length === 1 ? days[0] : undefined);

  // A choice of one is taken by itself, and written as chosen.
  const takenDriver = ready && driver !== undefined && driver.id !== askedDriver;
  const takenDay = ready && day !== undefined && day !== askedDay;
  useEffect(() => {
    if (!takenDriver && !takenDay) return;
    setParams(
      (before) => {
        const after = new URLSearchParams(before);
        after.set(DRIVER_KEY, driver!.id);
        if (day !== undefined) after.set(DAY_KEY, day);
        return after;
      },
      { replace: true },
    );
  }, [takenDriver, takenDay, driver, day, setParams]);

  const choose = (key: string, value: string) => {
    setSaved(undefined);
    setParams(
      (before) => {
        const after = new URLSearchParams(before);
        after.set(key, value);
        // Another driver keeps the day only where they have notes on it.
        if (key === DRIVER_KEY && !daysOf(value).includes(after.get(DAY_KEY) ?? '')) {
          after.delete(DAY_KEY);
        }
        return after;
      },
      { replace: true },
    );
  };

  const marked = (...words: (string | false)[]) => words.filter(Boolean).join(' · ');
  const unsaved = Object.keys(drafts).filter((key) => !none.includes(key));
  const driverChoices = drivers.map(({ id, name }) => ({
    value: id,
    label: marked(
      name,
      daysOf(id).some((one) => unsaved.includes(draftKey(id, one))) && t('stops.unsaved'),
    ),
    count: waiting.filter((note) => note.driver.id === id).length,
  }));
  const dayChoices = driver
    ? days.map((one) => ({
        value: one,
        label: marked(
          namedDay(t, one, today, language),
          !orderOf(driver.id, one) && t('stops.notYet'),
          unsaved.includes(draftKey(driver.id, one)) && t('stops.unsaved'),
        ),
        count: waiting.filter((note) => note.driver.id === driver.id && note.day === one).length,
      }))
    : [];

  const back = { href: deliveriesBack(page.lists, day ?? today), children: t('nav.deliveries') };

  let body = null;
  if (ready && drivers.length === 0) {
    body = <FormMessage kind="info">{t('stops.nobody')}</FormMessage>;
  } else if (ready) {
    let stops = null;
    if (driver && day !== undefined) {
      const key = draftKey(driver.id, day);
      const order = orderOf(driver.id, day);
      const notes = notesOf(driver.id, day);
      const draft = none.includes(key) ? undefined : drafts[key];
      const view = dayView(notes, order, draft?.stops ?? order?.stops ?? []);
      const past = history[key] ?? [];
      const at = order?.at ?? null;
      const outcome = savedFor === key ? write.outcome : null;
      // Somebody else saved since this draft was begun.
      const stale = (draft !== undefined && draft.seen !== at) || outcome?.kind === 'conflict';
      const pointed = [...view.placed, ...view.unplaced].some(
        (note) => pointOf(note.customer.extra) !== undefined,
      );

      /** An act done: what it took the place of is remembered. */
      const act = (next: RoundDraft | undefined) => {
        write.clear();
        setSaved(undefined);
        setHistory((held) => ({ ...held, [key]: [...(held[key] ?? []), draft] }));
        setDrafts((held) => (next ? { ...held, [key]: next } : without(held, key)));
      };
      const sortedAs = (next: string[]) => {
        if (sameStops(next, placedIds(view))) return;
        act(
          sameStops(next, savedStops(driver.id, day))
            ? undefined
            : { stops: next, seen: draft ? draft.seen : at },
        );
      };
      const undo = () => {
        write.clear();
        const before = past.at(-1);
        setHistory((held) => ({ ...held, [key]: past.slice(0, -1) }));
        setDrafts((held) => (before ? { ...held, [key]: before } : without(held, key)));
      };
      const reload = async () => {
        // A check that brought no answer leaves the draft and the warning, to be pressed again.
        if ((await rounds.check()).isError) return;
        act(undefined);
      };
      const save = async () => {
        const stops = placedIds(view);
        setSavedFor(key);
        const done = await write.run(() =>
          page.api.orderRound(day, { driver: driver.id, stops, seen: at }),
        );
        if (!done) return;
        // Written to the device here too: the page may have been left while the call ran.
        const held = readDrafts(page.lists?.read('roundDrafts'));
        page.lists?.write('roundDrafts', without(held, key));
        setDrafts((now) => without(now, key));
        setHistory((held) => ({ ...held, [key]: [] }));
        setSaved(key);
      };
      const auto = () =>
        sortedAs(
          dayView(notes, order, arranged(notes, page.shop!, order?.stops)).placed.map(
            ({ id }) => id,
          ),
        );

      const problem = stale ? (
        <FormMessage
          kind="warning"
          act={
            <ActionButton meaning="other" onClick={() => void reload()}>
              {t('person.conflictReload')}
            </ActionButton>
          }
        >
          {t('stops.changed')}
        </FormMessage>
      ) : outcome ? (
        <FormMessage kind="error">
          {outcome.kind === 'forbidden'
            ? t('stops.forbidden')
            : failedWords(t, t('stops.failed'), write.detail)}
        </FormMessage>
      ) : saved === key && !draft ? (
        <FormMessage kind="saved">{t('settings.savedMark')}</FormMessage>
      ) : null;

      stops = (
        <>
          {pointed ? (
            <ActionButton
              meaning={order || draft ? 'other' : 'main'}
              icon={<IconArrowsSort size={icons.button} aria-hidden />}
              disabled={write.busy}
              onClick={auto}
              wide
            >
              {t('stops.auto')}
            </ActionButton>
          ) : (
            <Caption>{t('stops.nothingToArrange')}</Caption>
          )}
          {(order || view.front > 0) && (
            <Stack gap={0}>
              {order && (
                <Caption>
                  {t(order.hand ? 'stops.byHandAt' : 'stops.arrangedAt', {
                    time: timeOn(order.at, day, language),
                    name: order.by.name,
                  })}
                </Caption>
              )}
              {view.front > 0 && (
                <Caption>
                  {t(view.front === 1 ? 'stops.deliveredAheadOne' : 'stops.deliveredAhead', {
                    n: view.front,
                  })}
                </Caption>
              )}
            </Stack>
          )}
          <SortStops key={key} view={view} busy={write.busy} onOrder={sortedAs} />
          <PageFoot
            pinned
            // "Hoàn tác" takes back a step at each press, and is meant again and again
            unheld
            message={problem}
            main={
              <ActionButton
                meaning={order || draft ? 'main' : 'other'}
                busy={write.busy}
                disabled={!draft}
                onClick={() => void save()}
              >
                {t('parts.save')}
              </ActionButton>
            }
            quiet={
              (draft || past.length > 0) && (
                <ActionButton meaning="quiet" disabled={write.busy} onClick={undo}>
                  {t('stops.undo')}
                </ActionButton>
              )
            }
          />
        </>
      );
    }
    body = (
      <Stack gap="md" maw={WIDTHS.column}>
        <div className={classes.boxes}>
          <Choice
            title={t('stops.chooseDriver')}
            choices={driverChoices}
            chosen={driver?.id}
            words={driver?.name ?? ''}
            onPick={(value) => choose(DRIVER_KEY, value)}
          />
          {driver && (
            <Choice
              title={t('stops.chooseDay')}
              choices={dayChoices}
              chosen={day}
              words={day === undefined ? '' : namedDay(t, day, today, language)}
              onPick={(value) => choose(DAY_KEY, value)}
            />
          )}
        </div>
        {stops}
      </Stack>
    );
  }

  return (
    <PageShell
      title={t('stops.sort')}
      back={back}
      status={together(made.status, rounds.status)}
      onRetry={() => {
        made.retry();
        rounds.reload();
      }}
    >
      <Stack gap="md">
        <MadeDays {...made.line} />
        <CopyFailed failed={rounds.checkFailed || made.checkFailed} />
        {body}
      </Stack>
    </PageShell>
  );
}
