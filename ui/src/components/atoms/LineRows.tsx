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
  /** How the figure is made up, one text a line under the row's texts (`picksShown`). */
  picks?: string[] | undefined;
};

/** See its gallery entry. */
export function LineRows({ rows, underLine }: { rows: LineRow[]; underLine?: boolean }) {
  return (
    // `underLine`: the rows stand under a line already (a tab's), so the first draws none of its own.
    <Stack gap={0} data-under={underLine || undefined}>
      {rows.map(({ key, name, line, figure, picks }) => (
        <div key={key} className={classes.row} data-picks={picks ? true : undefined}>
          <Stack gap={0} className={classes.name}>
            <Text {...TYPE.bodyStrong}>{name}</Text>
            {line !== undefined && <Text {...TYPE.caption}>{line}</Text>}
          </Stack>
          {figure !== undefined && (
            <Text {...TYPE.bodyStrong} className={classes.figure}>
              {figure}
            </Text>
          )}
          {picks && (
            // the row's whole width, under the name and the figure
            <div className={classes.picks}>
              {picks.map((text) => (
                <Text key={text} className={classes.pickLine}>
                  {text}
                </Text>
              ))}
            </div>
          )}
        </div>
      ))}
    </Stack>
  );
}
