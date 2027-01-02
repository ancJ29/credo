import { figureIn, type Language, type PicksTable as Table } from '@credo/shared';
import { useElementSize } from '@mantine/hooks';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { PRESS, PRESS_PX } from '../../design-system/tokens';
import { PickLines } from '../atoms/PickLines';
import classes from './PicksTable.module.css';

/** The table's widths in px at a press of `PRESS_PX`: the row's name, a column at the least, a row's total, the gap
 * between two columns and a letter or a figure. */
const NAME_PX = 84;
const COLUMN_PX = 36;
const TOTAL_PX = 40;
const GAP_PX = 6;
const LETTER_PX = 8;
/** Before the place is measured: as many columns as a phone's page holds. */
const UNMEASURED_COLUMNS = 5;
/** As many columns as the paper's width holds. */
const PAPER_COLUMNS = 8;

/** See its gallery entry. */
export function PicksTable({
  table,
  language,
  paper,
}: {
  table: Table;
  /** The language its figures and its total’s head are said in; left out, the reader’s. */
  language?: Language | undefined;
  /** Drawn for the paper slip, which is never measured. */
  paper?: boolean | undefined;
}) {
  const { i18n } = useTranslation();
  const said = language ?? (i18n.language as Language);
  const t = i18n.getFixedT(said);
  const { ref: placeRef, width: placeWidth } = useElementSize();
  // the press as this device draws it, so that the columns are counted at its text size
  const { ref: pressRef, width: pressWidth } = useElementSize();
  const { columns, rows, totalled } = table;
  const format = figureIn(said);
  const figure = (quantity: number | undefined) => (quantity === undefined ? '' : format(quantity));
  /** What a row is short of, as its own line: "Thiếu L 8". */
  const missing = (row: Table['rows'][number]) => {
    const cells = columns.flatMap((column, at) => {
      const quantity = row.short?.[at];
      return quantity === undefined ? [] : [`${column}\u00a0${format(quantity)}`];
    });
    return cells.length > 0 ? t('orders.shortCells', { cells: cells.join(', ') }) : undefined;
  };
  const need = () => {
    const widths = columns.map((column, at) => {
      const letters = Math.max(column.length, ...rows.map((row) => figure(row.figures[at]).length));
      return Math.max(COLUMN_PX, letters * LETTER_PX);
    });
    const held = widths.reduce((sum, width) => sum + width, NAME_PX + (totalled ? TOTAL_PX : 0));
    return (held + GAP_PX * (columns.length + (totalled ? 1 : 0))) * scale;
  };
  const scale = (pressWidth || PRESS_PX) / PRESS_PX;
  let fits: boolean;
  if (paper) fits = columns.length <= PAPER_COLUMNS;
  else if (placeWidth === 0) fits = columns.length <= UNMEASURED_COLUMNS;
  else fits = placeWidth >= need();
  return (
    <div ref={placeRef}>
      {!paper && (
        <div ref={pressRef} className={classes.press} style={{ width: PRESS }} aria-hidden />
      )}
      {fits ? (
        <table className={paper ? classes.paper : classes.table} data-picks-table="">
          <thead>
            <tr>
              <td className={classes.name} />
              {/* keyed by place: two values of one line may read the same */}
              {columns.map((column, at) => (
                <th key={at} scope="col" className={classes.column}>
                  {column}
                </th>
              ))}
              {totalled && (
                <th scope="col" className={classes.total}>
                  {t('orders.pickTotal')}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, line) => {
              const said = missing(row);
              return (
                <Fragment key={line}>
                  <tr>
                    <th scope="row" className={classes.name}>
                      {row.name}
                    </th>
                    {columns.map((column, at) => (
                      <td
                        key={at}
                        className={classes.column}
                        data-short={row.short?.[at] !== undefined || undefined}
                      >
                        {figure(row.figures[at])}
                      </td>
                    ))}
                    {totalled && <td className={classes.total}>{figure(row.total)}</td>}
                  </tr>
                  {said !== undefined && (
                    <tr>
                      <td colSpan={columns.length + (totalled ? 2 : 1)} className={classes.missing}>
                        {said}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      ) : (
        <PickLines
          inherit={paper}
          texts={rows.map((row) => {
            const held = columns.flatMap((column, at) => {
              const quantity = row.figures[at];
              // a value and its figure never part
              return quantity === undefined ? [] : [`${column}\u00a0${figure(quantity)}`];
            });
            const said = missing(row);
            return `${row.name}: ${held.join(', ')}${said === undefined ? '' : ` · ${said}`}`;
          })}
          totals={totalled ? rows.map((row) => figure(row.total)) : undefined}
        />
      )}
    </div>
  );
}
