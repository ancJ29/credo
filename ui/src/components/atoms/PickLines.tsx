import { Group, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { TYPE } from '../../design-system/tokens';
import classes from './PickLines.module.css';

/** See its gallery entry. */
export function PickLines({
  texts,
  totals,
  act,
  inherit,
}: {
  texts: readonly string[];
  /** Each text's own total, said at its end. */
  totals?: readonly string[] | undefined;
  /** What stands beside the last text (“Chọn”). */
  act?: ReactNode;
  /** The words take the size of where they stand (a table's cell). */
  inherit?: boolean | undefined;
}) {
  return texts.map((text, at) => {
    const words = (
      <Text inherit={inherit} className={classes.line}>
        {text}
      </Text>
    );
    const said = totals ? (
      <div key={text} className={classes.totalled}>
        {words}
        <Text inherit={inherit} {...TYPE.bodyStrong} className={classes.total}>
          {totals[at]}
        </Text>
      </div>
    ) : (
      <Text key={text} inherit={inherit} className={classes.line}>
        {text}
      </Text>
    );
    return act && at === texts.length - 1 ? (
      <Group key={text} gap="sm" wrap="wrap">
        {said}
        {act}
      </Group>
    ) : (
      said
    );
  });
}
