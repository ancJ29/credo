import { IconCheck } from '@tabler/icons-react';
import { Group } from '@mantine/core';
import type { ReactNode } from 'react';
import { Swatch } from '../components/atoms/Swatch';
import { ICON_SIZES } from './tokens';

/** The colour sample in each size it is drawn, plain and with a tick, a letter or a number standing in it. */
export const SwatchStates: { name: string; node: ReactNode }[] = [
  {
    name: 'Each size',
    node: (
      <Group gap="sm" align="center">
        <Swatch hue="#2f7d6d" place="palette" />
        <Swatch hue="#2f7d6d" place="trigger" />
        <Swatch hue="#2f7d6d" place="choice" />
        <Swatch hue="#2f7d6d" place="tile" />
      </Group>
    ),
  },
  {
    name: 'A tick, a number and a named letter',
    node: (
      <Group gap="sm" align="center">
        <Swatch hue="#2f7d6d" place="choice">
          <IconCheck size={ICON_SIZES.button} stroke={3} aria-hidden />
        </Swatch>
        <Swatch hue="#e3f1ee" ink="#1f5a4d" place="step">
          2
        </Swatch>
        <Swatch hue="#2f7d6d" place="tile" label="Logo">
          A
        </Swatch>
      </Group>
    ),
  },
];
