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
  /** How the figure is made up, drawn under the row's texts across its width (`PicksTable`, `PickLines`). */
  picks?: ReactNode;
  /** A line in the warning tone under the grey line. */
  note?: string | undefined;
  /** A line in the warning tone under the picks. */
  after?: string | undefined;
  /** The quantity in the line and the figure is short of what was ordered: said in the warning tone. */
  short?: boolean | undefined;
  /** The row's acts, under its figure at its end. */
  end?: ReactNode;
};

/** See its gallery entry. */
export function LineRows({
  rows,
  underLine,
  more,
  total,
}: {
  rows: LineRow[];
  underLine?: boolean;
  /** The press that draws the next rows, under them and over the total. */
  more?: ReactNode;
  /** The sum under the rows, where `more` stands between them; else it is the last row. */
  total?: Pick<LineRow, 'name' | 'figure'> | undefined;
}) {
  return (
    // `underLine`: the rows stand under a line already (a tab's), so the first draws none of its own.
    <Stack gap={0} role="list" data-under={underLine || undefined}>
      {rows.map(({ key, name, line, figure, picks, note, after, end, short }) => {
        // no `c` where nothing is short: one given as undefined would take the place of the caption's grey
        const tone = short ? { c: 'var(--credo-warning-text)' } : undefined;
        const sum = figure !== undefined && (
          <Text {...TYPE.bodyStrong} className={classes.figure} {...tone}>
            {figure}
          </Text>
        );
        const later = after !== undefined && <Warning text={after} />;
        return (
          <div
            key={key}
            role="listitem"
            className={classes.row}
            data-picks={picks ? true : undefined}
          >
            <Stack gap={0} className={classes.name}>
              <Text {...TYPE.bodyStrong}>{name}</Text>
              {line !== undefined && (
                <Text {...TYPE.caption} {...tone}>
                  {line}
                </Text>
              )}
              {note !== undefined && <Warning text={note} />}
              {!picks && later}
            </Stack>
            {end ? (
              <div className={classes.end}>
                {sum}
                {end}
              </div>
            ) : (
              sum
            )}
            {picks && (
              // the row's whole width, under the name and the figure
              <div className={classes.picks}>
                {picks}
                {later}
              </div>
            )}
          </div>
        );
      })}
      {more && (
        <div role="listitem" className={classes.row}>
          {more}
        </div>
      )}
      {total && (
        <div role="listitem" className={classes.row}>
          <Text {...TYPE.bodyStrong}>{total.name}</Text>
          <Text {...TYPE.bodyStrong} className={classes.figure}>
            {total.figure}
          </Text>
        </div>
      )}
    </Stack>
  );
}

/** A line in the warning tone; one of more than one line keeps its lines. */
function Warning({ text }: { text: string }) {
  return (
    <Text
      size="sm"
      c="var(--credo-warning-text)"
      style={text.includes('\n') ? { whiteSpace: 'pre-line' } : undefined}
    >
      {text}
    </Text>
  );
}
