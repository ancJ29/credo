import { Anchor, Divider, Group, Paper, Stack, Text } from '@mantine/core';
import { IconPhone } from '@tabler/icons-react';
import { useId, useState, type ReactNode } from 'react';
import {
  ICON_SIZES,
  PHONE_QUERY,
  ROLES,
  SPACING,
  TYPE,
  WEIGHTS,
  WIDE_QUERY,
} from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { ActionMenu, type MenuAct } from '../atoms/ActionMenu';
import { IconAction } from '../atoms/IconAction';
import { useMatches } from '../atoms/useMatches';
import { DataTable, type Column } from '../molecules/DataTable';
import classes from './RecordList.module.css';

// A quick act of a record: its words and icon, what it does, and whether it is the record’s main act (the filled one).
export type RecordAct = { label: string; icon: ReactNode; onClick: () => void; main?: boolean };

// A cell of the table: one line of words, or several (the first plain, the others dimmed).
export type Cell = string | string[];

// What a one-press card says of a record: its one dimmed line, its one act (the icon at the right), the address that calls it where it has no such act, and a chip that stands in the act's place (a person who left) and dims the card.
export type RecordCard = {
  line: string;
  act?: RecordAct;
  call?: string;
  flag?: ReactNode;
};

// One record of the list: its key; the lead (the avatar), the title with what pressing it does (open the quick view; none leaves the title plain words), tags and the subtitle (a code) that name it; the lines a row or card says under the title; the table’s other cells; its status (none in any record leaves the table no status column); its quick acts; the address that calls it (`tel:` and the number); and the acts of its menu.
export type RecordItem = {
  key: string;
  lead?: ReactNode;
  title: string;
  onOpen?: () => void;
  tags?: ReactNode;
  subtitle: string;
  lines: string[];
  cells: Cell[];
  status?: ReactNode;
  quick: RecordAct[];
  call?: string;
  menu: MenuAct[];
  card?: RecordCard;
};

// The words the list says for itself: the table’s three own headings, and the names of the menu button and the call.
export type RecordWords = {
  person: string;
  status: string;
  acts: string;
  menu: string;
  call: string;
};

/** The records of a list at every width: from 1200 a table (the person, the columns it is given, the status and the quick acts as icons), from 768 one row a record, below 768 one card a record. A row keeps the first quick act and the card words it; the others join the top of the menu. A list that is `compact` draws its phone card as one press: the name, one dimmed line (the record’s `card`) and one act or chip at the right, the whole card opening the record; the menu, the status and the bottom row stay on the wider forms. Each record gives its parts and the list places them, in the same order at every width; a note under the list says what is shown. In the table a column may carry a control after its heading (a column menu), the person’s being `personControl`, and a list given `storeAs` lets each column be resized, the widths kept on this device only. */
export function RecordList({
  words,
  columns,
  personControl,
  storeAs,
  items,
  note,
  compact,
}: {
  words: RecordWords;
  columns: Column[];
  personControl?: ReactNode;
  storeAs?: string;
  items: RecordItem[];
  note?: string[];
  compact?: boolean;
}) {
  const [node, watch] = useState<HTMLDivElement | null>(null);
  const phone = useMatches(node, PHONE_QUERY);
  const wide = useMatches(node, WIDE_QUERY);
  // The record whose menu is open, held here so that a tablet turning, which draws the list in another form, keeps it open.
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const menuOf = ({ quick, menu }: RecordItem, standing: number): MenuAct[] => [
    ...quick.slice(standing),
    ...menu,
  ];
  // Each record's name has an id, and its acts are described by it: the same words ("Approve") in every row say whose row they are to a reader of the screen.
  const base = useId();
  const nameId = (key: string) => `${base}-${key.replace(/\W/g, '_')}`;
  const menuFor = (item: RecordItem, standing: number) => (
    <ActionMenu
      describedBy={nameId(item.key)}
      label={words.menu}
      acts={menuOf(item, standing)}
      opened={menuOpen === item.key}
      onChange={(opened) => setMenuOpen(opened ? item.key : null)}
    />
  );
  // The name starts at the left and stays whole; its tags follow it and wrap under it where there is no room.
  const name = ({ key, onOpen, title, tags }: RecordItem, dimmed?: boolean) => (
    <Group id={nameId(key)} gap={4} wrap="wrap" justify="flex-start" align="center">
      {onOpen ? (
        <Anchor
          component="button"
          type="button"
          underline="never"
          fw={WEIGHTS.emphasis}
          ta="start"
          c={dimmed ? 'dimmed' : undefined}
          // Where the card is one press, this button is stretched over the card.
          className={phone && compact ? classes.press : undefined}
          onClick={onOpen}
        >
          {title}
        </Anchor>
      ) : (
        <Text fw={WEIGHTS.emphasis}>{title}</Text>
      )}
      {tags}
    </Group>
  );
  const withStatus = items.some(({ status }) => status !== undefined);
  const icon =
    (item: RecordItem) =>
    ({ label, icon: mark, onClick, main }: RecordAct) => (
      <IconAction
        key={label}
        label={label}
        icon={mark}
        onClick={onClick}
        main={main}
        describedBy={nameId(item.key)}
      />
    );
  const table = (
    <Paper withBorder style={{ borderColor: ROLES.border }}>
      <DataTable
        storeAs={storeAs}
        columns={[
          { heading: words.person, control: personControl },
          ...columns,
          ...(withStatus ? [{ heading: words.status, oneLine: true }] : []),
          { heading: words.acts, oneLine: true },
        ]}
        rows={items.map((item) => ({
          key: item.key,
          cells: [
            <Group key="person" gap="sm" wrap="nowrap">
              {item.lead}
              <Stack gap={0}>
                {name(item)}
                <Text {...TYPE.caption}>{item.subtitle}</Text>
              </Stack>
            </Group>,
            ...item.cells.map((cell, at) =>
              typeof cell === 'string' ? (
                cell
              ) : (
                <Stack key={at} gap={0}>
                  {cell.map((line, row) => (
                    <Text key={row} size="sm" c={row === 0 ? undefined : 'dimmed'}>
                      {line}
                    </Text>
                  ))}
                </Stack>
              ),
            ),
            ...(withStatus ? [item.status] : []),
            <Group key="acts" gap="xs" wrap="nowrap">
              {item.quick.map(icon(item))}
              {menuFor(item, item.quick.length)}
            </Group>,
          ],
        }))}
      />
    </Paper>
  );
  const rows = (
    <Paper withBorder style={{ borderColor: ROLES.border }}>
      {items.map((item, at) => (
        <div key={item.key} data-testid="record">
          {at > 0 && <Divider />}
          <Group gap="md" p={SPACING.sm} wrap="nowrap" justify="space-between">
            <Group gap="sm" wrap="nowrap" miw={0}>
              {item.lead}
              <Stack gap={0}>
                {name(item)}
                <Text {...TYPE.caption}>{item.lines[0]}</Text>
              </Stack>
            </Group>
            <Group gap="xs" wrap="nowrap">
              {item.status}
              {item.quick.slice(0, 1).map(icon(item))}
              {menuFor(item, 1)}
            </Group>
          </Group>
        </div>
      ))}
    </Paper>
  );
  const cards = (
    <Stack gap="xs">
      {items.map((item) => (
        <Paper
          key={item.key}
          data-testid="record"
          withBorder
          p={SPACING.md}
          style={{ borderColor: ROLES.border }}
        >
          <Stack gap={SPACING.sm}>
            <Group gap="sm" wrap="nowrap" align="flex-start" justify="space-between">
              <Group gap="sm" wrap="nowrap" align="flex-start" miw={0}>
                {item.lead}
                <Stack gap={2}>
                  {name(item)}
                  {item.lines.map((line, row) => (
                    <Text key={row} {...TYPE.caption}>
                      {line}
                    </Text>
                  ))}
                </Stack>
              </Group>
              {menuFor(item, 1)}
            </Group>
            <Divider />
            <Group gap="xs" wrap="nowrap" justify="space-between">
              {item.status}
              <Group gap="xs" wrap="nowrap">
                {item.quick.slice(0, 1).map(({ label, icon: mark, onClick, main }) => (
                  <ActionButton
                    key={label}
                    meaning={main ? 'main' : 'other'}
                    icon={mark}
                    onClick={onClick}
                    describedBy={nameId(item.key)}
                  >
                    {label}
                  </ActionButton>
                ))}
                {item.call !== undefined && (
                  <IconAction
                    framed
                    label={words.call}
                    icon={<IconPhone size={ICON_SIZES.button} />}
                    href={item.call}
                  />
                )}
              </Group>
            </Group>
          </Stack>
        </Paper>
      ))}
    </Stack>
  );
  const pressCards = (
    <Stack gap="xs">
      {items.map((item) => {
        const { line, act, call, flag } = item.card ?? { line: item.lines[0] };
        return (
          <Paper
            key={item.key}
            data-testid="record"
            withBorder
            p={SPACING.sm}
            className={classes.card}
            style={{ borderColor: ROLES.border }}
          >
            <Group gap="sm" wrap="nowrap" justify="space-between">
              <Group gap="sm" wrap="nowrap" miw={0} flex={1}>
                {flag ? <div className={classes.left}>{item.lead}</div> : item.lead}
                <Stack gap={2}>
                  {name(item, flag !== undefined)}
                  <Text {...TYPE.caption}>{line}</Text>
                </Stack>
              </Group>
              <div className={classes.act}>
                {flag ??
                  (act ? (
                    <IconAction
                      label={act.label}
                      icon={act.icon}
                      onClick={act.onClick}
                      describedBy={nameId(item.key)}
                    />
                  ) : call !== undefined ? (
                    <IconAction
                      framed
                      label={words.call}
                      icon={<IconPhone size={ICON_SIZES.button} />}
                      href={call}
                      describedBy={nameId(item.key)}
                    />
                  ) : undefined)}
              </div>
            </Group>
          </Paper>
        );
      })}
    </Stack>
  );
  return (
    <Stack ref={watch} gap="xs">
      {phone ? (compact ? pressCards : cards) : wide ? table : rows}
      {note && note.length > 0 && (
        <Group justify="space-between" gap="xs">
          {note.map((line) => (
            <Text key={line} {...TYPE.caption} fw={WEIGHTS.label}>
              {line}
            </Text>
          ))}
        </Group>
      )}
    </Stack>
  );
}
