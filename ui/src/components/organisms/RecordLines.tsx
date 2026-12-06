import { Text } from '@mantine/core';
import { PHONE_QUERY, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { DataTable } from '../molecules/DataTable';
import classes from './RecordLines.module.css';

/** A record’s goods read whole: from 768 a table under its headings, the three numbers at the right and the total’s label in the quantity column beside its amount, in bold; on a phone one ruled list edge to edge, each row the name over its grey `each` line with the `sum` at its end, the total last in bold, a long name wrapping, never cut. It takes its words as props. */
export function RecordLines({
  headings,
  lines,
  total,
}: {
  headings: Headings;
  lines: RecordLine[];
  total: Total;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  if (!phone) {
    return (
      <DataTable
        columns={[
          { heading: headings.product },
          { heading: headings.unit },
          { heading: headings.price, number: true },
          { heading: headings.quantity, number: true },
          { heading: headings.amount, number: true },
        ]}
        rows={lines.map(({ key, name, unit, price, quantity, amount }) => ({
          key,
          cells: [name, unit, price, quantity, amount],
        }))}
        total={['', '', '', total.label, total.amount]}
      />
    );
  }
  return (
    <ul className={classes.list} style={{ listStyle: 'none', padding: 0, marginBlock: 0 }}>
      {lines.map(({ key, name, each, sum }) => (
        <li key={key} className={classes.row}>
          <div className={classes.name}>
            <Text>{name}</Text>
            <Text {...TYPE.caption}>{each}</Text>
          </div>
          <Text className={classes.sum}>{sum}</Text>
        </li>
      ))}
      <li className={classes.row}>
        <Text {...TYPE.bodyStrong}>{total.label}</Text>
        <Text {...TYPE.bodyStrong} className={classes.sum}>
          {total.amount}
        </Text>
      </li>
    </ul>
  );
}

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
};
