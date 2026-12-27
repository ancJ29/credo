import {
  arranged,
  type DeliveryRequest,
  type Language,
  numberOrder,
  pointOf,
  type RoundDay,
} from '@credo/shared';
import { Stack, VisuallyHidden } from '@mantine/core';
import { IconArrowsSort, IconChevronDown } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ButtonPopover } from '../components/atoms/ButtonPopover';
import { Caption } from '../components/atoms/Caption';
import { NoteMark } from '../components/atoms/NoteMark';
import { Dialog } from '../components/organisms/Dialog';
import { PickerChoices, PickerSheet } from '../components/organisms/PickerSheet';
import { namedDay } from '../day';
import { isLate, isUrgent } from '../deliveryMarks';
import { failedWords } from '../failedWords';
import { useIconSizes } from '../iconSizes';
import type { PageProps } from '../page';
import { usePhone } from '../usePhone';
import { useSave } from '../useSave';
import { addressOf } from './OrderParts';
import classes from './RoundWindow.module.css';

export type RoundWindowProps = {
  page: PageProps;
  driver: { id: string; name: string };
  day: string;
  /** Every note of that driver and day, whatever its state; never a tab's or a filter's. */
  notes: readonly DeliveryRequest[];
  /** The stored order it opens on, none where nobody arranged the day. */
  order: RoundDay | undefined;
  onClose: () => void;
};

/**
 * A driver's day put in an order by hand: each waiting stop with its number, a press on it choosing its place, one save.
 * The work is a draft of ids over the notes as they are now, so a note delivered meanwhile leaves it and one given
 * meanwhile joins the unplaced. The delivered stops the order it opened on holds stay in front, out of view: the numbers
 * drawn start after them, as they read once saved.
 */
export function RoundWindow({ page, driver, day, notes, order, onClose }: RoundWindowProps) {
  const { t, i18n } = useTranslation();
  const icons = useIconSizes();
  const phone = usePhone();
  const today = page.today();
  // What it opened on: a newer copy of the order never moves the draft.
  const [opened] = useState(order);
  const held = opened?.stops ?? [];
  // What the save says was seen: the time of the order opened on, and once a save was refused as changed by another,
  // that of the order which came instead, so a person who was told may save theirs.
  const openedAt = opened?.at ?? null;
  const [seen, setSeen] = useState(openedAt);
  const [refused, setRefused] = useState(false);
  if (refused && (order?.at ?? null) !== seen) {
    setSeen(order?.at ?? null);
    setRefused(false);
  }
  const [draft, setDraft] = useState<readonly string[]>(held);
  const [picking, setPicking] = useState<{ id: string; open: boolean }>();
  /** The stop last moved by a choice, and its number: the focus follows it and the live line says it. */
  const [moved, setMoved] = useState<{ id: string; n: number }>();
  const write = useSave<undefined>(page);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (moved) list.current?.querySelector<HTMLElement>(`[data-stop="${moved.id}"]`)?.focus();
  }, [moved]);

  const waiting = new Map(
    notes
      .filter((note) => note.state === 'waiting' && !isLate(note, today))
      .map((note) => [note.id, note]),
  );
  const kept = (ids: readonly string[]) => ids.filter((id) => waiting.has(id));
  const front = held.filter((id) =>
    notes.some((note) => note.id === id && note.state === 'delivered'),
  ).length;
  const placed = kept(draft);
  const lost = (note: DeliveryRequest) => pointOf(note.customer.extra) === undefined;
  const unplaced = [...waiting.values()]
    .filter((note) => !placed.includes(note.id))
    .sort((a, b) => Number(lost(a)) - Number(lost(b)) || numberOrder(a.number, b.number));
  const rows: { note: DeliveryRequest; n?: number }[] = [
    ...placed.map((id, index) => ({ note: waiting.get(id)!, n: front + index + 1 })),
    ...unplaced.map((note) => ({ note })),
  ];

  const namesakes = new Set<string>();
  const twice = new Set<string>();
  for (const { note } of rows) {
    const { name } = note.customer;
    if (namesakes.has(name)) twice.add(name);
    namesakes.add(name);
  }
  /** A stop as it is named: by its customer, and by its note's number too where the name stands on more rows than one. */
  const called = ({ number, customer }: DeliveryRequest) =>
    twice.has(customer.name) ? `${customer.name} · ${number}` : customer.name;

  /** The places a stop may take: those of the placed ones, and for an unplaced one the place after the last. */
  const choicesOf = (n: number | undefined) =>
    Array.from({ length: placed.length + (n === undefined ? 1 : 0) }, (_, index) => {
      const place = String(front + index + 1);
      const there = placed[index];
      return {
        value: place,
        label: there ? `${place} · ${called(waiting.get(there)!)}` : place,
      };
    });
  const put = (id: string, n: number) => {
    const others = placed.filter((other) => other !== id);
    others.splice(n - front - 1, 0, id);
    setDraft(others);
    setMoved({ id, n });
  };

  async function save() {
    // The numbers drawn are the ones stored already: there is nothing to write. Not so once another's order took
    // the place of the one opened on.
    const same =
      seen === openedAt &&
      placed.length === kept(held).length &&
      placed.every((id, index) => held[front + index] === id);
    if (same) return onClose();
    const done = await write.run(
      () => page.api.orderRound(day, { driver: driver.id, stops: placed, seen }),
      () => setRefused(true),
    );
    if (done) onClose();
  }

  const { outcome } = write;
  const problem =
    outcome === null
      ? undefined
      : outcome.kind === 'conflict'
        ? t('stops.changed')
        : outcome.kind === 'forbidden'
          ? t('stops.forbidden')
          : failedWords(t, t('stops.failed'), write.detail);
  const picked = picking && rows.find(({ note }) => note.id === picking.id);
  const shop = page.shop;
  const pointed = [...waiting.values()].some((note) => !lost(note));

  return (
    <>
      <Dialog
        opened
        // Escape reaches the window too while a list of places is open over it: that one closes the list alone.
        onClose={() => {
          if (!list.current?.querySelector('[aria-expanded="true"]')) onClose();
        }}
        title={t('stops.window')}
        subject={`${driver.name} · ${namedDay(t, day, today, i18n.language as Language)}`}
        problem={problem}
        acts={{
          main: { label: t('parts.save'), onClick: () => void save(), busy: write.busy },
          others: [{ label: t('parts.cancel'), onClick: onClose }],
        }}
      >
        {shop &&
          (pointed ? (
            <ActionButton
              meaning="other"
              icon={<IconArrowsSort size={icons.button} aria-hidden />}
              onClick={() => setDraft(kept(arranged(notes, shop, held)))}
            >
              {t('stops.auto')}
            </ActionButton>
          ) : (
            <Caption>{t('stops.nothingToArrange')}</Caption>
          ))}
        <Caption>{t('stops.hint')}</Caption>
        <Stack gap="xs" ref={list}>
          {rows.map(({ note, n }) => {
            const name = called(note);
            const words =
              n === undefined ? t('stops.placeOfNone', { name }) : t('stops.placeOf', { name, n });
            const number = (expanded: boolean) => (
              <button
                type="button"
                className={classes.number}
                data-stop={note.id}
                aria-label={words}
                aria-haspopup="dialog"
                aria-expanded={expanded}
                onClick={phone ? () => setPicking({ id: note.id, open: true }) : undefined}
              >
                {n ?? '–'}
                <IconChevronDown size={icons.inline} aria-hidden />
              </button>
            );
            const address = addressOf(note);
            return (
              <div key={note.id} className={classes.row}>
                {phone ? (
                  number(picking?.open === true && picking.id === note.id)
                ) : (
                  <ButtonPopover button={number} wide="choices">
                    {(close) => (
                      <div className={classes.choices}>
                        <PickerChoices
                          label={t('stops.putAt', { name })}
                          choices={choicesOf(n)}
                          chosen={String(n)}
                          onPick={(value) => {
                            close();
                            if (value !== String(n)) put(note.id, Number(value));
                          }}
                        />
                      </div>
                    )}
                  </ButtonPopover>
                )}
                <div className={classes.who}>
                  <span className={classes.name}>
                    {isUrgent(note) && <NoteMark kind="urgent" />} {note.customer.name}
                  </span>
                  {twice.has(note.customer.name) && (
                    <span className={classes.code}>{note.number}</span>
                  )}
                  {lost(note) ? (
                    <Caption>{t('stops.noPlace')}</Caption>
                  ) : n === undefined ? (
                    <Caption>{t('stops.notYet')}</Caption>
                  ) : (
                    address !== '' && <span className={classes.address}>{address}</span>
                  )}
                </div>
              </div>
            );
          })}
        </Stack>
        <VisuallyHidden role="status" aria-live="polite">
          {moved &&
            waiting.has(moved.id) &&
            t('stops.moved', { name: called(waiting.get(moved.id)!), n: moved.n })}
        </VisuallyHidden>
      </Dialog>
      {phone && picked && (
        <PickerSheet
          opened={picking.open}
          onClose={() => setPicking({ ...picking, open: false })}
          title={t('stops.putAt', { name: called(picked.note) })}
          choices={choicesOf(picked.n)}
          chosen={String(picked.n)}
          onPick={(value) => {
            setPicking({ ...picking, open: false });
            if (value !== String(picked.n)) put(picked.note.id, Number(value));
          }}
        />
      )}
    </>
  );
}
