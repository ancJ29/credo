import { Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { TYPE } from '../../design-system/tokens';
import classes from './CustomerBox.module.css';

/** See its gallery entry. */
export function CustomerBox({
  letters,
  name,
  lines,
  end,
  acts,
}: {
  letters: string;
  name: ReactNode;
  lines: string[];
  end?: ReactNode;
  acts?: ReactNode;
}) {
  const whole = acts !== undefined;
  return (
    <div className={classes.box} data-part="customer-card">
      <div className={whole ? `${classes.top} ${classes.whole}` : classes.top}>
        <div aria-hidden className={classes.letters}>
          {letters}
        </div>
        <Stack gap={0} className={classes.words}>
          <Text {...TYPE.bodyStrong} component="div" className={classes.wrap}>
            {name}
          </Text>
          {lines.map((line) => (
            <Text key={line} {...TYPE.caption} className={classes.wrap}>
              {line}
            </Text>
          ))}
        </Stack>
        {end}
      </div>
      {acts}
    </div>
  );
}
