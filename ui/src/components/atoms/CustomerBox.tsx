import { Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { TYPE } from '../../design-system/tokens';
import classes from './CustomerBox.module.css';

/** See its gallery entry. */
export function CustomerBox({
  letters,
  name,
  lines,
  whole,
  acts,
}: {
  letters: string;
  name: ReactNode;
  lines: string[];
  whole?: string | undefined;
  acts: ReactNode;
}) {
  return (
    <div className={classes.box} data-part="customer-card">
      <div className={classes.top}>
        <div aria-hidden className={classes.letters}>
          {letters}
        </div>
        <Stack gap={0} className={classes.words}>
          <Text {...TYPE.bodyStrong} component="div" className={classes.wrap}>
            {name}
          </Text>
          {lines.map((line) => (
            <Text key={line} {...TYPE.body} className={classes.wrap}>
              {whole && line.includes(whole) ? <Kept line={line} piece={whole} /> : line}
            </Text>
          ))}
        </Stack>
      </div>
      {acts}
    </div>
  );
}

/** A line with `piece` of it (a phone number) held on one line, the rest wrapping as it does. */
function Kept({ line, piece }: { line: string; piece: string }) {
  const at = line.lastIndexOf(piece);
  return (
    <>
      {line.slice(0, at)}
      <span className={classes.whole}>{piece}</span>
      {line.slice(at + piece.length)}
    </>
  );
}
