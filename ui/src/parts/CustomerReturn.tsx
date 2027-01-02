import { can, type OrderDoc, type SavedOrder, returnableOf } from '@credo/shared';
import { Group, Stack, Text, TextInput } from '@mantine/core';
import { IconPackageImport } from '@tabler/icons-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import type { MenuAct } from '../components/atoms/ActionMenu';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { newId } from '../ids';
import { numberOf, plainNumberOf } from '../number';
import type { PageProps } from '../page';
import { returnOf, type ReturnTyped } from '../returnLines';
import { useSave } from '../useSave';
import { StepSays } from './StepSays';
import { NAME_MARK, NamedIn } from '../components/atoms/PersonName';
import { productPathFor } from './personPaths';

/** The goods the customer brought back, a line each: drawn in the order's information, in a closed fold of its own. */
export function ReturnedLines({ page, order }: { page: PageProps; order: OrderDoc['record'] }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  return (
    <Stack gap={2}>
      {/* drawn only where something came back */}
      {order
        .returns!.flatMap(({ lines }) => lines)
        .map(({ productId, quantity, good }, at) => {
          const line = order.lines.find((one) => one.productId === productId)!;
          return (
            <Text key={`${productId}:${at}`} {...TYPE.caption}>
              <NamedIn
                quiet
                sentence={t('orders.returned', {
                  quantity: numberOf(quantity, language),
                  unit: line.unit,
                  name: NAME_MARK,
                  good: numberOf(good, language),
                })}
                name={line.name}
                to={productPathFor(page.user, productId)}
              />
            </Text>
          );
        })}
    </Stack>
  );
}

/** Whether this person is offered "Khách trả hàng" on this order now. */
const mayReturnOf = (user: PageProps['user'], order: OrderDoc['record']) =>
  order.state === 'fulfilled' && can(user, 'orders.canEdit') && returnableOf(order).length > 0;

/**
 * A fulfilled order's customer returns: for whoever may
 * edit orders "Khách trả hàng" while something of the order may still come back. Its window asks, per product left,
 * how much came back and how much of it is still good; the good part goes back on the shelf of a product whose stock is
 * kept. No money moves. The order stays fulfilled. The window opens with its boxes empty. The return's id is made here
 * and stays while what is typed does, so a press again after a lost answer records it once; a changed box, or the
 * window opened again, takes a new one. `press` is the
 * button (`act` the same press for a phone's "⋯"), `says` what the page says once it is saved and `window` the boxes: held by the page, which draws each where
 * its width puts it.
 */
export function useCustomerReturn(
  page: PageProps,
  doc: OrderDoc | null,
  onDone: (saved: SavedOrder) => void,
  onTheirs: (current: OrderDoc) => void,
): { says: ReactNode; press: ReactNode; act: MenuAct | undefined; window: ReactNode } {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const save = useSave<OrderDoc>(page);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState<ReturnTyped>({});
  const [done, setDone] = useState(false);
  const [returnId, setReturnId] = useState(newId);
  if (doc === null || doc.record.state !== 'fulfilled')
    return { says: null, press: null, act: undefined, window: null };
  const { record: order } = doc;
  const left = returnableOf(order);
  const mayReturn = mayReturnOf(page.user, order);
  const icon = <IconPackageImport size={ICON_SIZES.button} />;
  const boxes = returnOf(order.lines, left, typed, language);
  const type = (productId: string, box: 'quantity' | 'good', text: string) => {
    setReturnId(newId());
    setTyped((now) => ({ ...now, [productId]: { ...now[productId], [box]: text } }));
  };
  const press = () =>
    void save
      .run(() =>
        page.api.returnOrder(order.id, { id: returnId, version: doc.v, lines: boxes.lines }),
      )
      .then((saved) => {
        if (!saved) return;
        setOpen(false);
        setDone(true);
        onDone(saved.doc);
      });
  const ask = () => {
    save.clear();
    setDone(false);
    // what a "Hủy" dropped is not recorded with the next return
    setTyped({});
    setReturnId(newId());
    setOpen(true);
  };
  return {
    // a phone's "⋯" holds it; from 768 it is `press`
    act: mayReturn
      ? {
          label: t('orders.customerReturn'),
          icon,
          onClick: ask,
        }
      : undefined,
    says: done && !open && <FormMessage kind="success">{t('orders.returnDone')}</FormMessage>,
    press: mayReturn && (
      // from 768 it stands in the head's row, as that row's other second acts
      <ActionButton meaning="plain" icon={icon} onClick={ask}>
        {t('orders.customerReturn')}
      </ActionButton>
    ),
    window: open && (
      <Dialog
        opened
        onClose={() => setOpen(false)}
        title={t('orders.customerReturn')}
        subject={t('orders.sendSubject', {
          number: order.number,
          name: order.customer.name,
        })}
        acts={{
          main: {
            label: t('orders.customerReturn'),
            onClick: () => boxes.ready && press(),
            disabled: !boxes.ready,
            busy: save.busy,
          },
          others: [{ label: t('parts.cancel'), onClick: () => setOpen(false) }],
        }}
      >
        <Stack gap="sm">
          {boxes.boxes.map((box) => (
            <Stack key={box.productId} gap={4}>
              <Text {...TYPE.bodyStrong}>{box.name}</Text>
              <Text {...TYPE.caption}>
                {t('orders.returnLeft', {
                  quantity: plainNumberOf(box.left, language),
                  unit: box.unit,
                })}
              </Text>
              <Group gap="xs" grow wrap="nowrap" align="flex-start">
                <TextInput
                  label={t('orders.returnQuantity')}
                  aria-label={`${t('orders.returnQuantity')} · ${box.name}`}
                  inputMode="decimal"
                  autoComplete="off"
                  value={box.quantity}
                  rightSection={<Text {...TYPE.caption}>{box.unit}</Text>}
                  rightSectionWidth={64}
                  error={box.badQuantity ? t('orders.quantityBad') : undefined}
                  onChange={(event) => type(box.productId, 'quantity', event.currentTarget.value)}
                />
                <TextInput
                  label={t('orders.returnGood')}
                  aria-label={`${t('orders.returnGood')} · ${box.name}`}
                  inputMode="decimal"
                  autoComplete="off"
                  value={box.good}
                  rightSection={<Text {...TYPE.caption}>{box.unit}</Text>}
                  rightSectionWidth={64}
                  error={box.badGood ? t('orders.quantityBad') : undefined}
                  onChange={(event) => type(box.productId, 'good', event.currentTarget.value)}
                />
              </Group>
            </Stack>
          ))}
          <StepSays
            save={save}
            failed={t('orders.returnFailed')}
            forbidden={t('orders.returnForbidden')}
            onTheirs={onTheirs}
            onClose={() => setOpen(false)}
          />
        </Stack>
      </Dialog>
    ),
  };
}
