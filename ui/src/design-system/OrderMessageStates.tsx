import { Stack, Text } from '@mantine/core';
import { OrderMessage } from '../parts/OrderMessage';

/** A customer's words of the gallery's own, as long as a shop's customer may send. */
const LINES = [
  '10 áo bra đen S M L mỗi size 20',
  '5 áo khoác gió 2 lớp đen M',
  'giao trước 3 giờ chiều, gọi anh Quân khi tới',
];
const SHORT = { text: LINES.join('\n') };
const LONG = { text: Array.from({ length: 10 }, () => LINES.join('\n')).join('\n') };

function Sample({
  count = 0,
  message,
  type,
}: {
  count?: number;
  message?: { text: string };
  type?: boolean;
}) {
  return (
    <Stack p="md" maw={390}>
      <OrderMessage count={count} message={message} onType={type ? () => undefined : undefined}>
        <Text>Áo bra thể thao nữ · 100 cái</Text>
      </OrderMessage>
    </Stack>
  );
}

export const OrderMessageStates = [
  { name: 'Nothing sent', node: <Sample /> },
  { name: 'A text, with the press that types the products', node: <Sample message={SHORT} type /> },
  { name: 'A long text', node: <Sample message={LONG} /> },
  { name: 'Lines, the text in a fold', node: <Sample count={1} message={SHORT} /> },
];
