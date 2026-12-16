import type { ReactNode } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColumnChoice } from '../components/molecules/ColumnChoice';
import type { ShownColumns } from '../device';
import {
  choiceAfter,
  choiceDiffers,
  type Chosen,
  drawnColumns,
  type ListColumn,
  ticksOf,
} from '../listColumns';

/** What a list gives the choice of its columns: where this device keeps it (none: it lasts the visit), the columns it declares with the groups of their ticks, the keys a filter or a sort holds (always drawn), and whether the screen is a computer's (the choice is drawn from there alone). */
type Given<Row> = {
  keep: ShownColumns | undefined;
  table: {
    columns: readonly ListColumn<Row>[];
    groups: readonly { key: string; label: string }[];
  };
  held: readonly string[];
  wide: boolean;
};

/** A person's choice of a list's columns, written once for every list: the choice this device kept for the person (read once, when the list is drawn), the columns drawn from it (the list's own on a tablet and a phone), and the button "Cột" with its ticks and its "Về mặc định". `button` takes what a list also clears when a column is unticked (a filter, a sort), given the column's key. */
export function useColumnChoice<Row>({ keep, table, held, wide }: Given<Row>) {
  const { t } = useTranslation();
  const [choice, setChoice] = useState<Chosen>(() => keep?.choice() ?? {});
  const drawn = drawnColumns(table.columns, wide ? choice : {}, held);
  const change = (next: Chosen) => {
    setChoice(next);
    keep?.keep(next);
  };
  const button = (off?: (key: string) => void): ReactNode => (
    <ColumnChoice
      words={{
        button: t('column.pick'),
        name: t('column.pickName'),
        reset: t('column.pickReset'),
      }}
      groups={ticksOf(table.columns, table.groups, drawn)}
      onTick={(key, ticked) => {
        change(
          choiceAfter(
            choice,
            table.columns.find((column) => column.key === key)!,
            ticked,
          ),
        );
        if (!ticked) off?.(key);
      }}
      onReset={choiceDiffers(table.columns, choice) ? () => change({}) : undefined}
    />
  );
  return { drawn, button };
}
