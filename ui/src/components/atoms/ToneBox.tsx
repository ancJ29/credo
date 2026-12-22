import type { FlowColour } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import type { CSSProperties, ReactNode } from 'react';
import { flowTone, TYPE } from '../../design-system/tokens';
import classes from './ToneBox.module.css';

/** See its gallery entry. */
export function ToneBox({
  stepColour,
  icon,
  title,
  line,
  alert,
  state,
}: {
  stepColour: FlowColour;
  icon: ReactNode;
  title: string;
  line?: string | undefined;
  alert?: boolean;
  state?: string;
}) {
  const tone = flowTone(stepColour);
  return (
    <div
      className={classes.box}
      data-part="status-box"
      data-state={state}
      role={alert ? 'alert' : undefined}
      style={
        {
          '--tone-tint': tone?.tint,
          '--tone-text': tone?.text,
          '--tone-border': tone?.border,
        } as CSSProperties
      }
    >
      <div className={classes.icon}>{icon}</div>
      <Stack gap={2} className={classes.words}>
        <Text {...TYPE.bodyStrong} inherit component="div">
          {title}
        </Text>
        {line !== undefined && (
          <Text inherit component="div">
            {line}
          </Text>
        )}
      </Stack>
    </div>
  );
}
