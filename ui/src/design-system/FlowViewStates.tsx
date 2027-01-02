import { DEFAULT_LINE, type Line } from '@credo/shared';
import { Stack } from '@mantine/core';
import { type ComponentProps, useState } from 'react';
import { ResetAsk, StepSheet } from '../parts/StepSheet';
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

/** The same shop counting its goods: a side step after the counting one for what is short, and its own words for the count. */
const COUNTING_LINE: Line = {
  ...SAMPLE_LINE,
  steps: [
    ...SAMPLE_LINE.steps,
    { key: 'short', word: { vi: 'Thiếu hàng', en: 'Short' }, colour: 'hue-2', aside: true },
    { key: 'boxed', word: { vi: 'Đã đóng thùng', en: 'Boxed' }, icon: 'package' },
  ],
  count: 'packed',
  countAct: { vi: 'Cân bánh, đếm khay rồi dán tem từng hộp', en: 'Weigh and count' },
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
  {
    name: 'Each step opens its sheet',
    node: shown({ line: SAMPLE_LINE, onEdit: () => {}, onAdd: () => {}, onReset: () => {} }),
  },
  { name: 'A line that counts its goods', node: shown({ line: COUNTING_LINE }) },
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
  draft = DRAFT,
  ...props
}: { name: string } & Partial<
  Pick<
    ComponentProps<typeof StepSheet>,
    | 'draft'
    | 'languages'
    | 'keys'
    | 'problem'
    | 'adding'
    | 'onUp'
    | 'onDown'
    | 'removal'
    | 'countGoes'
    | 'offLines'
    | 'unnamedLines'
  >
>) {
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  return (
    <Stack p="md" align="flex-start">
      <ActionButton meaning="other" onClick={() => setOpened(true)}>
        {name}
      </ActionButton>
      {opened && <StepSheet draft={draft} onSave={close} onClose={close} {...props} />}
    </Stack>
  );
}

const EMPTY = { vi: '', en: '' };

const DELIVERY = {
  name: { vi: 'Đang giao', en: 'On its way' },
  act: { vi: 'Bắt đầu giao', en: 'Start delivery' },
  hint: EMPTY,
  colour: 'hue-3' as const,
  orderName: { value: EMPTY, hint: { vi: 'Giữ nguyên bước đang có', en: 'Keeps the step it has' } },
  records: true,
};

/** A press that asks before credo's default is taken again. */
function Reset({ name }: { name: string }) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  return (
    <Stack p="md" align="flex-start">
      <ActionButton meaning="other" onClick={() => setOpened(true)}>
        {name}
      </ActionButton>
      {opened && (
        <ResetAsk
          lines={[t('flow.reset.words'), t('flow.reset.steps')]}
          onConfirm={close}
          onClose={close}
        />
      )}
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
  {
    name: 'A new step',
    node: (
      <Sheet name="A new step" adding draft={{ ...DRAFT, name: EMPTY, act: EMPTY, hint: EMPTY }} />
    ),
  },
  {
    name: 'A step of the shop’s own',
    node: (
      <Sheet
        name="A step of the shop’s own"
        onUp={() => {}}
        onDown={() => {}}
        removal={{ lines: ['Đơn đang ở bước này sẽ hiện là “Mới”.'], onRemove: () => {} }}
      />
    ),
  },
  {
    name: 'A delivery step',
    node: (
      <Sheet
        name="A delivery step"
        draft={DELIVERY}
        offLines={['Không còn bước này nữa.']}
        unnamedLines={['Đơn ở bước này sẽ hiện lại bước trước khi giao.']}
      />
    ),
  },
  {
    name: 'A step that counts goods',
    node: (
      <Sheet
        name="A step that counts goods"
        draft={{
          ...DRAFT,
          icon: 'package',
          ways: {
            aside: false,
            giveFrom: false,
            rest: false,
            count: true,
            countAct: EMPTY,
            countHint: { vi: 'Kiểm hàng', en: 'Count the goods' },
          },
        }}
        onUp={() => {}}
        onDown={() => {}}
        removal={{ lines: ['Nút “Kiểm hàng” sẽ không còn.'], onRemove: () => {} }}
        countGoes={{ down: 'Nút “Kiểm hàng” sẽ không còn.' }}
      />
    ),
  },
  {
    name: 'A step that cannot count',
    node: (
      <Sheet
        name="A step that cannot count"
        draft={{
          ...DRAFT,
          ways: { aside: false, giveFrom: false, rest: false, count: false, countClosed: true },
        }}
      />
    ),
  },
  {
    name: 'A name for an order delivered in part',
    node: (
      <Sheet
        name="A name for an order delivered in part"
        draft={{
          ...DELIVERY,
          alwaysIcon: true,
          icon: 'package-export',
          parted: { vi: 'Giao 1 phần', en: 'In part' },
          partedLook: { colour: 'hue-2', icon: 'truck' },
        }}
      />
    ),
  },
  { name: 'Back to credo’s default', node: <Reset name="Back to credo’s default" /> },
];
