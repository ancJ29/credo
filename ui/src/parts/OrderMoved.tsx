import {
  type Customer,
  type CustomField,
  type Language,
  type OrderDoc,
  picksOf,
  picksShown,
  type Product,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { shownDay } from '../day';
import { numberOf } from '../number';
import {
  boxesOf,
  type CustomerPart,
  followOrder,
  gather,
  type LineValue,
  type Moved,
} from '../orderFollow';
import { ownTextsOf } from '../ownTexts';
import { ownValueShown } from '../ownValue';
import { type FormBoxes, unnamedName } from './orderFormState';
import type { useOwnBoxes } from './RecordOwn';

/** The form of an order follows a newer version as it lands (`followOrder`): `draw` puts the boxes that result and
 * the version they now stand on, so that the next save goes over what was shown; `changes` is what to say. */
export function useOrderFollow({
  drawn,
  latest,
  boxes,
  own,
  draw,
  initial = [],
}: {
  drawn: OrderDoc | null;
  latest: OrderDoc | null;
  boxes: FormBoxes;
  /** The boxes of the order's own fields, where the form holds them. */
  own?: ReturnType<typeof useOwnBoxes>;
  draw: (next: FormBoxes, doc: OrderDoc) => void;
  /** What changed while a kept edit was away. */
  initial?: readonly Moved[];
}) {
  const { i18n } = useTranslation();
  const [changes, setChanges] = useState<Moved[]>(() => gather([], initial));
  if (drawn && latest && latest.v !== drawn.v) {
    const step = followOrder(boxesOf(drawn), boxesOf(latest), boxes);
    draw(step.boxes, latest);
    setChanges(gather(changes, step.changes));
    if (own) {
      // only what was typed is kept over their values: a box typed back to what it was shows theirs
      const was = ownTextsOf(i18n.language, own.fields, drawn.record.extra);
      own.reset();
      for (const { key } of own.fields) {
        if (own.texts[key] !== was[key]) own.set(key, own.texts[key]);
      }
    }
  }
  return {
    changes,
    /** Starts over, with what changed while a kept edit was away. */
    start: (next: readonly Moved[] = []) => setChanges(gather([], next)),
  };
}

/** What changed under the person, a line a part as it was and as it is, with what they typed where they had; and
 * that the order can no longer be changed (`locked`), with the form's way out where the form has none of its own. */
export function OrderMoved({
  changes,
  docs,
  products,
  customers = [],
  fields = [],
  productFields = [],
  locked = false,
  correct = false,
  onClose,
}: {
  changes: readonly Moved[];
  /** The orders that name a line's product, the newest first. */
  docs: readonly OrderDoc[];
  products: readonly Product[];
  customers?: readonly Customer[];
  fields?: readonly CustomField[];
  /** The products' own fields, whose words say a picked line's figures. */
  productFields?: readonly CustomField[];
  locked?: boolean;
  /** The order, locked here, is put right with "Sửa đơn" by this person. */
  correct?: boolean;
  onClose?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const none = t('orders.movedNone');
  const day = (value: string) => (value === '' ? none : shownDay(value, language));
  const customer = ({ walkInOn, customerId, buyer }: CustomerPart) =>
    (walkInOn
      ? // a buyer with no name is called as everywhere: "Khách lẻ · 0903-111-001"
        [
          ...(buyer.name || !buyer.phone
            ? [buyer.name, buyer.phone]
            : [unnamedName(t('orders.walkIn'), buyer.phone)]),
          buyer.address,
        ]
          .filter(Boolean)
          .join(' · ')
      : customers.find((one) => one.id === customerId)?.name) || none;
  const product = (id: string) =>
    docs.flatMap((doc) => doc.record.lines).find((line) => line.productId === id)?.name ??
    products.find((one) => one.id === id)?.name ??
    none;
  /** A line's value as it is said: its figures by their values where it was picked, else its quantity. */
  const lineShown = (id: string, value: LineValue | undefined) => {
    if (typeof value === 'object') {
      const held = docs
        .flatMap((doc) => doc.record.lines)
        .find((line) => line.productId === id && line.picks)?.picks;
      const picks = picksOf(value.cells, productFields, held);
      if (picks) return picksShown(picks, language).join(' · ');
    }
    const quantity = typeof value === 'object' ? value.quantity : value;
    return quantity === undefined || Number.isNaN(quantity) ? none : numberOf(quantity, language);
  };
  const photoCount = (ids: readonly string[]) =>
    ids.length === 0
      ? none
      : t(ids.length === 1 ? 'orders.photosCountOne' : 'orders.photosCount', { count: ids.length });
  const said = changes.flatMap((one) => {
    const part = (name: string, shown: (value: never) => string) => [
      {
        key: `${one.part}:${one.id}`,
        text: [
          t('orders.movedPart', {
            part: name,
            was: shown(one.was as never),
            now: shown(one.now as never),
          }),
          ...(one.typed ? [t('orders.movedYours', { mine: shown(one.mine as never) })] : []),
        ].join('. '),
      },
    ];
    switch (one.part) {
      case 'customer':
        return part(t('orders.customer'), customer);
      case 'line':
        return part(product(one.id), (value: LineValue | undefined) => lineShown(one.id, value));
      case 'note':
      case 'message':
        return part(t(one.part === 'note' ? 'orders.note' : 'orders.message'), (value: string) =>
          value.trim() ? `“${value}”` : none,
        );
      case 'photos':
        // the same number of other pictures is said as changed, never "2, now 2"
        return [
          {
            key: `${one.part}:${one.id}`,
            text: [
              one.was.length === one.now.length
                ? t('orders.movedPhotos')
                : t('orders.movedPart', {
                    part: t('orders.message'),
                    was: photoCount(one.was),
                    now: photoCount(one.now),
                  }),
              ...(one.typed ? [t('orders.movedYourPhotos', { mine: photoCount(one.mine) })] : []),
            ].join('. '),
          },
        ];
      case 'orderedOn':
        return part(t('orders.day'), day);
      case 'deliverOn':
        return part(t('orders.deliverOn'), day);
      case 'own': {
        const field = fields.find(({ key }) => key === one.id);
        return field
          ? part(
              field.label[language],
              (value: unknown) => ownValueShown(field, value, language) || none,
            )
          : [];
      }
    }
  });
  if (!locked && said.length === 0) return null;
  // a draft is edited freely: the form started again takes it
  const way =
    docs[0]?.record.state === 'draft'
      ? 'orders.backToDraft'
      : correct
        ? 'orders.confirmedMeanwhile'
        : 'orders.locked';
  return (
    <FormMessage
      kind="warning"
      act={
        locked && onClose ? (
          <ActionButton meaning="other" onClick={onClose}>
            {t('parts.cancel')}
          </ActionButton>
        ) : undefined
      }
    >
      <Stack gap={4}>
        {locked && <Text size="sm">{t(way)}</Text>}
        {said.length > 0 && <Text size="sm">{t('orders.moved')}</Text>}
        {said.map(({ key, text }) => (
          <Text key={key} size="sm">
            {text}
          </Text>
        ))}
      </Stack>
    </FormMessage>
  );
}
