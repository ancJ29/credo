import { Group, Paper, Stack, Text, Title } from '@mantine/core';
import { IconPhone } from '@tabler/icons-react';
import { createContext, type ReactNode, useContext } from 'react';
import { ICON_SIZES, PHONE_EITHER_WAY_QUERY, TOKENS, TYPE } from '../../design-system/tokens';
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

/** See its gallery entry. */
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
  lineTwo,
  call,
  failed,
  unlined,
  figure,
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
  lineTwo?: boolean;
  call?: Call;
  failed?: boolean;
  unlined?: boolean;
  figure?: string | undefined;
}) {
  const phone = useMatches(null, PHONE_EITHER_WAY_QUERY);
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
          lineTwo={lineTwo}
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
        pt="md"
        pb={unlined ? 0 : 'md'}
        style={unlined ? undefined : { borderBottom: '1px solid var(--credo-border)' }}
      >
        {figure === undefined ? (
          <Title order={3} {...TYPE.rowTitle}>
            {title}
          </Title>
        ) : (
          <Group justify="space-between" align="baseline" gap="xs">
            <Title order={3} {...TYPE.rowTitle}>
              {title}
            </Title>
            <Text {...TYPE.bodyStrong}>{figure}</Text>
          </Group>
        )}
        {children}
      </Stack>
    );
  }
  if (plain) {
    // `asWritten` in a form's fold: a row title in sentence case over boxes spaced as the form's own.
    return (
      <Stack component="section" gap={asWritten ? undefined : 'xs'} pt="lg">
        <Title order={3} {...(asWritten ? TYPE.rowTitle : TYPE.groupLabel)}>
          {title}
        </Title>
        {children}
      </Stack>
    );
  }
  if (folded && bare) {
    // The tab already names what the card holds: the name stays as the region's own, not drawn.
    return (
      <Paper component="section" withBorder p={TOKENS.cardPadding} aria-label={title}>
        <Stack gap="md">{children}</Stack>
      </Paper>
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
