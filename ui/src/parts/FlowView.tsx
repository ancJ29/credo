import {
  DEFAULT_FLOW,
  FLOW_KINDS,
  type FlowConfig,
  type Language,
  statusWord,
} from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { IconArrowRight } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { StatusBadge, type Status } from '../components/atoms/StatusBadge';
import { DataTable } from '../components/molecules/DataTable';
import { SectionCard } from '../components/organisms/SectionCard';
import { PHONE_QUERY, TOKENS, TYPE } from '../design-system/tokens';
import { flowRows, flowRules, type FlowRow, stageOf } from '../flowView';
import { useStateWord } from '../flow';
import { useMatches } from '../useMatches';

/** Whether a config runs what a company that set nothing runs. */
const isDefault = (config: FlowConfig) => JSON.stringify(config) === JSON.stringify(DEFAULT_FLOW);

/**
 * A company's statuses, which may follow which, and its rules, read only: a section a kind, a table of its
 * statuses (their stage, what may follow, the buttons that leave the stage) that stacks on a phone, then
 * one section of the rules, the ones the code always runs last. It knows no kind or status by name: it
 * walks the kinds the engine is told of and the config it is given. `keys` shows each status's key beside
 * its word, for the one who writes the file.
 */
export function FlowView({ config, keys }: { config: FlowConfig; keys?: boolean }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = useMatches(null, PHONE_QUERY);
  const stateWord = useStateWord();
  const kinds = Object.keys(FLOW_KINDS);
  const kindWord = (kind: string) => t(`flow.kind.${kind}`, { defaultValue: kind });
  const ofWord = (kind: string) => t(`flow.of.${kind}`, { defaultValue: kind });
  const badge = (kind: string, key: string) => (
    <StatusBadge
      status={stageOf(FLOW_KINDS, config, kind, key) as Status}
      word={statusWord(config, kind, key, language)}
    />
  );
  const badges = (kind: string, row: readonly string[]) => (
    <Group gap="xs" wrap="wrap">
      {row.map((key) => (
        <span key={key}>{badge(kind, key)}</span>
      ))}
    </Group>
  );
  const dash = (
    <Text span {...TYPE.caption}>
      —
    </Text>
  );
  const movesOf = (kind: string, row: FlowRow) =>
    row.end ? (
      <Text span {...TYPE.caption}>
        {t('flow.end')}
      </Text>
    ) : row.moves.length > 0 ? (
      badges(kind, row.moves)
    ) : (
      dash
    );
  const buttonsOf = (kind: string, row: FlowRow) =>
    row.buttons.length > 0 ? (
      <Stack gap={4}>
        {row.buttons.map(({ button, lands }) => (
          <Group key={button} gap="xs" wrap="wrap">
            <Text span>{t(`flow.button.${kind}.${button}`, { defaultValue: button })}</Text>
            <IconArrowRight size={14} aria-hidden />
            {badge(kind, lands)}
          </Group>
        ))}
      </Stack>
    ) : (
      dash
    );
  const statusOf = (kind: string, row: FlowRow) => (
    <Group gap="xs" wrap="wrap">
      {badge(kind, row.key)}
      {keys && (
        <Text span {...TYPE.caption} style={TOKENS.codeFace}>
          {row.key}
        </Text>
      )}
    </Group>
  );
  /** Where the goods are at a status, in words: the three of the engine, or an unknown one as written. */
  const goodsOf = (row: FlowRow) =>
    t(`flow.goods.${String(row.goods)}`, { defaultValue: String(row.goods) });
  const kindSection = (kind: string) => {
    const rows = flowRows(FLOW_KINDS, config, kind);
    // a kind that declares goods, whose company has no table: one quiet line in the place of the column
    const goodsKept = config.kinds[kind]?.goods !== undefined;
    const goodsSaid = FLOW_KINDS[kind as keyof typeof FLOW_KINDS].goods !== undefined;
    // A stage is said once, on its first status, and only where it tells something: it holds more than its own status, or the company's word for that one is another.
    const stageSaid = (row: FlowRow) =>
      row.first &&
      (row.inStage > 1 || statusWord(config, kind, row.key, language) !== undefined) &&
      stateWord(row.stage);
    const staged = rows.some((row) => stageSaid(row));
    return (
      <SectionCard key={kind} title={kindWord(kind)} record={phone}>
        {phone ? (
          <Stack gap={0}>
            {rows.map((row) => (
              <Stack
                key={row.key}
                gap={6}
                py="sm"
                style={{ borderTop: '1px solid var(--credo-border)' }}
              >
                {stageSaid(row) && <Text {...TYPE.groupLabel}>{stageSaid(row)}</Text>}
                {statusOf(kind, row)}
                <Group gap="xs" align="flex-start" wrap="nowrap">
                  <Text {...TYPE.caption} w={96}>
                    {t('flow.moves')}
                  </Text>
                  {movesOf(kind, row)}
                </Group>
                <Group gap="xs" align="flex-start" wrap="nowrap">
                  <Text {...TYPE.caption} w={96}>
                    {t('flow.buttons')}
                  </Text>
                  {buttonsOf(kind, row)}
                </Group>
                {goodsKept && (
                  <Group gap="xs" align="flex-start" wrap="nowrap">
                    <Text {...TYPE.caption} w={96}>
                      {t('flow.goods.heading')}
                    </Text>
                    <Text span>{goodsOf(row)}</Text>
                  </Group>
                )}
              </Stack>
            ))}
          </Stack>
        ) : (
          <DataTable
            label={kindWord(kind)}
            columns={[
              ...(staged ? [{ heading: t('flow.stage'), oneLine: true }] : []),
              { heading: t('flow.status') },
              { heading: t('flow.moves') },
              { heading: t('flow.buttons') },
              ...(goodsKept ? [{ heading: t('flow.goods.heading') }] : []),
            ]}
            rows={rows.map((row) => ({
              key: `${kind}-${row.key}`,
              cells: [
                ...(staged ? [stageSaid(row) || ''] : []),
                statusOf(kind, row),
                movesOf(kind, row),
                buttonsOf(kind, row),
                ...(goodsKept ? [goodsOf(row)] : []),
              ],
            }))}
          />
        )}
        {goodsSaid && !goodsKept && <Text {...TYPE.caption}>{t('flow.goods.none')}</Text>}
      </SectionCard>
    );
  };
  const { rules, fixed } = flowRules(FLOW_KINDS, config);
  return (
    <Stack gap="lg">
      {isDefault(config) && <Text {...TYPE.caption}>{t('flow.default')}</Text>}
      {kinds.map(kindSection)}
      <SectionCard title={t('flow.rules')} record={phone}>
        <Stack gap="sm">
          {rules.map(({ key, when, then }) => (
            <Group key={key} gap="xs" wrap="wrap">
              <Text span>{t('flow.when', { kind: ofWord(when.kind) })}</Text>
              {badge(when.kind, when.status)}
              <Text span>{t('flow.then', { kind: ofWord(then.kind) })}</Text>
              {badge(then.kind, then.status)}
            </Group>
          ))}
          {fixed.length > 0 && <Text {...TYPE.caption}>{t('flow.fixed')}</Text>}
          {fixed.map(({ kind, stage }) => (
            <Text key={`${kind}-${stage}`}>
              {t(`flow.always.${kind}.${stage}`, {
                defaultValue: t('flow.alwaysOther', {
                  kind: ofWord(kind),
                  stage: stateWord(stage),
                }),
              })}
            </Text>
          ))}
        </Stack>
      </SectionCard>
    </Stack>
  );
}
