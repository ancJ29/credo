import type { CustomField, DeliveryRequest } from '@credo/shared';
import { useListFields } from '../listFields';
import type { PageProps } from '../page';
import { type OwnSource, RecordOwn } from './RecordOwn';

/** The fields a delivery note's pages read: those of its order's still ticked "on the note", then its own. */
export type NoteFields = {
  order: readonly CustomField[];
  note: readonly CustomField[];
  /** The products' own, whose options order the columns of a picked line's table. */
  goods?: readonly CustomField[] | undefined;
};

export function useNoteFields(page: PageProps): NoteFields {
  return {
    order: useListFields('orders', page).fields.filter((field) => field.onNote === true),
    note: useListFields('deliveries', page).fields,
    goods: useListFields('products', page).fields,
  };
}

/** Each list of fields with what holds its values on a note: the order's, as the note copied them, then the
 * note's own. */
export const noteSources = (
  fields: NoteFields,
  request: { extra: DeliveryRequest['extra']; order: Pick<DeliveryRequest['order'], 'extra'> },
): OwnSource[] => [
  { fields: fields.order, extra: request.order.extra ?? {} },
  { fields: fields.note, extra: request.extra },
];

/** A delivery note's own values read, on its page: nothing where it holds none and there is no act. */
export function NoteOwn({
  page,
  request,
  titled,
  act,
}: {
  page: PageProps;
  request: DeliveryRequest;
  titled?: boolean;
  act?: { words: string; onPress: () => void } | undefined;
}) {
  const fields = useNoteFields(page);
  return <RecordOwn sources={noteSources(fields, request)} titled={titled} act={act} />;
}
