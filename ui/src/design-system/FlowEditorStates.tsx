import { DEFAULT_FLOW, FLOW_KINDS, type FlowConfig, type Language } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { addStatus, draftOf, type FlowDraft, renameStatus } from '../flowEdit';
import type { TurnDepartment } from '../flowView';
import { FlowEditor } from '../parts/FlowEditor';
import {
  ACT_FLOW,
  CONFIRM_FIRST_FLOW,
  COLOUR_FLOW,
  SAMPLE_DEPARTMENTS,
  SAMPLE_FLOW,
  TURN_FLOW,
} from './flowSample';

/** A draft of a config with one status added to the orders' stage where work goes on, named or not. */
const withNew = (config: FlowConfig, name: string): FlowDraft => {
  const added = addStatus(FLOW_KINDS, draftOf(config), 'order', 'confirmed');
  return name === ''
    ? added
    : renameStatus(FLOW_KINDS, added, 'order', 'new-1', { vi: name, en: '' });
};

/** The editor over a draft it keeps itself, as a page keeps one: a status open, and the names already asked for. */
function Held({
  start,
  open: first = null,
  asked,
  languages,
  departments,
  stockKept,
}: {
  start: FlowDraft;
  open?: string | null;
  asked?: readonly string[];
  languages?: readonly Language[];
  departments?: readonly TurnDepartment[];
  stockKept?: boolean;
}) {
  const [draft, setDraft] = useState(start);
  const [open, setOpen] = useState(first);
  return (
    <Stack p="md">
      <FlowEditor
        draft={draft}
        onChange={setDraft}
        open={open}
        onOpen={setOpen}
        asked={asked}
        languages={languages}
        stored={start.config}
        departments={departments}
        stockKept={stockKept}
      />
    </Stack>
  );
}

/** The editor of a company's statuses and rules in its states: a company that set nothing, one with statuses of its own, a status added and named (its three ways added, ticked, each saying why), a name missing, and a status of its own on a phone. */
export const FlowEditorStates = [
  {
    name: 'A company that set nothing',
    node: <Held start={draftOf(DEFAULT_FLOW)} />,
  },
  {
    name: 'Statuses of its own',
    node: <Held start={draftOf(SAMPLE_FLOW)} open="request/picked-up" />,
  },
  {
    name: 'A company that keeps no stock, a status open',
    node: <Held start={draftOf(SAMPLE_FLOW)} open="request/picked-up" stockKept={false} />,
  },
  {
    name: 'Confirming orders first',
    node: <Held start={draftOf(CONFIRM_FIRST_FLOW)} />,
  },
  {
    name: 'Whose turn, a status open',
    node: (
      <Held start={draftOf(TURN_FLOW)} open="order/confirmed" departments={SAMPLE_DEPARTMENTS} />
    ),
  },
  {
    name: 'A colour given, a status open',
    node: (
      <Held start={draftOf(COLOUR_FLOW)} open="order/on-the-way" departments={SAMPLE_DEPARTMENTS} />
    ),
  },
  {
    name: 'A button name given, a status open',
    node: <Held start={draftOf(ACT_FLOW)} open="order/on-the-way" />,
  },
  {
    name: 'A new status open',
    node: <Held start={withNew(SAMPLE_FLOW, 'Đã soạn hàng')} open="order/new-1" />,
  },
  {
    name: 'One name box',
    node: (
      <Held
        start={withNew(SAMPLE_FLOW, 'Đã soạn hàng')}
        open="order/new-1"
        languages={['vi'] as const}
      />
    ),
  },
  {
    name: 'A name missing',
    node: <Held start={withNew(SAMPLE_FLOW, '')} open="order/new-1" asked={['order/new-1']} />,
  },
  {
    name: 'A new status open, on a phone',
    node: <Held start={withNew(SAMPLE_FLOW, 'Đã soạn hàng')} open="order/new-1" />,
    phone: true as const,
    tall: true as const,
  },
];
