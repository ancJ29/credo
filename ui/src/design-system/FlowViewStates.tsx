import { DEFAULT_LINE, type Line } from '@credo/shared';
import { Stack } from '@mantine/core';
import { type ComponentProps, useState } from 'react';
import { StepSheet } from '../parts/StepSheet';
import { FlowView } from '../parts/FlowView';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';

/** The gallery's own sample of a shop's line: names of its own, the goods held from the confirm and gone as they leave, an order that reads another name than its delivery. */
const SAMPLE_LINE: Line = {
  confirmed: { word: { vi: 'Chờ soạn hàng', en: 'To prepare' } },
  steps: [
    {
      key: 'packed',
      word: { vi: 'Đã soạn hàng', en: 'Packed' },
      act: { vi: 'Soạn xong', en: 'Packed' },
      colour: 'hue-5',
    },
  ],
  given: { note: { word: { vi: 'Chờ lấy hàng', en: 'To pick up' } } },
  left: {
    note: {
      word: { vi: 'Đang giao', en: 'On its way' },
      act: { vi: 'Bắt đầu giao', en: 'Start delivery' },
      colour: 'hue-3',
    },
    order: { word: { vi: 'Đang giao', en: 'On its way' } },
  },
  delivered: { order: { word: { vi: 'Hoàn tất', en: 'Done' } } },
  stock: { hold: 'confirmed', out: 'left' },
};

const shown = (props: ComponentProps<typeof FlowView>) => (
  <Stack p="md">
    <FlowView {...props} />
  </Stack>
);

/** The page of a company's line in its states. */
export const FlowViewStates = [
  { name: 'A company that set nothing', node: shown({ line: DEFAULT_LINE }) },
  { name: 'A line of its own', node: shown({ line: SAMPLE_LINE }) },
  { name: 'A company that keeps no stock', node: shown({ line: SAMPLE_LINE, stockKept: false }) },
  { name: 'With the keys', node: shown({ line: SAMPLE_LINE, keys: true }) },
  { name: 'Each step opens its sheet', node: shown({ line: SAMPLE_LINE, onEdit: () => {} }) },
  {
    name: 'A line of its own, on a phone',
    node: shown({ line: SAMPLE_LINE, onEdit: () => {} }),
    phone: true as const,
    tall: true as const,
  },
];

const DRAFT = {
  name: { vi: 'Đã soạn hàng', en: 'Packed' },
  act: { vi: 'Soạn xong', en: 'Packed' },
  hint: { vi: 'Chuyển sang Đã soạn hàng', en: 'Move to Packed' },
  colour: 'hue-5' as const,
};

/** A press that opens the sheet over an invented step; "Lưu" and "Đóng" close it. */
function Sheet({
  name,
  ...props
}: { name: string } & Pick<ComponentProps<typeof StepSheet>, 'languages' | 'keys' | 'problem'>) {
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  return (
    <Stack p="md" align="flex-start">
      <ActionButton meaning="other" onClick={() => setOpened(true)}>
        {name}
      </ActionButton>
      {opened && <StepSheet draft={DRAFT} onSave={close} onClose={close} {...props} />}
    </Stack>
  );
}

function Refused() {
  const { t } = useTranslation();
  return <Sheet name="Saved by someone else first" problem={t('setup.conflict')} />;
}

export const StepSheetStates = [
  { name: 'One language', node: <Sheet name="One language" languages={['vi']} /> },
  { name: 'Two languages', node: <Sheet name="Two languages" /> },
  {
    name: 'With the colours’ code names',
    node: <Sheet name="With the colours’ code names" keys />,
  },
  { name: 'Saved by someone else first', node: <Refused /> },
];
