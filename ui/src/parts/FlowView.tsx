import { DEFAULT_FLOW, FLOW_KINDS, type FlowConfig, sameValue, withoutGoods } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { TYPE } from '../design-system/tokens';
import type { TurnDepartment } from '../flowView';
import { FlowPath } from './FlowPath';
import classes from './FlowPath.module.css';

/** Whether a config runs what a company that set nothing runs (the order of a record's keys says nothing). */
const isDefault = (config: FlowConfig) => sameValue(config, DEFAULT_FLOW);

/**
 * A company's statuses, read only: each kind of the flow as a numbered path (`FlowPath`), two cards a row from
 * 1200 and one under another below it, a phone's card being the record's register row. The rules stand at the
 * step that starts them and the goods at the step that holds them, so the page lists none apart. It knows no kind
 * or status by name: it walks the kinds the engine is told of and the config it is given. `keys` shows each
 * status's key beside its word, for the one who writes the file; `departments` lets a status say whose turn it is;
 * `stockKept` false draws no goods at any step (the company keeps no stock; the config is not changed).
 */
export function FlowView({
  config,
  keys,
  departments,
  stockKept = true,
}: {
  config: FlowConfig;
  keys?: boolean;
  departments?: readonly TurnDepartment[];
  stockKept?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg">
      {isDefault(config) && <Text {...TYPE.caption}>{t('flow.default')}</Text>}
      <div className={classes.cards}>
        {Object.keys(FLOW_KINDS).map((kind) => (
          <FlowPath
            key={kind}
            kind={kind}
            config={stockKept ? config : withoutGoods(config)}
            keys={keys}
            departments={departments}
          />
        ))}
      </div>
    </Stack>
  );
}
