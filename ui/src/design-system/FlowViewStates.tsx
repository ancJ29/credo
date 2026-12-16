import { DEFAULT_FLOW } from '@credo/shared';
import { DEMO_OWN_STATUSES } from '@credo/shared/demo';
import { Stack } from '@mantine/core';
import { FlowView } from '../parts/FlowView';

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
        <FlowView config={DEMO_OWN_STATUSES} />
      </Stack>
    ),
  },
  {
    name: 'With the keys',
    node: (
      <Stack p="md">
        <FlowView config={DEMO_OWN_STATUSES} keys />
      </Stack>
    ),
  },
  {
    name: 'Statuses of its own, on a phone',
    node: (
      <Stack p="md">
        <FlowView config={DEMO_OWN_STATUSES} keys />
      </Stack>
    ),
    phone: true as const,
    tall: true as const,
  },
];
