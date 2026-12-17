import { Anchor, Divider, Group, Paper, Stack, Text } from '@mantine/core';
import { IconPhone } from '@tabler/icons-react';
import { useId, useState, type ReactElement, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  ICON_SIZES,
  PHONE_QUERY,
  ROLES,
  SPACING,
  TYPE,
  WEIGHTS,
  WIDE_QUERY,
} from '../../design-system/tokens';
import { ActionMenu, type MenuAct } from '../atoms/ActionMenu';
import { IconAction } from '../atoms/IconAction';
import type { RowAct } from '../atoms/ListRow';
import { plainPress } from '../../quick';
import { useMatches } from '../../useMatches';
import { DataTable, type Column, leastWidth } from '../molecules/DataTable';
import { GroupedList, type RowGroup } from '../molecules/GroupedList';

// A quick act of a record: its words and icon, what it does, and whether it is the record’s main act (the filled one).
export type RecordAct = { label: string; icon: ReactNode; onClick: () => void; main?: boolean };

// A cell of the table: one line of words, or several (the first plain, the others dimmed).
export type Cell = string | string[] | ReactElement;

// What a record's phone row says where it differs from its other forms, all of it: the lead, the line (or the placeholder said where it is empty), the tag, the acts a left swipe shows, the acts of the action icon’s sheet (none given: the swipe’s) and what a press does.
export type PhoneRow = {
  lead?: ReactNode;
  line?: ReactNode;
  placeholder?: string;
  tag?: ReactNode;
  dim?: boolean;
  acts: RowAct[];
  menu?: MenuAct[];
  onOpen: () => void;
};

// One group of a phone's list: its key, the header's words (none draws no header) and the keys of its records in order.
export type RecordGroup = { key: string; title?: string; keys: string[] };

// One record of the list: its key; the lead (the avatar), the title with what pressing it does (`onOpen` opens the quick view; `to`, an address of the app, makes the title a link a new tab or a copied address can use; given both it is that link and a plain press opens the quick view, a press with Ctrl, Cmd, Shift or Alt or a middle press leaving the address to the browser; none leaves the title plain words), tags and the subtitle (a code) that name it; the line a row or a phone's row says under the title; the table’s other cells; its status (none in any record leaves the table no status column); its quick acts; the address that calls it (`tel:` and the number); and the acts of its menu.
export type RecordItem = {
  key: string;
  lead?: ReactNode;
  title: string;
  onOpen?: () => void;
  to?: string;
  tags?: ReactNode;
  subtitle: string;
  line: string;
  // The tablet's line where it is more than words (a department’s and a position’s words): used instead of `line`.
  head?: ReactNode;
  cells: Cell[];
  status?: ReactNode;
  quick: RecordAct[];
  call?: string;
  // The acts of its "⋯" menu: none draws no "⋯", and a list in which no record has an act or a menu has no acts column.
  menu: MenuAct[];
  row?: PhoneRow;
};

// The words the list says for itself: the table’s three own headings, and the names of the menu button and the call.
export type RecordWords = {
  name: string;
  status: string;
  acts: string;
  menu: string;
  call: string;
};

// The table's own columns start at these widths (px) whatever the rows hold, so a list's two views line up; the name's has room for a full name beside its avatar and never goes under its least.
const PERSON_WIDTH = 200;
const PERSON_LEAST = 190;
const STATUS_WIDTH = 140;
const ACTS_WIDTH = 135;

/** The records of a list at every width: from 1200 a table (the name, the columns it is given, the status and the quick acts as icons), from 768 one row a record, below 768 plain rows (`GroupedList`), one a record, under the headers of `groups` where it is given them (none: one group with no header). A row of the tablet keeps the first quick act, the others joining the top of the menu. A phone's row says the record's lead, its title, its first line and its tag (else its status), a mark and never a control (a switch there would sit inside the row's button: a record that has a switch gives its own `row`); a record with a press opens on it, its quick acts and its call on a left swipe, and one with none opens on a press its acts (the quick acts, then the menu, the dangers last in their tone) in a bottom sheet. A record's own `row` says its phone row where it says other than that. Each record gives its parts and the list places them, in the same order at every width; a note under the list says what is shown. In the table a column may carry a control after its heading (a column menu), the name's being `nameControl`, a table whose columns are `firm` is at least as wide as their start widths and scrolls in its frame, a list given `stickyName` keeps the name in sight while the table scrolls sideways, and a list given `onWidths` lets each column be resized, the page keeping the `widths` on this device only, by each column’s `id` where it has one, so a language switch keeps them. */
export function RecordList({
  words,
  columns,
  nameControl,
  nameWidth = PERSON_WIDTH,
  groups,
  widths,
  onWidths,
  stickyName,
  items,
  note,
}: {
  words: RecordWords;
  columns: Column[];
  nameControl?: ReactNode;
  /** The table's name column starts at this width (px); none: `PERSON_WIDTH`, room for a person's name beside an avatar. */
  nameWidth?: number;
  groups?: RecordGroup[];
  widths?: () => Record<string, number>;
  onWidths?: (widths: Record<string, number>) => void;
  /** The table’s name column stays in sight while the table scrolls sideways, as a list of many columns asks. */
  stickyName?: boolean;
  items: RecordItem[];
  note?: string[];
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
  // A record with no act in the menu has no "⋯": the name alone opens it.
  const menuFor = (item: RecordItem, standing: number) =>
    menuOf(item, standing).length > 0 && (
      <ActionMenu
        describedBy={nameId(item.key)}
        label={words.menu}
        acts={menuOf(item, standing)}
        opened={menuOpen === item.key}
        onChange={(opened) => setMenuOpen(opened ? item.key : null)}
      />
    );
  // The name starts at the left and stays whole; its tags follow it and wrap under it where there is no room.
  const name = ({ key, onOpen, to, title, tags }: RecordItem) => (
    <Group id={nameId(key)} gap={4} wrap="wrap" justify="flex-start" align="center">
      {to !== undefined ? (
        <Anchor
          component={Link}
          to={to}
          underline="never"
          fw={WEIGHTS.emphasis}
          onClick={onOpen ? plainPress(onOpen) : undefined}
        >
          {title}
        </Anchor>
      ) : onOpen ? (
        <Anchor
          component="button"
          type="button"
          underline="never"
          fw={WEIGHTS.emphasis}
          ta="start"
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
  // The acts column is drawn where some record has an act to put in it.
  const withActs = items.some(({ quick, menu }) => quick.length > 0 || menu.length > 0);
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
  // A table with firm columns is at least as wide as their start widths and the table's own, so it scrolls in its frame and squeezes none.
  const needed =
    nameWidth +
    columns.reduce((sum, { width, heading }) => sum + (width ?? leastWidth(heading, false)), 0) +
    (withStatus ? STATUS_WIDTH : 0) +
    (withActs ? ACTS_WIDTH : 0);
  const table = (
    <Paper withBorder style={{ borderColor: ROLES.border }}>
      <DataTable
        least={columns.some(({ firm }) => firm) ? needed : undefined}
        widths={widths}
        onWidths={onWidths}
        stickyFirst={stickyName}
        columns={[
          {
            id: 'person',
            heading: words.name,
            control: nameControl,
            width: nameWidth,
            least: PERSON_LEAST,
          },
          ...columns,
          ...(withStatus
            ? [{ id: 'status', heading: words.status, oneLine: true, width: STATUS_WIDTH }]
            : []),
          ...(withActs
            ? [{ id: 'acts', heading: words.acts, oneLine: true, width: ACTS_WIDTH }]
            : []),
        ]}
        rows={items.map((item) => ({
          key: item.key,
          cells: [
            <Group key="person" gap="sm" wrap="nowrap">
              {item.lead}
              <Stack gap={0}>
                {name(item)}
                {/* A code never splits at its dash. */}
                <Text {...TYPE.caption} style={{ whiteSpace: 'nowrap' }}>
                  {item.subtitle}
                </Text>
              </Stack>
            </Group>,
            ...item.cells.map((cell, at) =>
              typeof cell === 'string' ? (
                cell
              ) : !Array.isArray(cell) ? (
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
            ...(withActs
              ? [
                  <Group key="acts" gap="xs" wrap="nowrap">
                    {item.quick.map(icon(item))}
                    {menuFor(item, item.quick.length)}
                  </Group>,
                ]
              : []),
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
                <Text {...TYPE.caption}>{item.head ?? item.line}</Text>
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
  // One record as a phone's row: its own `row` where it has one, else its lead, title, first line and tag (else status), its quick acts and call on a swipe when a press opens it, or a press that opens its acts in the sheet.
  const rowOf = (item: RecordItem) => {
    if (item.row) return { key: item.key, name: item.title, ...item.row };
    const swipe: RowAct[] = [
      ...(item.onOpen
        ? item.quick.map(({ label, icon: mark, onClick }) => ({ label, icon: mark, onClick }))
        : []),
      ...(item.call === undefined
        ? []
        : [{ label: words.call, icon: <IconPhone size={ICON_SIZES.button} />, href: item.call }]),
    ];
    return {
      key: item.key,
      lead: item.lead,
      name: item.title,
      line: item.line,
      tag: item.tags ?? item.status,
      acts: swipe,
      // A record with no press opens its sheet on the press, so its row has no icon for it.
      menu: item.onOpen ? undefined : [],
      onOpen: item.onOpen ?? (() => setMenuOpen(item.key)),
    };
  };
  const byKey = new Map(items.map((item) => [item.key, item]));
  const phoneGroups: RowGroup[] = (
    groups ?? [{ key: 'all', keys: items.map(({ key }) => key) }]
  ).map(({ key, title, keys }) => ({
    key,
    title,
    // A key no record has is skipped, as a record no group names is.
    rows: keys.flatMap((each) => {
      const item = byKey.get(each);
      return item ? [rowOf(item)] : [];
    }),
  }));
  // The record whose acts the phone's sheet shows: one with no press and no row of its own.
  // It is kept while the sheet closes (its acts still drawn), and the sheet is drawn on a phone before it opens, so Mantine records the row that opened it and gives the focus back to it.
  const [lastOpen, setLastOpen] = useState<string | null>(null);
  if (menuOpen !== null && menuOpen !== lastOpen) setLastOpen(menuOpen);
  const sheeted = items.find(({ key, onOpen, row }) => key === lastOpen && !onOpen && !row);
  return (
    <Stack ref={watch} gap="xs">
      {phone ? <GroupedList groups={phoneGroups} /> : wide ? table : rows}
      {phone && (
        <ActionMenu
          bare
          label={sheeted?.title ?? words.menu}
          acts={sheeted ? menuOf(sheeted, 0) : []}
          opened={sheeted !== undefined && menuOpen === sheeted.key}
          onChange={() => setMenuOpen(null)}
        />
      )}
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
