import {
  can,
  DAY_CLOSED,
  type DeliveryDoc,
  type DeliveryRequest,
  type Language,
} from '@credo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Placeholder } from '../components/atoms/Placeholder';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { PickerChoices } from '../components/organisms/PickerSheet';
import { putDelivery } from '../copies';
import { shownDay } from '../day';
import { Loaded } from '../frame/Loaded';
import type { PageProps } from '../page';
import type { usePresses } from '../presses';
import { draftKey, toSort } from '../roundDraft';
import { useDrivers } from '../sees';
import { useSave } from '../useSave';
import { useOpenedOn } from '../useOpenedOn';
import { sortAddress } from './DayDeliveries';
import { StepSays } from './StepSays';

/** The notes a driver's whole day names: theirs that still wait, set off or not, whatever a filter shows. */
export const waitingOf = (notes: readonly DeliveryRequest[], driver: string) =>
  notes.filter((note) => note.driver.id === driver && note.state === 'waiting').map(({ id }) => id);

/** Whether this person may change a delivery's driver: whoever may give, where the company changes drivers. */
export function useMayChangeDriver(page: PageProps, presses: ReturnType<typeof usePresses>) {
  return (
    page.changesDriver === true &&
    can(page.user, 'orders.canView') &&
    presses.may({ press: 'send' })
  );
}

/** What the last press of a change of driver was refused for, inside its window. */
function Refused({
  save,
  onTheirs,
}: {
  save: ReturnType<typeof useSave<DeliveryDoc>>;
  onTheirs?: (current: DeliveryDoc) => void;
}) {
  const { t } = useTranslation();
  return save.detail === DAY_CLOSED ? (
    <FormMessage kind="error">{t('driverChange.closed')}</FormMessage>
  ) : (
    <StepSays
      save={save}
      failed={t('driverChange.failed')}
      forbidden={t('driverChange.forbidden')}
      {...(onTheirs ? { onTheirs } : {})}
    />
  );
}

/** The window that picks the new driver, every driver but the one of now; nothing is written at a pick. */
function DriverWindow({
  page,
  title,
  subject,
  now,
  picked,
  onPick,
  none,
  busy,
  onSave,
  onClose,
  children,
}: {
  page: PageProps;
  title: string;
  subject: string;
  /** The driver of now, left out of the choices. */
  now: string;
  picked: string;
  onPick: (id: string) => void;
  /** Nothing is left to move: said in place of the choices and of what the last press was refused for. */
  none?: string | undefined;
  busy: boolean;
  onSave: (to: { id: string; name: string }) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const loaded = useDrivers(page);
  const offered = loaded.drivers.filter(({ id }) => id !== now);
  const to = offered.find(({ id }) => id === picked);
  const offers = none === undefined && loaded.status === 'ready' && offered.length > 0;
  return (
    <Dialog
      opened
      sheet
      quiet
      onClose={onClose}
      title={title}
      subject={subject}
      {...(offers
        ? {
            acts: {
              main: {
                label: t('parts.save'),
                // disabled until one is picked
                onClick: () => onSave(to!),
                busy,
                disabled: !to,
              },
              others: [{ label: t('parts.cancel'), onClick: onClose }],
            },
          }
        : {})}
    >
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        {offers ? (
          <PickerChoices
            label={t('driverChange.choices')}
            choices={offered.map(({ id, name }) => ({ value: id, label: name }))}
            chosen={picked}
            onPick={onPick}
          />
        ) : (
          <>
            <Placeholder>{none ?? t('driverChange.nobody')}</Placeholder>
            <ActionButton meaning="other" onClick={onClose}>
              {t('parts.cancel')}
            </ActionButton>
          </>
        )}
      </Loaded>
      {none === undefined && children}
    </Dialog>
  );
}

/**
 * The change of a waiting delivery's driver, on its own page, for whoever may (`useMayChangeDriver`): `ask` opens the
 * window (none where it may not be pressed), `window` is the window while it is open and `says` what the page says once
 * the driver changed. `presses` gives the page as a press takes it, so that a refusal reads the company's lists again.
 * `onTheirs` shows their newer delivery.
 */
export function useDriverChange(
  page: PageProps,
  presses: ReturnType<typeof usePresses>,
  doc: DeliveryDoc | null,
  onTheirs: (current: DeliveryDoc) => void,
) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const changing = useSave<DeliveryDoc>(presses.page);
  const may = useMayChangeDriver(page, presses) && doc?.record.state === 'waiting';
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState('');
  const [changed, setChanged] = useState<{ name: string; v: string } | null>(null);
  // said of the note as that change left it alone: any later act on it saves a new version
  const changedTo = changed && changed.v === doc?.v ? changed.name : null;
  const read = ({ v, record }: DeliveryDoc) => ({ v, values: { driver: record.driver.id } });
  const opened = useOpenedOn(open && doc ? read(doc) : null, picked === '' ? [] : ['driver']);
  const show = (next: boolean) => {
    setPicked('');
    changing.clear();
    setOpen(next);
  };
  const change = async ({ record }: DeliveryDoc, driverId: string) => {
    setChanged(null);
    const result = await changing.run(() =>
      page.api.changeDriver(record.id, { version: opened.v, driverId }),
    );
    if (result) {
      putDelivery(client, result.doc);
      setChanged({ name: result.doc.record.driver.name, v: result.doc.v });
      show(false);
    }
  };
  return {
    ask: may ? () => show(true) : undefined,
    window: open && may && doc !== null && (
      <DriverWindow
        page={page}
        title={t('driverChange.change')}
        subject={`${doc.record.number} · ${doc.record.driver.name}`}
        now={doc.record.driver.id}
        picked={picked}
        onPick={(id) => {
          changing.clear();
          setPicked(id);
        }}
        busy={changing.busy}
        onSave={({ id }) => void change(doc, id)}
        onClose={() => show(false)}
      >
        <Refused
          save={changing}
          onTheirs={(current) => {
            opened.shown(read(current));
            onTheirs(current);
          }}
        />
      </DriverWindow>
    ),
    says: changedTo !== null && (
      <FormMessage kind="success">{t('driverChange.done', { name: changedTo })}</FormMessage>
    ),
    clear: changing.clear,
  };
}

/**
 * The change of a driver's whole day, on the office's day: `ask` opens the window for that driver, `says` is what
 * moved, with the way to sort the new driver's day where it has something to sort. The notes named are those waiting as the press is made.
 */
export function useDriverDayChange(
  page: PageProps,
  acting: PageProps,
  {
    day,
    notes: rows,
    sorts,
  }: {
    day: string;
    /** Every note read of the day. */
    notes: readonly DeliveryRequest[];
    /** Whether the reader may sort, where the shop has its place. */
    sorts: boolean;
  },
) {
  const { t, i18n } = useTranslation();
  const changing = useSave<DeliveryDoc>(acting);
  const [from, setFrom] = useState<{ id: string; name: string } | null>(null);
  const [picked, setPicked] = useState('');
  const [done, setDone] = useState<{
    day: string;
    to: { id: string; name: string };
    moved: number;
    leftOut: number;
  } | null>(null);
  const show = (next: { id: string; name: string } | null) => {
    setPicked('');
    changing.clear();
    if (next) setDone(null);
    setFrom(next);
  };
  const change = async (driver: string, to: { id: string; name: string }) => {
    const notes = waitingOf(rows, driver);
    const result = await changing.run(async () => ({
      kind: 'moved' as const,
      ...(await page.api.changeDayDriver(day, { driver, to: to.id, notes })),
    }));
    if (result) {
      const moved = result.moved.length;
      setDone({ day, to, moved, leftOut: notes.length - moved });
      show(null);
    }
  };
  const count = from ? waitingOf(rows, from.id).length : 0;
  const said = (one: NonNullable<typeof done>) =>
    [
      one.moved > 0 &&
        t(one.moved === 1 ? 'driverChange.movedOne' : 'driverChange.moved', {
          count: one.moved,
          name: one.to.name,
        }),
      one.leftOut > 0 &&
        t(one.leftOut === 1 ? 'driverChange.leftOutOne' : 'driverChange.leftOut', {
          count: one.leftOut,
        }),
    ]
      .filter(Boolean)
      .join(' ');
  return {
    ask: show,
    window: from !== null && (
      <DriverWindow
        page={page}
        title={t('driverChange.day')}
        subject={
          count === 0
            ? `${from.name} · ${shownDay(day, i18n.language as Language)}`
            : t(count === 1 ? 'driverChange.lineOne' : 'driverChange.line', {
                name: from.name,
                day: shownDay(day, i18n.language as Language),
                count,
              })
        }
        now={from.id}
        picked={picked}
        onPick={(id) => {
          changing.clear();
          setPicked(id);
        }}
        none={count === 0 ? t('driverChange.gone', { name: from.name }) : undefined}
        busy={changing.busy}
        onSave={(to) => void change(from.id, to)}
        onClose={() => show(null)}
      >
        <Refused save={changing} />
      </DriverWindow>
    ),
    says: done !== null && done.day === day && (
      <FormMessage
        kind={done.moved > 0 ? 'success' : 'warning'}
        act={
          sorts && done.moved > 0 && toSort(rows, page.today()).has(draftKey(done.to.id, day)) ? (
            <ActionButton meaning="other" to={sortAddress(done.to.id, day)}>
              {t('stops.sort')}
            </ActionButton>
          ) : undefined
        }
      >
        {said(done)}
      </FormMessage>
    ),
  };
}
