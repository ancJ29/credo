import type { CustomField } from '@credo/shared';
import { Stack } from '@mantine/core';
import { RecordOwn, useOwnBoxes } from '../parts/RecordOwn';

/** Invented fields of the gallery's own, their names and values long as a company's may be. */
const NAMES = [
  ['Kênh đặt hàng', 'Order channel'],
  ['Số điện thoại người nhận tại chành xe', 'Receiver’s phone at the carrier’s station'],
  ['Địa chỉ giao khác', 'Another delivery address'],
] as const;
const VALUES = [
  'Zalo',
  '0912 345 678',
  '120 Nguyễn Duy Trinh, Bình Trưng Tây, Thủ Đức, TP. Hồ Chí Minh',
];

const fieldsOf = (count: number): CustomField[] =>
  Array.from({ length: count }, (_, at) => {
    const [vi, en] = NAMES[at % NAMES.length];
    return {
      key: `field${at}`,
      label: at < NAMES.length ? { vi, en } : { vi: `${vi} ${at + 1}`, en: `${en} ${at + 1}` },
      kind: 'text' as const,
      options: [],
      inList: false,
    };
  });
const extraOf = (fields: readonly CustomField[]) =>
  Object.fromEntries(fields.map((field, at) => [field.key, VALUES[at % VALUES.length]]));

/** A form's boxes over `count` invented fields, or the values read. */
function Sample({ count, read, open }: { count: number; read?: boolean; open?: boolean }) {
  const fields = fieldsOf(count);
  const own = useOwnBoxes(fields, extraOf(fields));
  return (
    <Stack p="md" maw={960}>
      {read ? (
        <RecordOwn sources={[{ fields, extra: extraOf(fields) }]} titled open={open} />
      ) : (
        <RecordOwn own={own} />
      )}
    </Stack>
  );
}

export const OwnFieldStates = [
  { name: 'No field', node: <Sample count={0} /> },
  { name: 'Three boxes', node: <Sample count={3} /> },
  { name: 'Thirty boxes in a fold', node: <Sample count={30} /> },
  { name: 'Three values read', node: <Sample count={3} read /> },
  { name: 'Thirty values in a fold', node: <Sample count={30} read /> },
  { name: 'Thirty values open', node: <Sample count={30} read open /> },
];
