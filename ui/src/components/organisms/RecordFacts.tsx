import { Paper } from '@mantine/core';
import type { ReactNode } from 'react';
import { TOKENS } from '../../design-system/tokens';
import { DetailField, type FieldAct } from '../molecules/DetailField';
import classes from './RecordFacts.module.css';

/** One cell of a record's card: a label and its value (a badge for a choice from a list), its pencil or nothing, or
 * what else stands under the label; `node` is drawn as it is. `wide` takes two columns, `full` the card's whole width. */
export type Fact = { key: string; wide?: boolean; full?: boolean } & (
  | { label: string; value?: ReactNode; badge?: boolean; act?: FieldAct; children?: ReactNode }
  | { node: ReactNode }
);

/** The cells of one subject, a dashed line before the next; `foot` stands under them. */
export type FactGroup = {
  key: string;
  facts: readonly (Fact | false | null | undefined)[];
  foot?: ReactNode;
};

/** A record's facts in one framed card, from 768: two columns, four from 1200. A cell left out leaves no hole, a group
 * with no cell and no foot no line. */
export function RecordFacts({ groups }: { groups: readonly FactGroup[] }) {
  return (
    <Paper withBorder p={TOKENS.cardPadding} className={classes.card} data-part="record-facts">
      {groups.map(({ key, facts, foot }) => {
        const cells = facts.filter((one): one is Fact => !!one);
        if (cells.length === 0 && !foot) return null;
        return (
          <div key={key} className={classes.group}>
            {cells.map((cell) => (
              <div
                key={cell.key}
                className={cell.full ? classes.full : cell.wide ? classes.wide : classes.cell}
              >
                {'node' in cell ? (
                  cell.node
                ) : (
                  <DetailField
                    label={cell.label}
                    value={cell.value}
                    badge={cell.badge}
                    act={cell.act}
                  >
                    {cell.children}
                  </DetailField>
                )}
              </div>
            ))}
            {foot && <div className={classes.full}>{foot}</div>}
          </div>
        );
      })}
    </Paper>
  );
}
