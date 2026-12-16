import { DEFAULT_FLOW } from '@credo/shared';
import { Stack } from '@mantine/core';
import { FlowView } from '../parts/FlowView';
import { SAMPLE_FLOW } from './flowSample';

/** The view of a company's statuses and rules in its states: a company that set nothing, one with statuses of its own, the same with their keys (the console's), and the own ones on a phone. */
export const FlowViewStates = [
  {
    name: 'A company that set nothing',
    node: (
      <Stack p="md">
        <FlowView config={DEFAULT_FLOW} />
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
    name: 'With the keys',
    node: (
      <Stack p="md">
        <FlowView config={SAMPLE_FLOW} keys />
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
