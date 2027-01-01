import { type Language, OPTION_VALUE_MAX } from '@credo/shared';
import type { CustomField } from '@credo/shared';
import { Group, Paper, Stack, Text, TextInput } from '@mantine/core';
import { IconPlus } from '@tabler/icons-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ICON_SIZES, SPACING, TYPE } from '../design-system/tokens';
import { numberOf } from '../number';
import type { Grid } from '../pickGrid';
import classes from './PickCard.module.css';
import { PickTable } from './PickTable';

/** See its gallery entry. */
export function PickCard({
  name,
  code,
  unit,
  quantity,
  picked,
  unpicked,
  note,
  amount,
  open,
  grid,
  texts,
  fields,
  focus,
  picks,
  locked,
  onTexts,
  onOpen,
  onAdd,
  onDrop,
}: {
  name: string;
  code: string;
  unit: string;
  quantity: number;
  /** The line's figures as they read, a text a block; none where nothing is chosen. */
  picked?: readonly string[] | undefined;
  /** Said where the line holds nothing chosen. */
  unpicked?: string | undefined;
  /** What is said of the line in the warning tone: a price that moved, or none. */
  note?: string | undefined;
  /** The line's amount, where prices show. */
  amount?: string | undefined;
  open: boolean;
  grid: Grid;
  texts: Record<string, string>;
  /** The products' own fields, whose options the table lacks are offered. */
  fields: readonly CustomField[];
  focus?: { box: string; ask: number; done?: () => void } | undefined;
  /** The company's ready numbers. */
  picks?: readonly number[] | undefined;
  locked?: boolean;
  onTexts: (texts: Record<string, string>) => void;
  onOpen: () => void;
  /** A value the product does not list, of the field `key`. */
  onAdd: (key: string, value: string) => void;
  onDrop: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const head = useId();
  /** The field a value is being added to. */
  const [adding, setAdding] = useState<string>();
  const total = quantity > 0 ? `${numberOf(quantity, language)} ${unit}` : '';
  const names = grid.names.join(', ');
  const figures = picked ?? (unpicked ? [unpicked] : []);
  return (
    <Paper
      component="section"
      aria-labelledby={head}
      data-card={code}
      tabIndex={-1}
      className={classes.card}
      radius="md"
      p={SPACING.md}
    >
      <Stack gap="sm">
        <Group gap="sm" justify="space-between" wrap="nowrap" align="flex-start">
          <Stack gap={0} className={classes.name}>
            <Text id={head} {...(open ? TYPE.bodyStrong : {})}>
              {name}
            </Text>
            <Text {...TYPE.caption}>{code}</Text>
          </Stack>
          {total && (
            <Text {...TYPE.bodyStrong} className={classes.total}>
              {total}
            </Text>
          )}
        </Group>
        {open ? (
          <PickTable grid={grid} texts={texts} onTexts={onTexts} picks={picks} focus={focus} />
        ) : (
          <Group gap="sm" justify="space-between" wrap="nowrap" align="flex-end">
            <Stack gap={0} className={classes.name}>
              {figures.map((text) => (
                <Text key={text} className={classes.line}>
                  {text}
                </Text>
              ))}
            </Stack>
            <ActionButton
              meaning="quiet"
              label={t('orders.pickEditLabel', { names, product: name })}
              disabled={locked}
              onClick={onOpen}
            >
              {t('orders.pickEdit')}
            </ActionButton>
          </Group>
        )}
        {open && unpicked && <Text {...TYPE.caption}>{unpicked}</Text>}
        {note && (
          <Text size="sm" c="var(--credo-warning-text)">
            {note}
          </Text>
        )}
        {amount && (
          <Text {...TYPE.bodyStrong} ta="end">
            {amount}
          </Text>
        )}
        {open && (
          <>
            <Group gap="sm" wrap="wrap">
              {grid.keys.map((key, at) => (
                <ActionButton
                  key={key}
                  meaning="quiet"
                  icon={<IconPlus size={ICON_SIZES.button} aria-hidden />}
                  expanded={adding === key}
                  disabled={locked}
                  onClick={() => setAdding((was) => (was === key ? undefined : key))}
                >
                  {t('orders.addPick', { name: grid.names[at] })}
                </ActionButton>
              ))}
              <ActionButton meaning="quietDanger" disabled={locked} onClick={onDrop}>
                {t('orders.dropProduct')}
              </ActionButton>
            </Group>
            {adding !== undefined && grid.keys.includes(adding) && (
              <AddValue
                key={adding}
                name={grid.names[grid.keys.indexOf(adding)]}
                options={optionsLacking(adding, grid, fields, language)}
                onAdd={(value) => {
                  setAdding(undefined);
                  onAdd(adding, value);
                }}
              />
            )}
          </>
        )}
      </Stack>
    </Paper>
  );
}

/** The field's options the table has no row or column for. */
function optionsLacking(
  key: string,
  grid: Grid,
  fields: readonly CustomField[],
  language: Language,
) {
  const shown = new Set(grid.blocks.flatMap((block) => block.boxes.map((box) => box.of[key])));
  return (fields.find((field) => field.key === key)?.options ?? [])
    .filter((option) => !shown.has(option.value))
    .map((option) => ({ value: option.value, name: option.label[language] }));
}

/** The options a product lacks as presses, and a box for another. */
function AddValue({
  name,
  options,
  onAdd,
}: {
  name: string;
  options: readonly { value: string; name: string }[];
  onAdd: (value: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState('');
  const add = () => {
    if (text.trim()) onAdd(text.trim());
  };
  const another = t('orders.otherPick', {
    name: name.charAt(0).toLocaleUpperCase(i18n.language) + name.slice(1),
  });
  return (
    <Stack gap="xs">
      {options.length > 0 && (
        <Group gap="xs">
          {options.map((option) => (
            <ActionButton key={option.value} meaning="other" onClick={() => onAdd(option.value)}>
              {option.name}
            </ActionButton>
          ))}
        </Group>
      )}
      <Group gap="xs" align="flex-end" wrap="nowrap">
        <TextInput
          label={another}
          maxLength={OPTION_VALUE_MAX}
          autoComplete="off"
          enterKeyHint="done"
          className={classes.name}
          value={text}
          onChange={(event) => setText(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            add();
          }}
        />
        <ActionButton
          meaning="other"
          label={t('orders.addPick', { name: text.trim() || another })}
          disabled={!text.trim()}
          onClick={add}
        >
          {t('orders.addShort')}
        </ActionButton>
      </Group>
    </Stack>
  );
}
