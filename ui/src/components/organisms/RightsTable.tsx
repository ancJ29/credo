import type { PermissionId, PermissionLayer } from '@credo/shared';
import { Checkbox, Group, Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DECISION_ICONS, PermissionChoice, type Decision } from '../atoms/PermissionChoice';
import { Fold } from '../atoms/Fold';
import { Tag } from '../atoms/Tag';
import { ICON_SIZES, PHONE_QUERY, TONES, TYPE, WIDE_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import classes from './RightsTable.module.css';

// One record of the table: its name, how many of its rights are held (a phone's folded line), and a cell an act, a right with its name or none where the act does not exist.
export type RightsRow = {
  area: string;
  title: string;
  count: string;
  cells: ({ id: PermissionId; name: string } | null)[];
};

// What a person's right comes to and where that comes from, said under its choice.
export type Said = { allowed: boolean; from: string };

/** The four records' rights as one table, a row a record and a column an act, an act a record lacks an empty cell: from 768 where a cell is a tick (a department's), from 1200 where it is the three-way choice (a position's, a person's), which does not fit a tablet's column; below, and on a phone, a folded row a record, holding its rights as `line` draws. A department's cell is a tick; a position's or a person's is the three-way choice drawn small, with one line of words above the table saying which icon is which; a person's cell also says what it comes to and where from, in words, never on hover alone. `label` names its choices apart where several stand on a page; `rows` and `acts` are the records and the acts, read from the catalogue; `said` gives, for a person, what a right comes to and where from; `needs` a line under a right granted while the one it needs is refused; `line` a phone’s row of one right, as the lists draw it. */
export function RightsTable({
  label,
  mode,
  layer,
  onChange,
  words,
  rows,
  acts,
  said,
  needs,
  line,
}: {
  label: string;
  mode: 'allow' | 'each';
  layer: PermissionLayer;
  onChange: (id: PermissionId, value: boolean | undefined) => void;
  words: Record<Decision, string>;
  rows: RightsRow[];
  acts: string[];
  said?: (id: PermissionId) => Said;
  needs: (id: PermissionId) => string | undefined;
  line: (id: PermissionId) => ReactNode;
}) {
  const { t } = useTranslation();
  const phone = useMatches(null, PHONE_QUERY);
  const wide = useMatches(null, WIDE_QUERY);
  // The three-way cells need about 150 px each (three 44 px presses below the wide break), so four of them and the record's name do not fit a column of 460 px at 768: they are drawn as a table only from the wide break, and folded rows below it.
  if (phone || (mode === 'each' && !wide))
    return (
      <Stack gap="xs">
        {rows.map(({ area, title, count, cells }) => (
          <Fold key={area} title={title} line={count}>
            <Stack gap="xs">{cells.flatMap((one) => (one ? [line(one.id)] : []))}</Stack>
          </Fold>
        ))}
      </Stack>
    );
  const cell = ({ id, name }: { id: PermissionId; name: string }) => {
    const under = said?.(id);
    const warn = needs(id);
    return (
      <>
        {mode === 'allow' ? (
          <label className={classes.tick}>
            <Checkbox
              aria-label={name}
              checked={layer[id] === true}
              onChange={(event) => onChange(id, event.currentTarget.checked)}
            />
          </label>
        ) : (
          <PermissionChoice
            compact
            label={`${label}: ${name}`}
            value={layer[id] === undefined ? 'follow' : layer[id] ? 'allow' : 'refuse'}
            words={words}
            onChange={(value) => onChange(id, value === 'follow' ? undefined : value === 'allow')}
          />
        )}
        {under && (
          <Stack gap={4} align="center" className={classes.said}>
            <Tag meaning={under.allowed ? 'success' : 'info'}>
              {t(under.allowed ? 'permissions.allowed' : 'permissions.notAllowed')}
            </Tag>
            <Text {...TYPE.caption}>{under.from}</Text>
          </Stack>
        )}
        {warn !== undefined && (
          <Text size="xs" c={TONES.warning}>
            {warn}
          </Text>
        )}
      </>
    );
  };
  return (
    <Stack gap="xs">
      {mode === 'each' && (
        <div className={classes.legend}>
          {(['follow', 'allow', 'refuse'] as const).map((key) => {
            const Icon = DECISION_ICONS[key];
            return (
              <Group key={key} gap={4} wrap="nowrap">
                <Icon size={ICON_SIZES.inline} aria-hidden />
                <Text {...TYPE.caption}>{words[key]}</Text>
              </Group>
            );
          })}
        </div>
      )}
      <table className={classes.table} aria-label={t('permissions.records')}>
        <thead>
          <tr>
            <td />
            {acts.map((act) => (
              <th key={act} scope="col" className={classes.act}>
                {act}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ area, title, cells }) => (
            <tr key={area}>
              <th scope="row" className={classes.record}>
                {title}
              </th>
              {cells.map((one, at) =>
                one === null ? (
                  <td key={acts[at]} aria-label={t('permissions.noAct')} />
                ) : (
                  <td key={one.id} className={classes.cell}>
                    {cell(one)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </Stack>
  );
}
