import { can } from '@credo/shared';
import { IconPlus } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { PageState } from '../../components/organisms/PageState';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ICON_SIZES } from '../../design-system/tokens';
import { CopyFromHome } from '../../parts/CopyFromHome';
import { HomeMine, useHomeMine, type HomeMineRead } from '../../parts/HomeMine';
import {
  HomeOrders,
  HomeToday,
  useHomeOrders,
  useHomeToday,
  type HomeOrdersRead,
  type HomeTodayRead,
} from '../../parts/HomeOffice';
import { PageShell } from '../../parts/PageShell';
import { mayDrive, mayOpen } from '../../nav';
import type { PageProps } from '../../page';
import { usePhone } from '../../usePhone';

/** The blocks, from what they read; where every one is empty the page says there is nothing to do. */
function OwnerBlocks({
  page,
  mine,
  orders,
  today,
}: {
  page: PageProps;
  mine: HomeMineRead | undefined;
  orders: HomeOrdersRead | undefined;
  today: HomeTodayRead | undefined;
}) {
  const { t } = useTranslation();
  const quiet = [mine, orders, today].every((one) => one === undefined || one.empty);
  return (
    <>
      {mine && !mine.nothing && <HomeMine page={page} mine={mine} />}
      {orders && <HomeOrders orders={orders} />}
      {today && <HomeToday today={today} />}
      {quiet && <PageState state="empty">{t('home.nothing')}</PageState>}
    </>
  );
}

/**
 * The owner's home, which the office and the warehouse have too, each block drawn only where the person may open what it
 * opens: their own deliveries where they carry some (the owner delivers herself in a company's first week), "Đơn hàng", and
 * "Lịch giao hàng hôm nay" with the days not closed. "Tạo đơn hàng" is the page's one filled press where the person may create
 * orders, full width under the title on a phone and in the header from 768 (a phone of a company that offers an order
 * again has "Sao chép đơn" beside it, `CopyFromHome`); where nothing is left to do the page says so.
 */
export function OwnerHome(page: PageProps) {
  const { t } = useTranslation();
  const phone = usePhone();
  const { user } = page;
  // A block the person is not shown reads nothing (its hook is told so) and is none here.
  const mine = useHomeMine(page, mayDrive(user));
  const orders = useHomeOrders(page, mayOpen(user, 'orders'));
  const today = useHomeToday(page, mayOpen(user, 'deliveries'));
  const create = can(user, 'orders.canCreate');
  // A company that offers an order again copies one from a phone's home too, by who may open the orders.
  const again = phone && create && page.orderAgain === true && mayOpen(user, 'orders');
  const add = create && (
    <ActionButton
      meaning="main"
      to="/orders/new"
      wide={phone}
      icon={phone ? <IconPlus size={ICON_SIZES.button} /> : undefined}
    >
      {t('orders.new')}
    </ActionButton>
  );
  return (
    <PageShell title={t('nav.home')} level="list" status="ready" actions={!phone ? add : undefined}>
      {again ? <CopyFromHome page={page} /> : phone && add}
      <OwnerBlocks page={page} mine={mine} orders={orders} today={today} />
    </PageShell>
  );
}
