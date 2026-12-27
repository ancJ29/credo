import { PickGrid } from './PickGrid';
import type { Picking } from './usePicking';

/** The grid of the product being picked, over its form; nothing while none is open. */
export function PickingWindow({
  picking,
  picks,
  locked,
}: {
  picking: Picking;
  /** The company's ready numbers. */
  picks: readonly number[] | undefined;
  locked: boolean;
}) {
  const { open } = picking;
  if (!open) return null;
  return (
    <PickGrid
      key={open.product.id}
      grid={open.grid}
      title={open.product.name}
      code={open.product.code}
      unit={open.product.unit}
      adding={picking.adding}
      texts={open.texts}
      onTexts={picking.type}
      picks={picks}
      locked={locked}
      onDone={picking.done}
      onCancel={picking.cancel}
    />
  );
}
