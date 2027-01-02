import {
  type FlowColour,
  type FlowConfig,
  FLOW_KINDS,
  flowOfLine,
  type Language,
  type Line,
  LINE_STEPS_MAX,
  statusColour,
  statusIcon,
  statusWord,
  withoutGoods,
} from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { IconPencil, IconPlus } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton, StatusButton } from '../components/atoms/ActionButton';
import { IconAction } from '../components/atoms/IconAction';
import { STATUS_COLOUR, StatusBadge, type Status } from '../components/atoms/StatusBadge';
import { Swatch } from '../components/atoms/Swatch';
import { flowTone, ICON_SIZES, TOKENS, TYPE } from '../design-system/tokens';
import { useStateWord } from '../flow';
import { flowPath, type FlowStep, stageOf } from '../flowView';
import { actOfRow, countWord, credoButton, goodsMark, lineRows, type StepRow } from '../lineView';
import classes from './FlowPath.module.css';

/** The colour a step is drawn in: the company's, else its stage's. */
export const stepColourOf = (config: FlowConfig, kind: string, key: string): FlowColour =>
  statusColour(config, kind, key) ??
  STATUS_COLOUR[stageOf(FLOW_KINDS, config, kind, key) as Status];

/** A page's own line under a step, for one kind's press there; `named`: the line says which button it is of, two presses standing at the step. */
export type UnderStep = (kind: 'order' | 'request', step: FlowStep, named: boolean) => ReactNode;

/**
 * A company's line of steps drawn as one path: the order's steps, then the delivery's, numbered through, the
 * cancel under a dashed line. Each step says its name, its button as it will look, the order's name where it
 * reads another, and where the goods are held and leave. It knows no company: it reads the line.
 */
export function FlowPath({
  line,
  keys,
  stockKept = true,
  under,
  onEdit,
  onAdd,
}: {
  line: Line;
  keys?: boolean;
  /** False where the company keeps no stock: no step says where the goods are. */
  stockKept?: boolean;
  /** A line of the page's own under a step (who may press it); none draws the step as without it. */
  under?: UnderStep;
  /** Opens the sheet of a step; none draws no press on any step. */
  onEdit?: (row: StepRow) => void;
  /** Opens the sheet of a new step of the order's, after its last; none draws no press. */
  onAdd?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const stateWord = useStateWord();
  const config = stockKept ? flowOfLine(line) : withoutGoods(flowOfLine(line));
  const rows = lineRows(line);
  // the steps the count goes between, by their place; none for a company that counts nothing
  const counted = config.kinds['order'].count;
  const nameOf = (kind: StepRow['kind'], key: string) =>
    statusWord(config, kind, key, language) ?? stateWord(key);
  const stepsOf = {
    order: flowPath(FLOW_KINDS, config, 'order'),
    request: flowPath(FLOW_KINDS, config, 'request'),
  };
  const stepAt = (kind: StepRow['kind'], key: string) =>
    [...stepsOf[kind].steps, ...stepsOf[kind].exits].find((one) => one.key === key);

  // the button of the step as the order's and the note's pages draw it, never pressed here
  const buttonWords = (row: StepRow) => {
    const own = actOfRow(line, row);
    const said = [own?.[language], own?.vi, own?.en].find((one) => one?.trim())?.trim();
    return said ?? credoButton(row, t, nameOf(row.kind, row.key));
  };

  // every row of the line is a step of its kind's path
  const lineUnder = (kind: StepRow['kind'], key: string, named: boolean) =>
    under?.(kind, stepAt(kind, key)!, named);

  const one = (row: StepRow, number: number | null, last: boolean) => {
    const { kind, key, order } = row;
    const name = nameOf(kind, key);
    const colour = stepColourOf(config, kind, key);
    const icon = statusIcon(config, kind, key);
    const mark = stockKept ? goodsMark(line, row) : undefined;
    const theirs = order === undefined ? name : nameOf('order', order);
    const two = key === 'delivered' || key === 'cancelled';
    return (
      <li
        key={key}
        className={number === null ? `${classes.item} ${classes.exits}` : classes.item}
        data-last={last ? 'true' : undefined}
        // a side step is drawn a step in from the path
        data-aside={stepAt(kind, key)!.aside}
      >
        <span className={classes.dot}>
          <Swatch hue={flowTone(colour)?.tint} ink={flowTone(colour)?.text} place="step">
            <Text span {...TYPE.bodyStrong} size="sm" c="inherit">
              {number ?? '×'}
            </Text>
          </Swatch>
        </span>
        <div className={classes.step}>
          <div className={classes.line}>
            <StatusBadge
              status={stageOf(FLOW_KINDS, config, kind, key) as Status}
              word={name}
              stepColour={colour}
            />
            {keys && (
              <Text span {...TYPE.caption} style={TOKENS.codeFace}>
                {key}
              </Text>
            )}
            {mark !== undefined && (
              <Text span {...TYPE.caption} className={classes.goods}>
                {t(`flow.goods.${mark}`)}
              </Text>
            )}
            {kind === 'order' && key === counted?.at && (
              <Text span {...TYPE.caption} className={classes.counting}>
                {countWord(line, language, t)}
              </Text>
            )}
            <span className={classes.aside}>
              <span className={classes.preview} inert aria-hidden>
                <StatusButton
                  variant={key === 'draft' || number === null ? 'outline' : 'filled'}
                  colour={colour}
                  icon={icon}
                >
                  {buttonWords(row)}
                </StatusButton>
              </span>
              {onEdit && (
                <IconAction
                  label={t('flow.sheet.edit', { name })}
                  icon={<IconPencil size={ICON_SIZES.button} />}
                  onClick={() => onEdit(row)}
                />
              )}
            </span>
          </div>
          {theirs !== name && (
            <Text {...TYPE.caption} className={classes.note}>
              {t('flow.line.onOrder', { name: theirs })}
            </Text>
          )}
          {kind === 'order' && (key === counted?.next || key === counted?.short) && (
            <Text {...TYPE.caption} className={classes.note}>
              {t('flow.line.counted', { word: countWord(line, language, t) })}
            </Text>
          )}
          {kind === 'request' && key === 'waiting' && order === undefined && (
            <Text {...TYPE.caption} className={classes.note}>
              {t('flow.line.keeps')}
            </Text>
          )}
          {/* a gap below parts the cancel's note from who presses */}
          {key === 'cancelled' && (
            <Text {...TYPE.caption} className={classes.note}>
              {t('flow.line.cancelled')}
            </Text>
          )}
          {kind === 'order' ? (
            lineUnder('order', key, false)
          ) : (
            <Stack gap="xs" mt={key === 'cancelled' ? 'xs' : 0}>
              {lineUnder('request', key, two)}
              {order !== undefined && lineUnder('order', order, two)}
            </Stack>
          )}
        </div>
      </li>
    );
  };

  const path = (kind: StepRow['kind'], from: number) => (
    <Stack component="section" gap="xs">
      <Text component="h3" m={0} {...TYPE.bodyStrong}>
        {t(`flow.kind.${kind}`)}
      </Text>
      <ol className={classes.path} aria-label={t(`flow.kind.${kind}`)}>
        {rows[kind].map((row, at) => {
          const exit = row.kind === 'request' && row.key === 'cancelled';
          // the order's path ends where the delivery's begins: each list's last step draws no line down
          return one(row, exit ? null : from + at, exit || at === rows[kind].length - 1);
        })}
      </ol>
      {kind === 'order' && onEdit && !onAdd && line.steps.length >= LINE_STEPS_MAX && (
        <Text {...TYPE.caption}>{t('flow.sheet.full', { count: LINE_STEPS_MAX })}</Text>
      )}
      {kind === 'order' && onAdd && (
        <Group>
          <ActionButton
            meaning="other"
            icon={<IconPlus size={ICON_SIZES.button} />}
            onClick={onAdd}
          >
            {t('flow.sheet.add')}
          </ActionButton>
        </Group>
      )}
    </Stack>
  );

  return (
    <Stack gap="lg">
      {path('order', 1)}
      {path('request', rows.order.length + 1)}
    </Stack>
  );
}
