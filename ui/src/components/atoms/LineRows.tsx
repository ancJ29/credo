import { Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { TYPE } from '../../design-system/tokens';
import classes from './LineRows.module.css';

/** One row: its name, the grey line under it and the figure at its end, each of the last two where there is one. */
export type LineRow = {
  key: string;
  /** The name, or the name as its record's quiet link. */
  name: ReactNode;
  line?: string | undefined;
  figure?: string | undefined;
};

/** See its gallery entry. */
export function LineRows({ rows }: { rows: LineRow[] }) {
  return (
    <Stack gap={0}>
      {rows.map(({ key, name, line, figure }) => (
        <div key={key} className={classes.row}>
          <Stack gap={0} className={classes.name}>
            <Text {...TYPE.bodyStrong}>{name}</Text>
            {line !== undefined && <Text {...TYPE.caption}>{line}</Text>}
          </Stack>
          {figure !== undefined && (
            <Text {...TYPE.bodyStrong} className={classes.figure}>
              {figure}
            </Text>
          )}
        </div>
      ))}
    </Stack>
  );
}
