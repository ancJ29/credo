import { can } from '@credo/shared';
import { IconPlus } from '@tabler/icons-react';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageState } from '../../components/organisms/PageState';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ICON_SIZES } from '../../design-system/tokens';
import { HomeMine } from '../../parts/HomeMine';
import { HomeOrders, HomeToday } from '../../parts/HomeOffice';
import { PageShell } from '../../parts/PageShell';
import { mayDrive, mayOpen } from '../../nav';
import type { PageProps } from '../../page';
import { useCarried } from '../../sees';
import { usePhone } from '../../usePhone';

/**
 * The owner's home, which the office and the warehouse have too, each block drawn only where the person may open what it
 * opens: their own deliveries where they carry some (the owner delivers herself in a company's first week), "Đơn hàng", and
 * "Giao hàng hôm nay" with the days not closed. "Tạo đơn hàng" is the page's one filled press where the person may create
 * orders, full width under the title on a phone and in the header from 768; where nothing is left to do the page says so.
 */
export function OwnerHome(page: PageProps) {
  const { t } = useTranslation();
  const phone = usePhone();
  const { user } = page;
  const carried = useCarried(page);
  const drives = mayDrive(user);
  const orders = mayOpen(user, 'orders');
  const deliveries = mayOpen(user, 'deliveries');
  // Which blocks have said they hold nothing; the page says "nothing to do" once every block it draws has.
  const [emptied, setEmptied] = useState<Record<string, boolean>>({});
  const report = useCallback(
    (block: string, empty: boolean) => setEmptied((held) => ({ ...held, [block]: empty })),
    [],
  );
  const drawn = [drives && 'mine', orders && 'orders', deliveries && 'today'].filter(
    (block) => block !== false,
  );
  const quiet = drawn.every((block) => emptied[block] === true);
  const create = can(user, 'orders.canCreate');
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
      {phone && add}
      {drives && <HomeMine page={page} carried={carried} always={false} report={report} />}
      {orders && <HomeOrders page={page} report={report} />}
      {deliveries && <HomeToday page={page} report={report} />}
      {quiet && <PageState state="empty">{t('home.nothing')}</PageState>}
    </PageShell>
  );
}
