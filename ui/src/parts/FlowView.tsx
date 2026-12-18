import { DEFAULT_FLOW, FLOW_KINDS, type FlowConfig } from '@credo/shared';
import { SimpleGrid, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { TYPE, WIDE_QUERY } from '../design-system/tokens';
import type { TurnDepartment } from '../flowView';
import { useMatches } from '../useMatches';
import { FlowPath } from './FlowPath';

/** Whether a config runs what a company that set nothing runs. */
const isDefault = (config: FlowConfig) => JSON.stringify(config) === JSON.stringify(DEFAULT_FLOW);

/**
 * A company's statuses, read only: each kind of the flow as a numbered path (`FlowPath`), two cards a row from
 * 1200 and one under another below it, a phone's card being the record's register row. The rules stand at the
 * step that starts them and the goods at the step that holds them, so the page lists none apart. It knows no kind
 * or status by name: it walks the kinds the engine is told of and the config it is given. `keys` shows each
 * status's key beside its word, for the one who writes the file; `departments` lets a status say whose turn it is.
 */
export function FlowView({
  config,
  keys,
  departments,
}: {
  config: FlowConfig;
  keys?: boolean;
  departments?: readonly TurnDepartment[];
}) {
  const { t } = useTranslation();
  const wide = useMatches(null, WIDE_QUERY);
  return (
    <Stack gap="lg">
      {isDefault(config) && <Text {...TYPE.caption}>{t('flow.default')}</Text>}
      <SimpleGrid cols={wide ? 2 : 1} spacing="lg" style={{ alignItems: 'start' }}>
        {Object.keys(FLOW_KINDS).map((kind) => (
          <FlowPath key={kind} kind={kind} config={config} keys={keys} departments={departments} />
        ))}
      </SimpleGrid>
    </Stack>
  );
}
