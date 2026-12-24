import { Paper, Stack, Title } from '@mantine/core';
import { IconPhone } from '@tabler/icons-react';
import { createContext, type ReactNode, useContext } from 'react';
import { ICON_SIZES, PHONE_QUERY, TOKENS, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { Fold } from '../atoms/Fold';
import { IconAction } from '../atoms/IconAction';
import { SectionTitle } from '../molecules/SectionTitle';

/** The call of a folded row's number: the words naming it and its `tel:` address. */
type Call = { label: string; href: string };

// What a record's page says once for every section of it: whether it is edited, the sections a save changed and the words of an empty section's line.
type Sections = {
  editing: boolean;
  folding: boolean;
  keptOpen: readonly string[];
  nothing?: string;
};
const RecordSectionsContext = createContext<Sections | null>(null);

/** A bordered block: a section title over what it holds. No edit mode. Given `asWritten`, the title is a record’s own name (data): the card draws it as written, in `TYPE.rowTitle`, never in capitals, and with no icon. Given `record`, the section is one of a record’s page: on a phone it is the register's open row, its title in `TYPE.rowTitle` (sentence case, still a level-3 heading) over what it holds with a thin line under it edge to edge (`unlined` draws none, where what it holds ends in a line of its own), no fold, no small capitals, tile or padding box; from 768 it is the card. Given `plain`, it is drawn plain at every width, its title in small grey capitals over what it holds, for a section that already sits inside a frame of its own (a fold), so the frames are not nested. Given `fold`, on a phone the section is a record's register row (`record` too): its title row is a press of 44 px that opens and closes what it holds, the rows one ruled list with no gap, each title in sentence case (`TYPE.rowTitle`); `bare` draws it with no title and no fold, open, where the tab already names it; a tablet and a PC are unchanged. Its fold is what `RecordSections` sets once: open while the record is edited (unless `RecordSections` folds the edit, then it is closed until pressed, and a section whose box is refused, `failed`, opens and stays as chosen), open where a save changed it (`fold` names it by its id; `true` names none), and `line` is its grey line, the `nothing` words of `RecordSections` in italic where it is empty; outside `RecordSections` nothing is edited or kept. Given `call` (the words and the `tel:` address of the number the line says), the folded row draws a call glyph after its number (`Fold`); the line is drawn only while the row is folded. */
export function SectionCard({
  icon,
  title,
  asWritten,
  children,
  record: isRecord,
  plain,
  bare,
  fold,
  line,
  call,
  failed,
  unlined,
}: {
  icon?: ReactNode;
  title: string;
  asWritten?: boolean;
  children: ReactNode;
  record?: boolean;
  plain?: boolean;
  bare?: boolean;
  fold?: string | true;
  line?: string;
  call?: Call;
  failed?: boolean;
  unlined?: boolean;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const sections = useContext(RecordSectionsContext);
  const none = line === '';
  const folded = fold !== undefined;
  const record = folded || isRecord;
  const startOpen = typeof fold === 'string' && (sections?.keptOpen.includes(fold) ?? false);
  if (folded && phone) {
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
          open={sections?.editing && !sections.folding}
          startOpen={startOpen}
          reveal={failed}
          line={none ? sections?.nothing : line}
          lineEmpty={none && sections?.nothing !== undefined}
          call={
            call && (
              <IconAction
                label={call.label}
                icon={<IconPhone size={ICON_SIZES.button} />}
                href={call.href}
              />
            )
          }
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
        style={unlined ? undefined : { borderBottom: '1px solid var(--credo-border)' }}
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
        {asWritten ? (
          <Title order={3} {...TYPE.rowTitle}>
            {title}
          </Title>
        ) : (
          <SectionTitle icon={icon} label={title} />
        )}
        {children}
      </Stack>
    </Paper>
  );
}

/** Sets the fold of every `SectionCard fold` inside it, once: `editing` holds each open (no arrow), unless `foldEditing` (a record's page on a phone; the new order's stages do not) keeps them folded while edited, each pressed open by the person, `keptOpen` names the sections a save changed, drawn open after it, and `nothing` are the words of the grey line of a section that holds nothing. A record's page draws its tabs inside it. */
export function RecordSections({
  editing,
  foldEditing = false,
  keptOpen = [],
  nothing,
  children,
}: {
  editing: boolean;
  foldEditing?: boolean;
  keptOpen?: readonly string[];
  nothing?: string;
  children: ReactNode;
}) {
  return (
    <RecordSectionsContext.Provider value={{ editing, folding: foldEditing, keptOpen, nothing }}>
      {children}
    </RecordSectionsContext.Provider>
  );
}
