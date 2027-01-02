import {
  addQuantities,
  type Customer,
  type DeliveryRequest,
  filledFrom,
  type Language,
  type OrderLine,
  phoneShown,
  type PicksTable,
  picksTable,
} from '@credo/shared';
import { shownDay } from './day';
import { textIn } from './listSheet';
import { numberOf, toCollectShown } from './number';
import { noteSources, type NoteFields } from './parts/NoteOwn';
import { ownHeld } from './parts/RecordOwn';

/** What of a delivery note the paper is made from. The office's memo for the driver and the order's note are the shop's own talk and are not in it. */
export type SlipNote = Pick<
  DeliveryRequest,
  | 'id'
  | 'number'
  | 'day'
  | 'state'
  | 'driver'
  | 'customer'
  | 'lines'
  | 'extra'
  | 'total'
  | 'collect'
  | 'message'
> & { order: Pick<DeliveryRequest['order'], 'number' | 'extra'> };

type SlipLine = {
  code: string;
  name: string;
  /** The line's sizes and colours as a table, none where none was chosen. */
  picks?: PicksTable | undefined;
  quantity: string;
  price?: number | undefined;
  amount?: number | undefined;
};

/** One slip's words and figures: all the paper draws of a note. */
export type Slip = {
  id: string;
  number: string;
  day: string;
  order: string;
  driver: string;
  customer: { name: string; phone: string; address: string };
  fields: { key: string; label: string; value: string }[];
  lines: SlipLine[];
  /** The customer's own words, on the paper of a note with no lines alone: they stand where the lines would. */
  message?: string | undefined;
  /** The quantities added by unit, a text each, in the order the units first come. */
  totals: string[];
  /** Whether the money columns are drawn: the reader sees prices and a line holds one. */
  priced: boolean;
  total?: number | undefined;
  collect?: number | undefined;
};

export type SlipSight = {
  fields: NoteFields;
  /** The customer's record, to fill a waiting note's empty phone or address as its page does; none where the reader may not. */
  record?: Customer | undefined;
  /** A product's code as it is today. */
  codeOf: (line: OrderLine) => string;
  language: Language;
  prices: boolean;
  collects: boolean;
};

export function slipOf(note: SlipNote, sight: SlipSight): Slip {
  const { language, codeOf } = sight;
  const customer =
    note.state === 'waiting' ? filledFrom(note.customer, sight.record) : note.customer;
  const units = new Map<string, number>();
  for (const { unit, quantity } of note.lines) {
    units.set(unit, addQuantities(units.get(unit) ?? 0, quantity));
  }
  const counted = (quantity: number, unit: string) => `${numberOf(quantity, language)} ${unit}`;
  const priced = sight.prices && note.lines.some((line) => line.price !== undefined);
  return {
    id: note.id,
    number: note.number,
    day: shownDay(note.day, language),
    order: note.order.number,
    driver: note.driver.name,
    customer: {
      name: customer.name,
      phone: phoneShown(textIn(customer.extra['phone'])),
      address: textIn(customer.extra['address']),
    },
    fields: noteSources(sight.fields, note).flatMap(({ fields, extra }, at) =>
      ownHeld(fields, extra, language).map(({ field, value }) => ({
        key: `${at}:${field.key}`,
        label: field.label[language],
        value,
      })),
    ),
    lines: note.lines.map((line) => ({
      code: codeOf(line),
      name: line.name,
      picks: line.picks && picksTable(line.picks, language, sight.fields.goods),
      quantity: counted(line.quantity, line.unit),
      ...(priced ? { price: line.price, amount: line.amount } : {}),
    })),
    message: note.lines.length === 0 ? note.message?.text : undefined,
    totals: [...units].map(([unit, quantity]) => counted(quantity, unit)),
    priced,
    total: priced ? note.total : undefined,
    collect: sight.collects ? toCollectShown(note) : undefined,
  };
}
