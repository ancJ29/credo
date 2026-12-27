import { type DeliveryRequest, pointOf } from '@credo/shared';
import { Stack, VisuallyHidden } from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconGripVertical } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ButtonPopover } from '../components/atoms/ButtonPopover';
import { Caption } from '../components/atoms/Caption';
import { NoteMark } from '../components/atoms/NoteMark';
import { PickerChoices, PickerSheet } from '../components/organisms/PickerSheet';
import { isUrgent } from '../deliveryMarks';
import { useIconSizes } from '../iconSizes';
import {
  canStep,
  type DayView,
  movedBefore,
  placedAt,
  placedIds,
  standing,
  stepped,
} from '../roundDraft';
import { usePhone } from '../usePhone';
import { useRowDrag } from '../useRowDrag';
import { addressOf } from './OrderParts';
import classes from './SortStops.module.css';

type Control = 'number' | 'up' | 'down';

/**
 * One driver's stops as the sort page puts them in order: each waiting stop with its number, a press on it choosing its
 * place, a drag of its number moving it (`useRowDrag`), and an arrow each way. `onOrder` is told the numbered stops in their new order. While `busy` nothing moves.
 */
export function SortStops({
  view,
  busy,
  onOrder,
}: {
  view: DayView;
  busy: boolean;
  onOrder: (stops: string[]) => void;
}) {
  const { t } = useTranslation();
  const icons = useIconSizes();
  const phone = usePhone();
  const [picking, setPicking] = useState<{ id: string; open: boolean }>();
  /** The stop last moved and the order it made: tinted and said while that order stands. */
  const [moved, setMoved] = useState<{ id: string; control: Control; order: string }>();
  const list = useRef<HTMLDivElement>(null);
  // The focus follows the row, on what was pressed; the page scrolls only where the row left the view.
  useEffect(() => {
    if (!moved) return;
    const pressed = list.current?.querySelector<HTMLElement>(
      `[data-stop="${moved.id}"][data-control="${moved.control}"]`,
    );
    pressed?.focus({ preventScroll: true });
    pressed?.closest('[data-row]')?.scrollIntoView?.({ block: 'nearest' });
  }, [moved]);
  if (busy && moved) setMoved(undefined);

  const placed = placedIds(view);
  const rows: { note: DeliveryRequest; n?: number }[] = [
    ...view.placed.map((note, index) => ({ note, n: view.front + index + 1 })),
    ...view.unplaced.map((note) => ({ note })),
  ];
  const names = rows.map(({ note }) => note.customer.name);
  const twice = new Set(names.filter((name, at) => names.indexOf(name) !== at));
  /** A stop as it is named: by its customer, and by its note's number too where the name stands on more rows than one. */
  const called = ({ number, customer }: DeliveryRequest) =>
    twice.has(customer.name) ? `${customer.name} · ${number}` : customer.name;

  const move = (id: string, next: string[] | null, control: Control) => {
    if (next === null || busy) return;
    setMoved({ id, control, order: next.join() });
    onOrder(next);
  };

  /** The places a stop may take: those of the stops a move works on, and for one not among them the place after. */
  const order = standing(view);
  const choicesOf = (id: string) =>
    Array.from({ length: order.length + (order.includes(id) ? 0 : 1) }, (_, index) => {
      const place = String(view.front + index + 1);
      const there = rows.find(({ note }) => note.id === order[index]);
      return {
        value: String(index),
        label: there ? `${place} · ${called(there.note)}` : place,
      };
    });
  const chosen = (id: string) => (placed.includes(id) ? String(placed.indexOf(id)) : '');
  const pick = (id: string, value: string) => {
    if (value !== chosen(id)) move(id, placedAt(view, id, Number(value)), 'number');
  };

  const drag = useRowDrag({
    list,
    rows,
    idOf: ({ note }) => note.id,
    disabled: busy,
    onDrop: (id, followers) => move(id, movedBefore(view, id, followers), 'number'),
  });

  const shown = moved && moved.order === placed.join() ? moved : undefined;
  const said = shown && rows.find(({ note }) => note.id === shown.id);
  const picked = picking && rows.find(({ note }) => note.id === picking.id);

  return (
    <>
      <Stack gap="sm" ref={list}>
        {drag.rows.map(({ note, n }) => {
          const name = called(note);
          const words =
            n === undefined ? t('stops.placeOfNone', { name }) : t('stops.placeOf', { name, n });
          const address = addressOf(note);
          const number = (expanded: boolean) => (
            <button
              type="button"
              className={classes.number}
              data-stop={note.id}
              data-control="number"
              aria-label={words}
              aria-haspopup="dialog"
              aria-expanded={expanded}
              onClick={phone ? () => setPicking({ id: note.id, open: true }) : undefined}
              disabled={busy}
              {...drag.handle(note.id)}
            >
              <IconGripVertical size={icons.inline} aria-hidden />
              {n ?? '–'}
            </button>
          );
          const arrow = (by: -1 | 1) => {
            const control = by === -1 ? 'up' : 'down';
            const Icon = by === -1 ? IconArrowUp : IconArrowDown;
            return (
              <button
                type="button"
                className={classes.arrow}
                data-stop={note.id}
                data-control={control}
                aria-label={t(by === -1 ? 'stops.up' : 'stops.down', { name })}
                aria-disabled={busy || !canStep(view, note.id, by)}
                onClick={() => move(note.id, stepped(view, note.id, by), control)}
              >
                <Icon size={icons.button} aria-hidden />
              </button>
            );
          };
          return (
            <div
              key={note.id}
              data-row={note.id}
              className={[
                classes.row,
                shown?.id === note.id && classes.moved,
                drag.dragged !== undefined && classes.held,
                drag.dragged === note.id && classes.dragged,
              ]
                .filter(Boolean)
                .join(' ')}
              style={
                drag.dragged === undefined
                  ? undefined
                  : { transform: `translateY(${drag.shiftOf(note.id)}px)` }
              }
            >
              {phone ? (
                number(picking?.open === true && picking.id === note.id)
              ) : (
                <ButtonPopover button={number} wide="choices">
                  {(close) => (
                    <div className={classes.choices}>
                      <PickerChoices
                        label={t('stops.putAt', { name })}
                        choices={choicesOf(note.id)}
                        chosen={chosen(note.id)}
                        onPick={(value) => {
                          close();
                          pick(note.id, value);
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
                {pointOf(note.customer.extra) === undefined ? (
                  <Caption>{t('stops.noPlace')}</Caption>
                ) : n === undefined && placed.length > 0 ? (
                  <Caption>{t('stops.notYet')}</Caption>
                ) : (
                  address !== '' && <span className={classes.address}>{address}</span>
                )}
              </div>
              {arrow(-1)}
              {arrow(1)}
            </div>
          );
        })}
      </Stack>
      <VisuallyHidden role="status" aria-live="polite">
        {said?.n !== undefined && t('stops.moved', { name: called(said.note), n: said.n })}
      </VisuallyHidden>
      {phone && picked && (
        <PickerSheet
          opened={picking.open}
          onClose={() => setPicking({ ...picking, open: false })}
          title={t('stops.putAt', { name: called(picked.note) })}
          choices={choicesOf(picked.note.id)}
          chosen={chosen(picked.note.id)}
          onPick={(value) => {
            setPicking({ ...picking, open: false });
            pick(picked.note.id, value);
          }}
        />
      )}
    </>
  );
}
