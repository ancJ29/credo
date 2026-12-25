import { DEFAULT_LINE, flowOfLine } from '@credo/shared';
import { Stack } from '@mantine/core';
import { FlowView } from '../parts/FlowView';
import { ACT_FLOW, CONFIRM_FIRST_FLOW, LIMITED_FLOW, SAMPLE_FLOW, COLOUR_FLOW } from './flowSample';

/** The view of a company's statuses in its states: a company that set nothing, one with statuses of its own, the same with their keys (the console's), one with a way missing in a stage, and the own ones on a phone. */
export const FlowViewStates = [
  {
    name: 'A company that set nothing',
    node: (
      <Stack p="md">
        <FlowView config={flowOfLine(DEFAULT_LINE)} />
      </Stack>
    ),
  },
  {
    name: 'Statuses of its own',
    node: (
      <Stack p="md">
        <FlowView config={SAMPLE_FLOW} />
      </Stack>
    ),
  },
  {
    name: 'A company that keeps no stock',
    node: (
      <Stack p="md">
        <FlowView config={SAMPLE_FLOW} stockKept={false} />
      </Stack>
    ),
  },
  {
    name: 'With the keys',
    node: (
      <Stack p="md">
        <FlowView config={SAMPLE_FLOW} keys />
      </Stack>
    ),
  },
  {
    name: 'Confirming orders first',
    node: (
      <Stack p="md">
        <FlowView config={CONFIRM_FIRST_FLOW} />
      </Stack>
    ),
  },
  {
    name: 'Colours given to its own statuses',
    node: (
      <Stack p="md">
        <FlowView config={COLOUR_FLOW} />
      </Stack>
    ),
  },
  {
    name: 'Button names given to its statuses',
    node: (
      <Stack p="md">
        <FlowView config={ACT_FLOW} />
      </Stack>
    ),
  },
  {
    name: 'A way missing in a stage',
    node: (
      <Stack p="md">
        <FlowView config={LIMITED_FLOW} />
      </Stack>
    ),
  },
  {
    name: 'Statuses of its own, on a phone',
    node: (
      <Stack p="md">
        <FlowView config={SAMPLE_FLOW} keys />
      </Stack>
    ),
    phone: true as const,
    tall: true as const,
  },
];
