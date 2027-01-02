import { useState } from 'react';
import { PickCard } from '../parts/PickCard';
import { PickTable } from '../parts/PickTable';
import type { Grid } from '../pickGrid';
import { contractOf } from './Contract';
import { NOTHING } from './samples';

/** The sample's colours and sizes, stored data of a sample product's own. */
const COLOURS = ['Đen', 'Trắng', 'Xanh navy'];
const SIZES_FEW = ['M', 'L', 'XL', '2XL'];
const SIZES_MANY = ['S', 'M', 'L', 'XL', '2XL', '3XL'];

const sampleGrid = (colours: readonly string[], sizes: readonly string[]): Grid => ({
  names: ['size', 'màu'],
  keys: ['size', 'colour'],
  blocks: colours.map((colour) => ({
    id: colour,
    name: colour,
    boxes: sizes.map((size) => ({ id: `${colour}-${size}`, name: size, of: { size, colour } })),
  })),
  fixed: {},
});

function TableSample({ colours, sizes }: { colours: readonly string[]; sizes: readonly string[] }) {
  const [texts, setTexts] = useState<Record<string, string>>({
    [`${colours[0]}-${sizes[0]}`]: '20',
    [`${colours[0]}-${sizes[1]}`]: '30',
  });
  return (
    <PickTable
      grid={sampleGrid(colours, sizes)}
      texts={texts}
      onTexts={setTexts}
      picks={[10, 50, 100]}
    />
  );
}

/** A count's boxes, one of them lowered: what was ordered is the most of each, and the short box is marked. */
function CountedSample() {
  const grid = sampleGrid(COLOURS.slice(0, 2), SIZES_FEW);
  const ordered = Object.fromEntries(
    grid.blocks.flatMap((block) => block.boxes.map((box) => [box.id, 10])),
  );
  const [texts, setTexts] = useState<Record<string, string>>(
    Object.fromEntries(Object.keys(ordered).map((id, at) => [id, at === 1 ? '2' : '10'])),
  );
  const marked = Object.keys(ordered).filter((id) => Number(texts[id]) < ordered[id]!);
  return (
    <PickTable grid={grid} texts={texts} onTexts={setTexts} most={ordered} atMost marked={marked} />
  );
}

function CardSample({ open }: { open: boolean }) {
  const [texts, setTexts] = useState<Record<string, string>>({ 'Đen-M': '20' });
  return (
    <PickCard
      name="Áo thun thể thao nam cổ tròn"
      code="AT-01"
      unit="cái"
      quantity={20}
      picked={['Đen: M 20']}
      open={open}
      grid={sampleGrid(COLOURS, SIZES_FEW)}
      texts={texts}
      fields={[]}
      onTexts={setTexts}
      onOpen={NOTHING}
      onAdd={NOTHING}
      onDrop={NOTHING}
    />
  );
}

/** A line's table with its total column, one row alone, a block a colour, and its card open and folded. */
export const PickTableStates = contractOf('PickTable')!.states.map(({ name }) => ({
  name,
  node:
    name === 'A table' ? (
      <TableSample colours={COLOURS} sizes={SIZES_FEW} />
    ) : name === 'One row' ? (
      <TableSample colours={COLOURS.slice(0, 1)} sizes={SIZES_FEW} />
    ) : name === 'Counted short' ? (
      <CountedSample />
    ) : name === 'A block a row' ? (
      <TableSample colours={COLOURS} sizes={SIZES_MANY} />
    ) : (
      <CardSample open={name === 'In its card, open'} />
    ),
  phone: true as const,
}));
