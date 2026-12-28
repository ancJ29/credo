import { DEFAULT_LINE, type Line } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StockChoices } from '../parts/StockChoices';

/** A line of the gallery's own with a step goods can be held from. */
const LINE: Line = {
  steps: [{ key: 'packed', word: { vi: 'Đã soạn hàng', en: 'Packed' } }],
  left: DEFAULT_LINE.left,
  stock: { hold: 'confirmed', out: 'left' },
};

/** The choices over an invented line, kept as they are pressed. */
function Sample({ first, problem }: { first: Line; problem?: string }) {
  const [line, setLine] = useState(first);
  return (
    <Stack p="md" maw={960}>
      <StockChoices
        line={line}
        problem={problem}
        onChange={(stock) => {
          const { stock: _was, ...rest } = line;
          setLine(stock ? { ...rest, stock } : rest);
        }}
      />
    </Stack>
  );
}

function Refused() {
  const { t } = useTranslation();
  return <Sample first={LINE} problem={t('setup.conflict')} />;
}

const { stock: _stock, left: _left, ...OFF } = LINE;

export const StockChoicesStates = [
  { name: 'Orders touch no goods', node: <Sample first={OFF} /> },
  { name: 'Held from the confirm, out as they leave', node: <Sample first={LINE} /> },
  {
    name: 'A line that records no leaving',
    node: <Sample first={{ ...OFF, stock: { hold: null, out: 'delivered' } }} />,
  },
  { name: 'Saved by someone else first', node: <Refused /> },
];
