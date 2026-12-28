import { DEFAULT_LINE, type Line, sameValue } from '@credo/shared';
import { Group, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { TYPE } from '../design-system/tokens';
import type { StepRow } from '../lineView';
import { FlowPath, type UnderStep } from './FlowPath';

/**
 * A company's steps as its page shows them: the line as one path (`FlowPath`), and first that it is credo's
 * default, where the company saved no other.
 */
export function FlowView({
  line,
  keys,
  stockKept,
  under,
  onEdit,
  onAdd,
  onReset,
}: {
  line: Line;
  keys?: boolean;
  stockKept?: boolean;
  under?: UnderStep;
  onEdit?: (row: StepRow) => void;
  onAdd?: () => void;
  /** Takes credo's default back; none draws no press. */
  onReset?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Stack gap="lg">
      {sameValue(line, DEFAULT_LINE) && <Text {...TYPE.caption}>{t('flow.default')}</Text>}
      <FlowPath
        line={line}
        keys={keys}
        stockKept={stockKept}
        under={under}
        onEdit={onEdit}
        onAdd={onAdd}
      />
      {onReset && (
        <Group>
          <ActionButton meaning="quietDanger" onClick={onReset}>
            {t('flow.reset.title')}
          </ActionButton>
        </Group>
      )}
    </Stack>
  );
}
