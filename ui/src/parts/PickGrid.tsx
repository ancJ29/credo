import { type Language } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { PHONE_QUERY } from '../design-system/tokens';
import { numberOf } from '../number';
import { type Grid, readGrid } from '../pickGrid';
import { useMatches } from '../useMatches';
import { PickTable } from './PickTable';

/**
 * The window a picked line's figures are typed in, over a correction or a give: the line's table (`PickTable`) under
 * the product's name. The texts are the caller's, which keeps them; its main press says the sum and waits while no box
 * holds a figure or one is wrong.
 */
export function PickGrid({
  grid,
  title,
  code,
  unit,
  adding,
  texts,
  onTexts,
  picks,
  locked = false,
  most,
  onDone,
  onCancel,
}: {
  grid: Grid;
  /** The product's name and code, and its unit, which the sum is said in. */
  title: string;
  code: string;
  unit: string;
  /** The order holds no line of the product yet. */
  adding: boolean;
  texts: Record<string, string>;
  onTexts: (texts: Record<string, string>) => void;
  /** The company's ready numbers. */
  picks: readonly number[] | undefined;
  /** The order can no longer be changed: the main waits. */
  locked?: boolean;
  /** What is left in each box, by its id: a give's grid, where more is wrong and nothing at all is allowed. */
  most?: Record<string, number> | undefined;
  onDone: (read: ReturnType<typeof readGrid>) => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = useMatches(null, PHONE_QUERY);
  const read = readGrid(grid, texts, language, most);
  const sum = `${numberOf(read.sum, language)} ${unit}`;
  return (
    <Dialog
      opened
      onClose={onCancel}
      title={title}
      subject={code}
      wide
      hold
      // a phone opens with no box focused: no keyboard over the grid
      quiet={phone}
      acts={{
        main: {
          label: t(adding ? 'orders.pickAdd' : 'orders.pickDone', { sum }),
          disabled: locked || !read.ready,
          onClick: () => onDone(read),
        },
        others: [{ label: t('parts.cancel'), onClick: onCancel }],
      }}
    >
      {/* what the window's focus trap takes on a phone, in place of the first box */}
      {phone && <div tabIndex={-1} data-autofocus />}
      <PickTable grid={grid} texts={texts} onTexts={onTexts} picks={picks} most={most} />
    </Dialog>
  );
}
