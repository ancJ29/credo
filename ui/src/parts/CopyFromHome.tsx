import {
  type Customer,
  type Language,
  ORDER_LIST_DAYS,
  orderDayOf,
  type Product,
} from '@credo/shared';
import { Drawer, Loader, Portal, Text } from '@mantine/core';
import { IconChevronLeft, IconCopy, IconPlus } from '@tabler/icons-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ActionButton } from '../components/atoms/ActionButton';
import { BottomSheet } from '../components/atoms/BottomSheet';
import { holdSecondTap } from '../components/holdSecondTap';
import { FormMessage } from '../components/molecules/FormMessage';
import { PressPair } from '../components/organisms/PageFoot';
import { PageState } from '../components/organisms/PageState';
import { together, useCopy } from '../copies';
import { namedDay } from '../day';
import { ICON_SIZES, TYPE } from '../design-system/tokens';
import { MOST_WEEKS } from '../orders';
import type { PageProps } from '../page';
import classes from './CopyFromHome.module.css';
import { unitSums } from './orderFormState';
import { usePickables } from './orderPickables';
import { PickSheet } from './PickSheet';
import { useRecentCustomers } from './recentCustomers';
import { copyAddress } from './useCopyActs';
import { useCustomerOrders } from './useLastOrder';

/** The orders drawn at first, and what "Xem thêm" wants more of. */
const AT_ONCE = 5;

/** A chosen customer's recent orders, each row a press that opens its copy. */
function CustomerOrders({
  page,
  customerId,
  products,
  onBack,
}: {
  page: PageProps;
  customerId: string;
  products: Product[];
  onBack: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const navigate = useNavigate();
  const [want, setWant] = useState(AT_ONCE);
  const read = useCustomerOrders(page, customerId, products, {
    want,
    byMessage: page.byMessage === true,
  })!;
  const { orders, unread, failed } = read;
  const reading = !failed && unread !== null && orders.length < want;
  const more = orders.length > want || (orders.length === want && unread !== null);
  const sold = new Set(products.map(({ id }) => id));
  return (
    <Drawer.Body className={classes.body}>
      <div className={classes.back}>
        <ActionButton
          meaning="quiet"
          icon={<IconChevronLeft size={ICON_SIZES.button} />}
          onClick={onBack}
        >
          {t('home.copyOther')}
        </ActionButton>
      </div>
      {orders.slice(0, want).map(({ record }) => {
        const lines = record.lines.filter((line) => sold.has(line.productId));
        const pieces = unitSums(lines, products, language);
        return (
          <button
            key={record.id}
            type="button"
            className={classes.row}
            onClick={() => void navigate(copyAddress(page, record.id))}
          >
            <span>
              {[namedDay(t, orderDayOf(record), page.today(), language), pieces]
                .filter(Boolean)
                .join(' · ')}
            </span>{' '}
            <Text component="span" {...TYPE.caption} lineClamp={2}>
              {record.lines.length === 0
                ? record.message!.text
                : lines.map(({ name }) => name).join(', ')}
            </Text>
          </button>
        );
      })}
      <div className={classes.under}>
        {reading && <Loader aria-label={t('common.loading')} />}
        {failed && (
          <FormMessage
            kind="error"
            act={
              <ActionButton meaning="other" onClick={read.retry}>
                {t('common.retry')}
              </ActionButton>
            }
          >
            {t('home.copyUnread')}
          </FormMessage>
        )}
        {unread === null && orders.length === 0 && (
          <Text {...TYPE.caption} role="status">
            {t('home.copyNone', { days: MOST_WEEKS * ORDER_LIST_DAYS })}
          </Text>
        )}
        {more && (
          <ActionButton meaning="other" onClick={() => setWant(want + AT_ONCE)}>
            {t('history.more')}
          </ActionButton>
        )}
      </div>
    </Drawer.Body>
  );
}

/** The sheet's two turns: the customers, as the order's form lists them, then the chosen one's orders. */
function Chooser({
  page,
  customers,
  products,
  onClose,
}: {
  page: PageProps;
  customers: Customer[];
  products: Product[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { pickableCustomers } = usePickables(customers, products, false);
  const recent = useRecentCustomers(customers);
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = pickableCustomers.find((one) => one.id === picked);
  return (
    <PickSheet
      title={chosen?.name ?? t('orders.copy')}
      rows={pickableCustomers.map((one) => ({
        value: one.id,
        label: one.name,
        code: one.code,
        line: one.line,
        words: one.words,
        phone: one.phone,
      }))}
      chosen=""
      none={t('lists.customers.noMatch')}
      recent={recent}
      onPick={setPicked}
      onClose={onClose}
      instead={
        picked === null ? undefined : (
          <CustomerOrders
            key={picked}
            page={page}
            customerId={picked}
            products={products}
            onBack={() => setPicked(null)}
          />
        )
      }
    />
  );
}

/** The sheet "Sao chép đơn" opens: the lists read first, which the sheet says, then the choice. */
function CopySheet({ page, onClose }: { page: PageProps; onClose: () => void }) {
  const { t } = useTranslation();
  const customers = useCopy('customers', page, { every: true });
  const products = useCopy('products', page, { every: true });
  const customerRecords = useMemo(
    () => customers.data?.records.map(({ record }) => record),
    [customers.data],
  );
  const productRecords = useMemo(
    () => products.data?.records.map(({ record }) => record),
    [products.data],
  );
  if (customerRecords && productRecords)
    return (
      <Chooser
        page={page}
        customers={customerRecords}
        products={productRecords}
        onClose={onClose}
      />
    );
  const status = together(customers.status, products.status);
  return (
    <Portal reuseTargetNode={false}>
      <BottomSheet opened onClose={onClose} title={t('orders.copy')}>
        <Drawer.Body>
          <PageState
            state={status === 'failed' ? 'failed' : 'loading'}
            onRetry={() => {
              customers.reload();
              products.reload();
            }}
          />
        </Drawer.Body>
      </BottomSheet>
    </Portal>
  );
}

/**
 * A phone's home where the company offers an order again: "Tạo đơn" and "Sao chép đơn" in equal halves, and the sheet the
 * second opens. A press of a row opens the copy; nothing is made before its form saves. A second quick tap is held off
 * as a foot's is, the sheet's too, which stands under this in the tree.
 */
export function CopyFromHome({ page }: { page: PageProps }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <div
      style={{ display: 'contents' }}
      onClickCapture={(event) => holdSecondTap(event.nativeEvent)}
    >
      <PressPair mainFirst>
        <div>
          <ActionButton
            meaning="main"
            to="/orders/new"
            wide
            icon={<IconPlus size={ICON_SIZES.button} />}
          >
            {t('orders.newShort')}
          </ActionButton>
        </div>
        <div>
          <ActionButton
            meaning="other"
            wide
            opens="dialog"
            icon={<IconCopy size={ICON_SIZES.button} />}
            onClick={() => setOpen(true)}
          >
            {t('orders.copy')}
          </ActionButton>
        </div>
      </PressPair>
      {open && <CopySheet page={page} onClose={() => setOpen(false)} />}
    </div>
  );
}
