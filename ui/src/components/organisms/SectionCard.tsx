import { Paper, Stack, Title } from '@mantine/core';
import { createContext, type ReactNode, useContext } from 'react';
import { PHONE_QUERY, TOKENS, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { Fold } from '../atoms/Fold';
import { SectionTitle } from '../molecules/SectionTitle';

// What a record's page says once for every section of it: whether it is edited, the sections a save changed and the words of an empty section's line.
type Sections = { editing: boolean; keptOpen: readonly string[]; nothing?: string };
const RecordSectionsContext = createContext<Sections | null>(null);

/** A bordered block: a section title over what it holds. No edit mode. Given `record`, the section is one of a record’s page: on a phone it is the register's open row, its title in `TYPE.rowTitle` (sentence case, still a level-3 heading) over what it holds with a thin line under it edge to edge, no fold, no small capitals, tile or padding box; from 768 it is the card. Given `plain`, it is drawn plain at every width, its title in small grey capitals over what it holds, for a section that already sits inside a frame of its own (a fold), so the frames are not nested. Given `collapsible`, on a phone its title row is a press of 44 px that opens and closes what it holds, closed when the page opens, and `open` holds it open (while the record is edited, with no arrow); `startOpen` draws it open as a plain fold that can be closed (the sections a save changed); the rows are one ruled list with no gap, each title in sentence case (`TYPE.rowTitle`) over an optional grey `summary` of what it holds while folded (italic with `summaryEmpty`); `bare` draws the section with no title and no fold, open, where the tab already names it; a tablet and a PC are unchanged. Given `fold`, the section is a record's register row on a phone (`record` and `collapsible`) whose fold `RecordSections` sets once: open while the record is edited, open where a save changed it (`fold` names it by its id; `true` names none), and `line` is its grey line, the `nothing` words of `RecordSections` in italic where it is empty; outside `RecordSections` nothing is edited or kept. Given `once` too, the row holds one fact that its `line` already says whole (a note): the line is drawn only while the row is folded, so an open row says it once. */
export function SectionCard({
  icon,
  title,
  children,
  record: isRecord,
  plain,
  collapsible: isCollapsible,
  open: isOpen,
  startOpen: isStartOpen,
  summary: summaryGiven,
  summaryEmpty: emptyGiven,
  bare,
  fold,
  line,
  once,
}: {
  icon?: ReactNode;
  title: string;
  children: ReactNode;
  record?: boolean;
  plain?: boolean;
  collapsible?: boolean;
  open?: boolean;
  startOpen?: boolean;
  summary?: string;
  summaryEmpty?: boolean;
  bare?: boolean;
  fold?: string | true;
  line?: string;
  once?: boolean;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const sections = useContext(RecordSectionsContext);
  const none = line === '';
  const folded = fold !== undefined;
  const record = folded || isRecord;
  const collapsible = folded || isCollapsible;
  const open = folded ? sections?.editing : isOpen;
  const startOpen = folded
    ? typeof fold === 'string' && (sections?.keptOpen.includes(fold) ?? false)
    : isStartOpen;
  const summary = folded ? (none ? sections?.nothing : line) : summaryGiven;
  const summaryEmpty = folded ? none && sections?.nothing !== undefined : emptyGiven;
  if (collapsible && phone) {
    if (bare) {
      return (
        <Stack
          component="section"
          gap="xs"
          pb="md"
          style={{ borderBottom: '1px solid var(--credo-border)' }}
        >
          {children}
        </Stack>
      );
    }
    return (
      <Stack component="section" gap={0}>
        <Fold
          title={title}
          titleProps={TYPE.rowTitle}
          open={open}
          startOpen={startOpen}
          line={summary}
          lineEmpty={summaryEmpty}
          once={once}
          ruled
        >
          <Stack gap="xs" pt="xs" pb="md">
            {children}
          </Stack>
        </Fold>
      </Stack>
    );
  }
  if (record && phone && !plain) {
    // A record's open row on a phone: its title in the register's row title, sentence case, a thin line under it; no fold and no small capitals.
    return (
      <Stack
        component="section"
        gap="xs"
        py="md"
        style={{ borderBottom: '1px solid var(--credo-border)' }}
      >
        <Title order={3} {...TYPE.rowTitle}>
          {title}
        </Title>
        {children}
      </Stack>
    );
  }
  if (plain) {
    return (
      <Stack component="section" gap="xs" pt="lg">
        <Title order={3} {...TYPE.groupLabel}>
          {title}
        </Title>
        {children}
      </Stack>
    );
  }
  return (
    <Paper component="section" withBorder p={TOKENS.cardPadding}>
      <Stack gap="md">
        <SectionTitle icon={icon} label={title} />
        {children}
      </Stack>
    </Paper>
  );
}

/** Sets the fold of every `SectionCard fold` inside it, once: `editing` holds each open (no arrow), `keptOpen` names the sections a save changed, drawn open after it, and `nothing` are the words of the grey line of a section that holds nothing. A record's page draws its tabs inside it. */
export function RecordSections({
  editing,
  keptOpen = [],
  nothing,
  children,
}: {
  editing: boolean;
  keptOpen?: readonly string[];
  nothing?: string;
  children: ReactNode;
}) {
  return (
    <RecordSectionsContext.Provider value={{ editing, keptOpen, nothing }}>
      {children}
    </RecordSectionsContext.Provider>
  );
}
