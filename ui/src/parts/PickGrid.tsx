import { addQuantities, type Language } from '@credo/shared';
import { Group, Input, Stack, Text, TextInput } from '@mantine/core';
import { IconMinus, IconPlus } from '@tabler/icons-react';
import { type CSSProperties, type KeyboardEvent, type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconAction } from '../components/atoms/IconAction';
import { Dialog } from '../components/organisms/Dialog';
import { ICON_SIZES, PHONE_QUERY, PRESS, TYPE } from '../design-system/tokens';
import { cellOf, numberOf, plainNumberOf, quantityOf, steppedCell } from '../number';
import { type Grid, type GridBlock, readGrid } from '../pickGrid';
import { useMatches } from '../useMatches';
import { useShownInHand } from '../useShownInHand';
import classes from './PickGrid.module.css';
import { ReadyNumbers } from './QuantityBox';

/** The most letters a box grows for; a longer value wraps. */
const LETTERS_MAX = 20;

/**
 * The window a picked line's figures are typed in: a block a value of the last field, in it a small box a value of the
 * other. The minus, plus and ready numbers stand once in the window, for the box last touched; a block left keeps the
 * numbers' empty place where the window cannot scroll to make up for it. "Enter" goes to the next
 * box, from the last to the main press. The texts are the caller's, which keeps them; its main press says the sum and
 * waits while no box holds a figure or one is wrong.
 */
export function PickGrid({
  grid,
  title,
  code,
  unit,
  adding,
  texts,
  onTexts,
  picks,
  locked = false,
  most,
  onDone,
  onCancel,
}: {
  grid: Grid;
  /** The product's name and code, and its unit, which the sum is said in. */
  title: string;
  code: string;
  unit: string;
  /** The order holds no line of the product yet. */
  adding: boolean;
  texts: Record<string, string>;
  onTexts: (texts: Record<string, string>) => void;
  /** The company's ready numbers. */
  picks: readonly number[] | undefined;
  /** The order can no longer be changed: the main waits. */
  locked?: boolean;
  /** What is left in each box, by its id: a give's grid, where more is wrong and nothing at all is allowed. */
  most?: Record<string, number> | undefined;
  onDone: (read: ReturnType<typeof readGrid>) => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = useMatches(null, PHONE_QUERY);
  /** The box last touched in each block, and the block of the one box in hand. */
  const [hand, setHand] = useState<Record<string, string>>({});
  const [current, setCurrent] = useState<string>();
  const inHand = useShownInHand();
  const read = readGrid(grid, texts, language, most);
  const letters = Math.min(
    LETTERS_MAX,
    Math.max(...grid.blocks.flatMap((block) => block.boxes.map((box) => box.name.length))),
  );
  const sum = `${numberOf(read.sum, language)} ${unit}`;
  /** "Enter" goes on to the next box, from the last to the main press: it never submits the window from a box. */
  const next = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const form = event.currentTarget.form!;
    const boxes = [...form.querySelectorAll('input')];
    const after = boxes[boxes.indexOf(event.currentTarget) + 1];
    (after ?? form.querySelector<HTMLElement>('[type=submit]'))?.focus();
  };
  return (
    <Dialog
      opened
      onClose={onCancel}
      title={title}
      subject={code}
      wide
      hold
      // a phone opens with no box focused: no keyboard over the grid
      quiet={phone}
      acts={{
        main: {
          label: t(adding ? 'orders.pickAdd' : 'orders.pickDone', { sum }),
          disabled: locked || !read.ready,
          onClick: () => onDone(read),
        },
        others: [{ label: t('parts.cancel'), onClick: onCancel }],
      }}
    >
      {/* what the window's focus trap takes on a phone, in place of the first box */}
      {phone && <div tabIndex={-1} data-autofocus />}
      {grid.blocks.map((block) => (
        <Block
          key={block.id}
          block={block}
          letters={letters}
          texts={texts}
          onTexts={onTexts}
          bad={read.bad}
          over={read.over}
          most={most}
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
      ))}
      {read.tooMany && <Input.Error>{t('orders.pickTooMany')}</Input.Error>}
      {read.tooMuch && <Input.Error>{t('orders.quantityBad')}</Input.Error>}
    </Dialog>
  );
}

function Block({
  block,
  letters,
  texts,
  onTexts,
  bad,
  over,
  most,
  picks,
  hand,
  inHand,
  kept,
  onHand,
  onKey,
}: {
  block: GridBlock;
  letters: number;
  texts: Record<string, string>;
  onTexts: (texts: Record<string, string>) => void;
  bad: readonly string[];
  /** The boxes holding more than is left of them. */
  over: readonly string[];
  most: Record<string, number> | undefined;
  picks: readonly number[] | undefined;
  /** The box last touched in this block. */
  hand: string | undefined;
  /** The box in hand is this block's. */
  inHand: boolean;
  /** The block was left and the window could not scroll: the place of its numbers stays, empty. */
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
  const sum = block.boxes.reduce((total, box) => {
    const typed = quantityOf(texts[box.id] ?? '', i18n.language);
    return typed.kind === 'quantity' ? addQuantities(total, typed.value) : total;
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
  return (
    <Stack gap="xs" role="group" aria-labelledby={head}>
      {/* the line holds the presses' height with none drawn, so that nothing moves as they come */}
      <Group justify="space-between" wrap="nowrap" gap="sm" mih={PRESS}>
        <Text id={head} {...TYPE.bodyStrong}>
          {sum > 0 ? `${block.name} · ${numberOf(sum, i18n.language)}` : block.name}
        </Text>
        {held && (
          <Group gap="xs" wrap="nowrap">
            {step(-1, <IconMinus size={ICON_SIZES.button} aria-hidden />)}
            {step(1, <IconPlus size={ICON_SIZES.button} aria-hidden />)}
          </Group>
        )}
      </Group>
      <div className={classes.boxes} style={{ '--pick-letters': letters } as CSSProperties}>
        {block.boxes.map((box) => (
          <TextInput
            key={box.id}
            className={classes.box}
            classNames={{ input: classes.input }}
            label={box.name}
            aria-label={t('orders.pickBox', { row: block.name, box: box.name })}
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="next"
            data-hand={held?.id === box.id || undefined}
            value={texts[box.id] ?? ''}
            error={bad.includes(box.id) || over.includes(box.id)}
            aria-errormessage={bad.includes(box.id) || over.includes(box.id) ? says : undefined}
            onChange={(event) => onTexts({ ...texts, [box.id]: event.currentTarget.value })}
            onFocus={(event) => onHand(box.id, event.currentTarget)}
            onKeyDown={onKey}
          />
        ))}
      </div>
      {wrong ? (
        <Input.Error id={says}>{t('orders.quantityBad')}</Input.Error>
      ) : passed ? (
        <Input.Error id={says}>
          {t('orders.pickOnly', { n: numberOf(most![passed.id] ?? 0, i18n.language) })}
        </Input.Error>
      ) : (
        (held || kept) &&
        offered.length > 0 && (
          <div className={kept ? classes.kept : undefined}>
            <ReadyNumbers
              picks={offered}
              typed={typed}
              onPick={(value) => write(last!.id, value)}
            />
          </div>
        )
      )}
    </Stack>
  );
}
