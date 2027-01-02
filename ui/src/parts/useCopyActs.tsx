import { can, type OrderDoc } from '@credo/shared';
import { IconCopy, IconPlus } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { MenuAct } from '../components/atoms/ActionMenu';
import type { Press } from '../components/molecules/MoveRow';
import { ICON_SIZES } from '../design-system/tokens';
import { wordsCopied } from '../lastOrder';
import type { PageProps } from '../page';

/** The address of a new order that copies the order `id`: at the products where the company offers an order again and
 * fills the delivery day, since with no day filled nobody would be asked it. */
export const copyAddress = (page: PageProps, id: string) =>
  `/orders/new?copy=${encodeURIComponent(id)}${page.orderAgain && page.deliverTomorrow ? '&step=2' : ''}`;

/**
 * An order's ways into a new one, for whoever may create orders: the copy of it, a menu act but on a phone's delivered
 * order, where it is a press of the foot (`again`); and a phone's "Tạo đơn".
 */
export function useCopyActs(page: PageProps, doc: OrderDoc | null, id: string, phone: boolean) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const mayCreate = can(page.user, 'orders.canCreate');
  // With no line, the customer's words are what a copy takes: an order with neither has nothing to copy.
  const copyable =
    doc?.record.lines.length !== 0 || wordsCopied(doc.record, page.byMessage === true);
  const may = mayCreate && copyable;
  const delivered = phone && doc?.record.state === 'fulfilled';
  const copy = () => void navigate(copyAddress(page, id));
  const icon = <IconCopy size={ICON_SIZES.button} />;
  const again: Press | undefined =
    may && delivered
      ? { key: 'copy', word: t('orders.copy'), meaning: 'other', symbol: icon, onPress: copy }
      : undefined;
  const copies: MenuAct[] =
    may && !delivered ? [{ label: t('orders.copy'), icon, onClick: copy }] : [];
  const creates: MenuAct[] =
    phone && mayCreate
      ? [
          {
            label: t('orders.newShort'),
            icon: <IconPlus size={ICON_SIZES.button} />,
            onClick: () => void navigate('/orders/new'),
          },
        ]
      : [];
  return { again, copies, creates, delivered };
}
