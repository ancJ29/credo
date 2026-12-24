import { Text } from '@mantine/core';
import { PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { ActionButton } from '../atoms/ActionButton';
import { DataTable } from '../molecules/DataTable';
import classes from './RecordLines.module.css';

/** A record’s goods read whole: from 768 a table under its headings, the three numbers at the right and the total’s label in the quantity column beside its amount, in bold; on a phone one ruled list edge to edge, each row the name over its grey `each` line with the `sum` at its end, the total last in bold, a long name wrapping, never cut. A line may carry a `note` (a line in the warning tone: under the price from 768, under the grey line on a phone) and an `act` (a plain quiet button: the table’s last column from 768, with no heading, under the amount at the row’s end on a phone, 44 px), for the goods of a record being edited. With `rows` the phone’s ruled list is drawn at every width, for goods in a narrow place (a quick view’s panel, 480 px) where a table of five columns would not fit. Given `prices` false the price and amount columns and each row's sum are not drawn, and given `totalShown` false the total is not (a person who does not see prices, but the sum a delivery collects); both default to drawing all, as before. With `unitUnder`, for a card narrower than the table, the unit stands under the name in place of its column and the table takes the card’s width, so that nothing at its end is cut. It takes its words as props. */
export function RecordLines({
  headings,
  lines,
  total,
  rows,
  prices = true,
  totalShown = true,
  unitUnder = false,
}: {
  headings: Headings;
  lines: RecordLine[];
  total: Total;
  rows?: boolean;
  prices?: boolean;
  totalShown?: boolean;
  unitUnder?: boolean;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const acting = lines.some((line) => line.act);
  if (!phone && !rows) {
    return (
      <DataTable
        columns={[
          { heading: headings.product },
          ...(unitUnder ? [] : [{ heading: headings.unit }]),
          ...(prices ? [{ heading: headings.price, number: true }] : []),
          { heading: headings.quantity, number: true },
          ...(prices ? [{ heading: headings.amount, number: true }] : []),
          ...(acting ? [{ heading: '' }] : []),
        ]}
        rows={lines.map(({ key, name, unit, price, quantity, amount, note, act }) => ({
          key,
          cells: [
            ...(unitUnder
              ? [
                  <>
                    {name}
                    <Text {...TYPE.caption}>{unit}</Text>
                  </>,
                ]
              : [name, unit]),
            ...(prices
              ? [
                  note ? (
                    <>
                      {price}
                      <Text size="xs" c="var(--credo-warning-text)">
                        {note}
                      </Text>
                    </>
                  ) : (
                    price
                  ),
                ]
              : []),
            quantity,
            ...(prices ? [amount] : []),
            ...(acting ? [act && <Act act={act} />] : []),
          ],
        }))}
        total={
          totalShown
            ? [
                // the columns before the total's label: the name, the unit's own, and the price's
                ...(unitUnder ? [] : ['']),
                ...(prices ? ['', '', total.label] : [total.label]),
                total.amount,
                ...(acting ? [''] : []),
              ]
            : undefined
        }
        least={unitUnder ? 0 : undefined}
      />
    );
  }
  return (
    <ul className={classes.list} style={{ listStyle: 'none', padding: 0, marginBlock: 0 }}>
      {lines.map(({ key, name, each, sum, note, act }) => (
        <li key={key} className={classes.row}>
          <div className={classes.name}>
            <Text>{name}</Text>
            <Text {...TYPE.caption}>{each}</Text>
            {note && (
              <Text size="sm" c="var(--credo-warning-text)">
                {note}
              </Text>
            )}
          </div>
          <div className={classes.end}>
            {prices && <Text className={classes.sum}>{sum}</Text>}
            {act && <Act act={act} />}
          </div>
        </li>
      ))}
      {totalShown && (
        <li className={classes.row}>
          <Text {...TYPE.bodyStrong}>{total.label}</Text>
          <Text {...TYPE.bodyStrong} className={classes.sum}>
            {total.amount}
          </Text>
        </li>
      )}
    </ul>
  );
}

/** A line’s act: a plain quiet button named by `label`, drawn with its `words`. */
function Act({ act }: { act: LineAct }) {
  return (
    <span className={classes.act}>
      <ActionButton meaning="quiet" label={act.label} onClick={act.onPress}>
        {act.words}
      </ActionButton>
    </span>
  );
}

/** A line’s act: the words it shows, the name it is pressed by and what a press does. */
export type LineAct = { words: string; label: string; onPress: () => void };

/** The table’s five headings. */
export type Headings = {
  product: string;
  unit: string;
  price: string;
  quantity: string;
  amount: string;
};

/** The total’s label and its amount. */
export type Total = { label: string; amount: string };

/** One line of a record’s goods: its cells as a table draws them, and the two phone texts (the grey line under the name, the amount at the row’s end). */
export type RecordLine = {
  key: string;
  name: string;
  unit: string;
  price: string;
  quantity: string;
  amount: string;
  /** The phone’s grey line under the name: the quantity, its unit and its price. */
  each: string;
  /** The phone’s amount at the row’s end, with its unit. */
  sum: string;
  /** A line in the warning tone: under the price from 768, under the grey line on a phone (a price that moved). */
  note?: string;
  /** A plain quiet button: the table’s last column from 768, under the amount at the row’s end on a phone. */
  act?: LineAct;
};
