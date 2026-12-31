import {
  type CustomField,
  type Customer,
  type Language,
  type OrderCustomer,
  type Product,
  type SaveOrderRequest,
  totalOf,
} from '@credo/shared';
import { SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { NoteMark } from '../components/atoms/NoteMark';
import { DetailField } from '../components/molecules/DetailField';
import { Dialog } from '../components/organisms/Dialog';
import { TYPE } from '../design-system/tokens';
import { shownDay } from '../day';
import type { PageProps } from '../page';
import { seesPrices } from '../sees';
import { CallAndMap } from './CallAndMap';
import { CustomerCard } from './DeliveryNote';
import { pricedLines, unitSums } from './orderFormState';
import { MessageContent } from './OrderMessage';
import { LinesTable, mapOf } from './OrderParts';
import { PhotoSquares, type Square } from './PhotoSquares';
import { RecordOwn } from './RecordOwn';
import classes from './OrderMessage.module.css';

/** Who the request goes to, as an order will keep them: the walk-in buyer's words, else the customer's record. */
const customerOf = (
  { walkIn, customerId }: SaveOrderRequest,
  customers: readonly Customer[],
): OrderCustomer | undefined => {
  if (!walkIn) return customers.find((one) => one.id === customerId);
  const { name, ...extra } = walkIn;
  return { walkIn: true, name, extra };
};

/** A new order read whole before it is made, from the request its save sends: drawn by the parts that draw an order,
 * a part with nothing left out. Its foot is the save: "Lưu" and "Lưu nháp", or "Lưu nháp" alone where the company
 * does not confirm at once. It cannot be closed while it saves. */
export function OrderPreview({
  page,
  request,
  madeDay,
  customers,
  products,
  fields,
  productFields,
  squares,
  onRetry,
  confirmNow,
  saving,
  disabled,
  onSave,
  onClose,
}: {
  page: PageProps;
  request: SaveOrderRequest & { urgent?: true };
  /** The day the order is typed in, its own where no other was chosen. */
  madeDay: string;
  customers: readonly Customer[];
  products: Product[];
  fields: readonly CustomField[];
  productFields: readonly CustomField[];
  squares: readonly Square[];
  onRetry: () => void;
  confirmNow: boolean;
  saving: boolean;
  disabled: boolean;
  onSave: (confirmNow?: true) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const customer = customerOf(request, customers);
  const lines = pricedLines(request.lines, products, null, productFields);
  const { message, note, deliverOn, orderedOn = madeDay, urgent, extra = {} } = request;
  const heading = (words: string) => (
    <Title order={3} {...TYPE.sectionLabel} tt="none" lts={0}>
      {words}
    </Title>
  );
  const sum = unitSums(request.lines, products, language);
  const keep = { label: t('orders.saveDraft'), busy: saving, disabled, onClick: () => onSave() };
  return (
    <Dialog
      opened
      sheet
      quiet
      hold={saving}
      onClose={onClose}
      title={t('orders.preview')}
      acts={{
        main: confirmNow
          ? {
              ...keep,
              label: sum === '' ? t('orders.saveOrder') : t('orders.saveSum', { sum }),
              onClick: () => onSave(true),
            }
          : keep,
        others: confirmNow ? [keep] : [],
      }}
    >
      <Stack gap="md">
        {customer && (
          <CustomerCard
            page={page}
            customer={customer}
            plain
            acts={
              mapOf(customer.extra) === '' ? null : (
                // the map alone: a call would leave the order half made
                <CallAndMap customer={{ ...customer, extra: { ...customer.extra, phone: '' } }} />
              )
            }
          />
        )}
        <SimpleGrid cols={2}>
          <DetailField label={t('orders.day')} value={shownDay(orderedOn, language)} />
          {deliverOn && (
            <DetailField label={t('orders.deliverOn')} value={shownDay(deliverOn, language)} />
          )}
        </SimpleGrid>
        {urgent && (
          <div>
            <NoteMark kind="urgent" />
          </div>
        )}
        <Stack gap="xs">
          {heading(t('orders.lines'))}
          {lines.length === 0 ? (
            <Text {...TYPE.caption}>{t('orders.noProducts')}</Text>
          ) : (
            <LinesTable rows lines={lines} total={totalOf(lines)} prices={seesPrices(page.user)} />
          )}
        </Stack>
        {message && (
          <Stack gap="xs">
            {heading(t('orders.message'))}
            <MessageContent
              message={message}
              photos={<PhotoSquares across={3} photos={squares} onRetry={onRetry} />}
            />
          </Stack>
        )}
        {note && (
          <DetailField
            label={t('orders.note')}
            value={<span className={classes.text}>{note}</span>}
          />
        )}
        <RecordOwn sources={[{ fields, extra }]} titled open />
      </Stack>
    </Dialog>
  );
}
