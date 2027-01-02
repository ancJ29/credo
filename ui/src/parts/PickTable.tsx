import { addQuantities, type Language } from '@credo/shared';
import { Group, Input, Stack, Text, TextInput } from '@mantine/core';
import { useElementSize } from '@mantine/hooks';
import { IconMinus, IconPlus } from '@tabler/icons-react';
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { IconAction } from '../components/atoms/IconAction';
import { ICON_SIZES, PRESS, PRESS_PX, TYPE } from '../design-system/tokens';
import { cellOf, numberOf, plainNumberOf, quantityOf, steppedCell } from '../number';
import { type Grid, type GridBlock, readGrid } from '../pickGrid';
import { useShownInHand } from '../useShownInHand';
import classes from './PickTable.module.css';
import { ReadyNumbers } from './QuantityBox';

/** The most letters a box grows for; a longer value wraps. */
const LETTERS_MAX = 20;
/** The table's widths in px at a press of `PRESS_PX`: the row's name, a row's total and the gap between columns. */
const NAME_PX = 84;
const TOTAL_PX = 40;
const GAP_PX = 6;
/** Before the place is measured: as many columns as a phone's page holds. */
const UNMEASURED_COLUMNS = 4;

/** See its gallery entry. */
export function PickTable({
  grid,
  texts,
  onTexts,
  picks,
  most,
  atMost,
  marked,
  focus,
}: {
  grid: Grid;
  texts: Record<string, string>;
  onTexts: (texts: Record<string, string>) => void;
  /** The company's ready numbers. */
  picks?: readonly number[] | undefined;
  /** What is left in each box, by its id: a give's grid, where more is wrong. */
  most?: Record<string, number> | undefined;
  /** A box over `most` says "at most" rather than what is left: a count, where `most` is what was ordered. */
  atMost?: boolean | undefined;
  /** The boxes drawn in the warning tone, by id: those a count found short. */
  marked?: readonly string[] | undefined;
  /** The box that takes the hand, a new `ask` each time it is asked for; `done` once it has it. */
  focus?: { box: string; ask: number; done?: () => void } | undefined;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  /** The box last touched in each block, and the block of the one box in hand. */
  const [hand, setHand] = useState<Record<string, string>>({});
  const [current, setCurrent] = useState<string>();
  const inHand = useShownInHand();
  const scope = useRef<HTMLDivElement>(null);
  const { ref: placeRef, width: placeWidth } = useElementSize();
  // the press as this device draws it, so that the columns are counted at its text size
  const { ref: pressRef, width: pressWidth } = useElementSize();
  const read = readGrid(grid, texts, language, most);
  const columns = Math.max(...grid.blocks.map((block) => block.boxes.length));
  const total = grid.blocks.length > 1;
  const size = pressWidth || PRESS_PX;
  const scale = size / PRESS_PX;
  const need =
    (NAME_PX + (total ? TOTAL_PX : 0) + GAP_PX * (columns + (total ? 1 : 0))) * scale +
    columns * size;
  const table = placeWidth === 0 ? columns <= UNMEASURED_COLUMNS : placeWidth >= need;
  const letters = Math.min(
    LETTERS_MAX,
    Math.max(...grid.blocks.flatMap((block) => block.boxes.map((box) => box.name.length))),
  );
  const wanted = focus?.box;
  const ask = focus?.ask;
  const done = focus?.done;
  useEffect(() => {
    const box = [...scope.current!.querySelectorAll<HTMLInputElement>('input')].find(
      (input) => input.dataset.box === wanted,
    );
    if (!box) return;
    box.focus();
    done?.();
  }, [wanted, ask, done]);
  /** "Enter" goes on to the next box, from the last to the window's main press: it never submits from a box. */
  const next = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const boxes = [...scope.current!.querySelectorAll('input')];
    const after = boxes[boxes.indexOf(event.currentTarget) + 1];
    (after ?? event.currentTarget.form?.querySelector<HTMLElement>('[type=submit]'))?.focus();
  };
  const rows = grid.blocks.map((block) => (
    <Block
      key={block.id}
      block={block}
      table={table}
      total={total}
      letters={letters}
      texts={texts}
      onTexts={onTexts}
      bad={read.bad}
      over={read.over}
      most={most}
      atMost={atMost}
      marked={marked}
      picks={picks}
      hand={hand[block.id]}
      inHand={current === block.id}
      kept={current !== block.id && inHand.shown.includes(block.id)}
      onHand={(box, from) => {
        setHand((was) => ({ ...was, [block.id]: box }));
        setCurrent(block.id);
        inHand.use(block.id, from);
      }}
      onKey={next}
    />
  ));
  return (
    <Stack gap="md" ref={placeRef}>
      <div ref={pressRef} className={classes.press} style={{ width: PRESS }} aria-hidden />
      <div
        ref={scope}
        className={table ? classes.table : classes.blocks}
        data-total={(table && total) || undefined}
        style={{ '--pick-columns': columns, '--pick-letters': letters } as CSSProperties}
      >
        {table && (
          <div className={classes.row} aria-hidden>
            <span />
            {grid.blocks[0].boxes.map((box) => (
              <Text key={box.id} {...TYPE.caption} className={classes.column}>
                {box.name}
              </Text>
            ))}
            {total && (
              <Text {...TYPE.caption} className={classes.column}>
                {t('orders.pickTotal')}
              </Text>
            )}
          </div>
        )}
        {rows}
      </div>
      {read.tooMany && <Input.Error>{t('orders.pickTooMany')}</Input.Error>}
      {read.tooMuch && <Input.Error>{t('orders.quantityBad')}</Input.Error>}
    </Stack>
  );
}

function Block({
  block,
  table,
  total,
  letters,
  texts,
  onTexts,
  bad,
  over,
  most,
  atMost,
  marked,
  picks,
  hand,
  inHand,
  kept,
  onHand,
  onKey,
}: {
  block: GridBlock;
  /** A row of the table, else a block of its own. */
  table: boolean;
  /** The table has a total column. */
  total: boolean;
  letters: number;
  texts: Record<string, string>;
  onTexts: (texts: Record<string, string>) => void;
  bad: readonly string[];
  /** The boxes holding more than is left of them. */
  over: readonly string[];
  most: Record<string, number> | undefined;
  atMost: boolean | undefined;
  marked: readonly string[] | undefined;
  picks: readonly number[] | undefined;
  /** The box last touched in this block. */
  hand: string | undefined;
  /** The box in hand is this block's. */
  inHand: boolean;
  /** The block was left and the page could not scroll: the place of its numbers stays, empty. */
  kept: boolean;
  onHand: (box: string, from: Element) => void;
  onKey: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  const { t, i18n } = useTranslation();
  const head = useId();
  const says = useId();
  const wrong = block.boxes.some((box) => bad.includes(box.id));
  // the box over what is left that is in hand, else the first such
  const passed =
    block.boxes.find((box) => box.id === hand && over.includes(box.id)) ??
    block.boxes.find((box) => over.includes(box.id));
  const sum = block.boxes.reduce((all, box) => {
    const typed = quantityOf(texts[box.id] ?? '', i18n.language);
    return typed.kind === 'quantity' ? addQuantities(all, typed.value) : all;
  }, 0);
  const last = block.boxes.find((box) => box.id === hand);
  const held = inHand ? last : undefined;
  // a give offers no ready number above what is left of the box
  const offered = (picks ?? []).filter(
    (pick) => !most || (last !== undefined && pick <= (most[last.id] ?? 0)),
  );
  const typed = cellOf((held && texts[held.id]) ?? '', i18n.language);
  const write = (id: string, value: number | '') =>
    onTexts({ ...texts, [id]: value === '' ? '' : plainNumberOf(value, i18n.language) });
  const step = (by: 1 | -1, icon: ReactNode) => {
    const after = steppedCell(typed, by);
    const cell = t('orders.pickBox', { row: block.name, box: held!.name });
    return (
      <IconAction
        framed
        label={t(by < 0 ? 'orders.pickLess' : 'orders.pickMore', { cell })}
        icon={icon}
        disabled={after === null}
        onClick={() => after !== null && write(held!.id, after)}
      />
    );
  };
  const steps = held && (
    <Group gap="xs" wrap="nowrap">
      {step(-1, <IconMinus size={ICON_SIZES.button} aria-hidden />)}
      {step(1, <IconPlus size={ICON_SIZES.button} aria-hidden />)}
    </Group>
  );
  const boxes = block.boxes.map((box) => (
    <TextInput
      key={box.id}
      className={classes.box}
      classNames={{ input: classes.input }}
      label={table ? undefined : box.name}
      aria-label={t('orders.pickBox', { row: block.name, box: box.name })}
      data-box={box.id}
      inputMode="decimal"
      autoComplete="off"
      enterKeyHint="next"
      data-hand={held?.id === box.id || undefined}
      data-marked={marked?.includes(box.id) || undefined}
      value={texts[box.id] ?? ''}
      error={bad.includes(box.id) || over.includes(box.id)}
      aria-errormessage={bad.includes(box.id) || over.includes(box.id) ? says : undefined}
      onChange={(event) => onTexts({ ...texts, [box.id]: event.currentTarget.value })}
      onFocus={(event) => onHand(box.id, event.currentTarget)}
      onKeyDown={onKey}
    />
  ));
  const error = wrong ? (
    <Input.Error id={says}>{t('orders.quantityBad')}</Input.Error>
  ) : passed ? (
    <Input.Error id={says}>
      {t(atMost ? 'orders.pickMost' : 'orders.pickOnly', {
        n: numberOf(most![passed.id] ?? 0, i18n.language),
      })}
    </Input.Error>
  ) : null;
  const numbers = !error && (held || kept) && offered.length > 0 && (
    <ReadyNumbers picks={offered} typed={typed} onPick={(value) => write(last!.id, value)} />
  );
  if (table)
    return (
      <Stack gap="xs" role="group" aria-labelledby={head}>
        <div className={classes.row}>
          <Text id={head} {...TYPE.bodyStrong} className={classes.name}>
            {block.name}
          </Text>
          {boxes}
          {total && (
            <Text {...TYPE.bodyStrong} className={classes.column}>
              {sum > 0 ? numberOf(sum, i18n.language) : ''}
            </Text>
          )}
        </div>
        {error}
        {(held || (kept && numbers)) && (
          <Group gap="sm" wrap="wrap" className={kept ? classes.kept : undefined}>
            {steps}
            {numbers}
          </Group>
        )}
      </Stack>
    );
  return (
    <Stack gap="xs" role="group" aria-labelledby={head}>
      {/* the line holds the presses' height with none drawn, so that nothing moves as they come */}
      <Group justify="space-between" wrap="nowrap" gap="sm" mih={PRESS}>
        <Text id={head} {...TYPE.bodyStrong}>
          {sum > 0 ? `${block.name} · ${numberOf(sum, i18n.language)}` : block.name}
        </Text>
        {steps}
      </Group>
      <div className={classes.boxes} style={{ '--pick-letters': letters } as CSSProperties}>
        {boxes}
      </div>
      {error ?? (numbers && <div className={kept ? classes.kept : undefined}>{numbers}</div>)}
    </Stack>
  );
}
