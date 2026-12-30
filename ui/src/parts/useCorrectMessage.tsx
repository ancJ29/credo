import { type OrderDoc, sameValue } from '@credo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Fold } from '../components/atoms/Fold';
import { TYPE } from '../design-system/tokens';
import type { Moved } from '../orderFollow';
import { photoStoreOf, sendOrderPhotos } from '../orderPhotos';
import type { PageProps } from '../page';
import { MessagePhotos } from './MessagePhotos';
import { askedMessage, type FormBoxes } from './orderFormState';
import { MessageContent } from './OrderMessage';
import { heldMessage, MessageBox } from './OrderMessageBoxes';
import { useOrderMessage } from './useOrderMessage';

/** The parts of an order the correction's form holds. */
export const inForm = ({ part }: Moved) =>
  part === 'line' || part === 'note' || part === 'message' || part === 'photos';

/** What the customer sent, as the correction's form holds it: the words and the photos of the order form's own box,
 * what a save would ask, and the photos that go before it. `open`: the form is, over `doc`, the order as it is now. */
export function useCorrectMessage(page: PageProps, doc: OrderDoc, open: boolean) {
  const state = useOrderMessage(page, open ? doc : null, {
    noLines: false,
    message: doc.record.message?.text ?? '',
    photos: doc.record.message?.photos ?? [],
  });
  /** A company that takes no orders by message reads what an order holds, and sends none of it. */
  const takes = page.byMessage === true;
  const [sending, setSending] = useState(false);
  /** The last send left a photo on the device, so nothing was saved. */
  const [unsent, setUnsent] = useState(false);
  const { message, photos } = state;

  /** The message the save over `drawn` asks: none where neither words nor photos moved, `null` for neither left. */
  const asks = (drawn: OrderDoc) => {
    const held = drawn.record.message;
    const words = message.trim();
    if (!takes || (words === (held?.text ?? '') && sameValue(photos, held?.photos ?? [])))
      return undefined;
    return askedMessage({ message: words, photos: [...photos] });
  };
  /** The words and photos of the box, as the form's boxes hold them. */
  const boxes: Pick<FormBoxes, 'message' | 'photos'> = {
    ...(message ? { message } : {}),
    ...(photos.length > 0 ? { photos: [...photos] } : {}),
  };
  /** Puts these in the box. */
  const fill = (next: Pick<FormBoxes, 'message' | 'photos'>) => {
    state.setMessage(next.message ?? '');
    state.follow(next.photos ?? []);
  };
  /** A form opened anew says nothing of the last send. */
  const clear = () => setUnsent(false);
  /** The photos the save will name that the order does not, sent and still kept on the device until it is done. Whether
   * all went. */
  const send = async (drawn: OrderDoc) => {
    clear();
    const fresh = (asks(drawn)?.photos ?? []).filter(
      (id) => !drawn.record.message?.photos?.includes(id),
    );
    if (fresh.length === 0) return true;
    setSending(true);
    const left = await sendOrderPhotos(page, drawn.record.id, fresh, { keep: true });
    setSending(false);
    setUnsent(left > 0);
    return left === 0;
  };
  /** The save is done: the device lets the photos go. */
  const saved = () => {
    for (const id of photos) void photoStoreOf(page).remove(id);
  };
  return { state, takes, asks, boxes, fill, clear, send, saved, sending, unsent };
}

/** What the customer sent on the correction's form, where the order holds `drawn.lines`: with none the box stands above
 * the lines, open (`above`), with some it is a closed fold under them. A company that takes no such orders reads what
 * the order holds, above. */
export function CorrectMessage({
  form,
  drawn,
  above,
}: {
  form: ReturnType<typeof useCorrectMessage>;
  drawn: OrderDoc;
  above: boolean;
}) {
  const { t } = useTranslation();
  const { state, takes } = form;
  const { message, lines, id } = drawn.record;
  if (!takes) {
    return (
      above &&
      message && (
        <MessageContent
          message={message}
          photos={<MessagePhotos page={state.page} of={{ order: id }} ids={message.photos} />}
        />
      )
    );
  }
  if (above !== (lines.length === 0)) return null;
  if (above) return <MessageBox state={state} labelled />;
  return (
    <Fold
      title={t('orders.message')}
      titleProps={TYPE.rowTitle}
      line={heldMessage(t, state.message, state.photos.length)}
    >
      <MessageBox state={state} labelled={false} />
    </Fold>
  );
}
