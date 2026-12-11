import type { ReactNode } from 'react';
import {
  Group,
  Paper,
  Stack,
  Text,
  Title,
  useMantineTheme,
  type MantineSize,
  type MantineTheme,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { dayOf, timeOf } from '../day';
import { marksOf, priceOf } from '../number';
import { credoVariables } from './cssVariables';
import { useLanguage } from './samples';
import {
  GUIDELINE,
  type FormatName,
  type NoteAbout,
  type RoleName,
  type ShadowName,
} from './guideline';
import { IconBuilding } from '@tabler/icons-react';
import {
  HEADER_WASHES,
  ICON_SIZES,
  MENU_WASHES,
  ON_BRAND,
  RADII,
  ROLES,
  SIZES,
  SPACING,
  TOKENS,
  TONES,
  TYPE,
  WEIGHTS,
  WIDTHS,
} from './tokens';

/** What a text style may set: the props `TYPE` spreads. */
type Style = { order?: number; fz?: string; size?: string; fw?: number; lts?: number; c?: string };

/** What a style draws, as words: its size, line height, weight and letter spacing. */
type TextFacts = { size: string; lineHeight: string; weight: string; spacing: string };

/** Mantine writes a size as `calc(0.75rem * var(--mantine-scale))`; the facts say 12 px. */
const px = (size: string) => `${parseFloat(size.replace('calc(', '')) * 16} px`;

/**
 * What a text style draws in a theme. A heading (a style with `order`, or one drawn on a heading
 * of `level`) starts from its level's size, line height and weight, other text from the body's;
 * a `Text` with a `size` takes that size's line height, a style with only `fz` keeps the one it
 * started from.
 */
function textFacts(theme: MantineTheme, style: Style, level?: number): TextFacts {
  const heading = level ?? style.order;
  const sizes = theme.headings.sizes as Record<string, MantineTheme['headings']['sizes']['h1']>;
  // A heading's `size` names a heading size (`h1`), a font size (`lg`) or a length (`1.625rem`); its line height and weight stay its level's.
  const asHeading = style.order && style.size && sizes[style.size] ? style.size : `h${heading}`;
  const base = heading
    ? sizes[asHeading]
    : { fontSize: theme.fontSizes.md, lineHeight: theme.lineHeights.md, fontWeight: '400' };
  const named = (style.size ?? style.fz) as MantineSize;
  const other = style.order && style.size && !sizes[style.size] ? style.size : undefined;
  const sized = !style.order && (style.size ?? style.fz);
  return {
    size: px(
      sized
        ? (theme.fontSizes[named] ?? sized)
        : other
          ? (theme.fontSizes[other as MantineSize] ?? other)
          : base.fontSize,
    ),
    lineHeight:
      style.size && !style.order ? (theme.lineHeights[named] ?? base.lineHeight) : base.lineHeight,
    weight: String(style.fw ?? base.fontWeight),
    // A title's own letter spacing is the theme's (`TOKENS.titleSpacing`, in em); other text has none unless it sets `lts` (px).
    spacing:
      style.lts === undefined && heading
        ? `${parseFloat(TOKENS.titleSpacing)} em`
        : `${style.lts ?? 0} px`,
  };
}

/** The level of heading a style is drawn on, where it is one: the others are text. */
const LEVEL: Partial<Record<keyof typeof TYPE, number>> = { pageTitle: 2, sectionLabel: 3 };

const SAMPLE = 'Sample text 1,250,000';

/** The notes of one state: what a coder reads first where a rule or a name is not yet followed. */
function Notes({ about }: { about: NoteAbout }) {
  return GUIDELINE.values.notes
    .filter((note) => note.about === about)
    .map(({ text }) => (
      <Text key={text} size="sm">
        {text}
      </Text>
    ));
}

/** Each text style: drawn as a screen reads it, its name in plain letters, what it draws and what it is for. */
export function Type() {
  const theme = useMantineTheme();
  const { fontFamily } = theme;
  return (
    <Stack gap="sm">
      <Notes about="styles" />
      <Text size="sm">Type: {fontFamily}</Text>
      {(Object.keys(TYPE) as (keyof typeof TYPE)[]).map((name) => {
        const style: Style = TYPE[name];
        const facts = textFacts(theme, style, LEVEL[name]);
        return (
          <Stack key={name} gap={2}>
            {style.order ? (
              <Title {...TYPE[name]}>{SAMPLE}</Title>
            ) : LEVEL[name] ? (
              <Title order={3} {...TYPE.sectionLabel}>
                {SAMPLE}
              </Title>
            ) : (
              <Text component="span" {...TYPE[name]}>
                {SAMPLE}
              </Text>
            )}
            <Text size="sm">{name}</Text>
            <Text size="sm" c="dimmed">
              {`size ${facts.size} · line height ${facts.lineHeight} · weight ${facts.weight} · spacing ${facts.spacing}`}
            </Text>
            <Text size="sm">{GUIDELINE.values.styles[name]}</Text>
          </Stack>
        );
      })}
    </Stack>
  );
}

/** Every colour role a screen reads, each with the value the app writes for the chosen colour and what it is for. */
export function Roles() {
  const theme = useMantineTheme();
  const written = credoVariables(theme).variables;
  const row = (role: RoleName, ground?: string) => (
    <Group key={role} gap="sm" wrap="nowrap" align="flex-start">
      <Paper
        w={24}
        h={24}
        style={{
          flex: 'none',
          background: ground
            ? `linear-gradient(var(--credo-${role}), var(--credo-${role})), var(${ground})`
            : `var(--credo-${role})`,
          border: '1px solid var(--credo-border)',
        }}
      />
      <Text size="sm">{role}</Text>
      <Text size="sm" c="dimmed">
        {written[`--credo-${role}`]}
      </Text>
      <Text size="sm">{GUIDELINE.values.roles[role]}</Text>
    </Group>
  );
  return (
    <Stack gap={4}>
      {(Object.keys(ROLES) as RoleName[]).map((role) => row(role))}
      {ON_BRAND.map((role) => row(role))}
      {(Object.keys(HEADER_WASHES) as RoleName[]).map((role) => row(role, '--credo-header-ground'))}
      {(Object.keys(MENU_WASHES) as RoleName[]).map((role) => row(role, '--credo-menu-gradient'))}
    </Stack>
  );
}

/** The nine department colours of the chosen colour, each a swatch of its variable (`--credo-dept-<slot>`) with its slot number: a department keeps its slot, so the first nine never share a colour. */
export function Departments() {
  return (
    <Stack gap={4}>
      <Text size="sm">
        Nine colours made from the company's colour, one a department by its slot, 1 to 9.
      </Text>
      <Group gap="xs">
        {Array.from({ length: 9 }, (_, at) => (
          <Stack key={at} gap={2} align="center">
            <Paper w={40} h={40} bg={`var(--credo-dept-${at + 1})`} style={{ flex: 'none' }} />
            <Text size="sm">{at + 1}</Text>
          </Stack>
        ))}
      </Group>
    </Stack>
  );
}

/** The four meanings a colour carries, each drawn in its filled shade with the variable that draws it and what it is for. */
export function Tones() {
  return (
    <Stack gap={4}>
      <Notes about="tones" />
      {(Object.keys(TONES) as (keyof typeof TONES)[]).map((tone) => (
        <Group key={tone} gap="sm" wrap="nowrap" align="flex-start">
          <Paper
            w={24}
            h={24}
            bg={`var(--mantine-color-${TONES[tone]}-filled)`}
            style={{ flex: 'none' }}
          />
          <Text size="sm">{tone}</Text>
          <Text size="sm" c="dimmed">
            {`var(--mantine-color-${TONES[tone]}-filled)`}
          </Text>
          <Text size="sm">{GUIDELINE.values.tones[tone]}</Text>
        </Group>
      ))}
    </Stack>
  );
}

/** One row of a value table: the name, what it is as a number, a sample drawn from it, and what it is for. */
function ValueRow({
  name,
  value,
  sample,
  use,
}: {
  name: string;
  value: string;
  sample?: ReactNode;
  use: string;
}) {
  return (
    <Group gap="sm" wrap="nowrap" align="flex-start">
      <Text size="sm" w={96} style={{ flex: 'none' }}>
        {name}
      </Text>
      <Text size="sm" c="dimmed" w={64} style={{ flex: 'none' }}>
        {value}
      </Text>
      {sample}
      <Text size="sm">{use}</Text>
    </Group>
  );
}

const names = <T extends object>(table: T) => Object.keys(table) as (keyof T & string)[];

/** The spacing steps, each drawn as a bar of its size, with what it separates. */
export function Spacing() {
  return (
    <Stack gap={4}>
      {names(SPACING).map((step) => (
        <ValueRow
          key={step}
          name={step}
          value={SPACING[step]}
          sample={
            <Paper
              h={8}
              bg="var(--credo-brand-line)"
              style={{ width: SPACING[step], flex: 'none' }}
            />
          }
          use={GUIDELINE.values.spacing[step]}
        />
      ))}
    </Stack>
  );
}

/** The widths, each with what it is the width of. */
export function Widths() {
  return (
    <Stack gap={4}>
      <Notes about="widths" />
      {names(WIDTHS).map((use) => (
        <ValueRow
          key={use}
          name={use}
          value={`${WIDTHS[use]} px`}
          use={GUIDELINE.values.widths[use]}
        />
      ))}
    </Stack>
  );
}

/** The icon sizes, each drawn at its size, with where it sits. */
export function Icons() {
  return (
    <Stack gap={4}>
      <Notes about="icons" />
      {names(ICON_SIZES).map((place) => (
        <ValueRow
          key={place}
          name={place}
          value={`${ICON_SIZES[place]} px`}
          sample={<IconBuilding size={ICON_SIZES[place]} style={{ flex: 'none' }} />}
          use={GUIDELINE.values.icons[place]}
        />
      ))}
    </Stack>
  );
}

/** The corners and the shadows, each drawn on a tile, with what it is for. */
export function Shapes() {
  return (
    <Stack gap={4}>
      {names(RADII).map((step) => (
        <ValueRow
          key={step}
          name={step}
          value={RADII[step]}
          sample={<Paper w={24} h={24} radius={step} withBorder style={{ flex: 'none' }} />}
          use={GUIDELINE.values.corners[step]}
        />
      ))}
      {(Object.keys(GUIDELINE.values.shadows) as ShadowName[]).map((name) => (
        <ValueRow
          key={name}
          name={name}
          value="shadow"
          sample={
            <Paper
              w={24}
              h={24}
              style={{ flex: 'none', boxShadow: `var(--mantine-shadow-${name})` }}
            />
          }
          use={GUIDELINE.values.shadows[name]}
        />
      ))}
    </Stack>
  );
}

/** An instant the Formats state writes as a day and a time: a fixed one, so no sample holds today's. */
const SAMPLE_INSTANT = Date.UTC(2026, 10, 22, 13, 5, 9);

/** What each kind of text is written by and where it lives, each with what it writes now in the picked language: a price and a number's marks, a day, a time. */
export function Formats() {
  const { t } = useTranslation();
  const language = useLanguage();
  const marks = marksOf(language);
  const written: Record<FormatName, string[]> = {
    money: [
      t('orders.money', { amount: priceOf(1250000, language) }),
      `1${marks.group}250${marks.group}000${marks.decimal}5`,
    ],
    date: [dayOf(SAMPLE_INSTANT, language)],
    time: [timeOf(SAMPLE_INSTANT, language)],
  };
  return (
    <Stack gap={4}>
      <Notes about="formats" />
      {(Object.keys(GUIDELINE.values.formats) as FormatName[]).map((format) => (
        <ValueRow
          key={format}
          name={format}
          value=""
          sample={
            <Group gap="xs" wrap="nowrap" style={{ flex: 'none' }}>
              {written[format].map((text) => (
                <Text key={text} size="sm" fw={WEIGHTS.emphasis}>
                  {text}
                </Text>
              ))}
            </Group>
          }
          use={GUIDELINE.values.formats[format]}
        />
      ))}
    </Stack>
  );
}

/** The weights, each drawn at its weight, with what it is for. */
export function Weights() {
  return (
    <Stack gap={4}>
      {names(WEIGHTS).map((role) => (
        <ValueRow
          key={role}
          name={role}
          value={String(WEIGHTS[role])}
          sample={
            <Text size="sm" fw={WEIGHTS[role]} style={{ flex: 'none' }}>
              Sample
            </Text>
          }
          use={GUIDELINE.values.weights[role]}
        />
      ))}
    </Stack>
  );
}

/** The sizes a prop and a stylesheet both draw, each with what it is for. */
export function Sizes() {
  return (
    <Stack gap={4}>
      {names(SIZES).map((place) => (
        <ValueRow
          key={place}
          name={place}
          value={`${SIZES[place]} px`}
          use={GUIDELINE.values.sizes[place]}
        />
      ))}
    </Stack>
  );
}
