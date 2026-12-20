import { can } from '@credo/shared';
import { IconPlus } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { PageState } from '../../components/organisms/PageState';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ICON_SIZES } from '../../design-system/tokens';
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

/** What each block of the owner's home has read, once it is read: only the blocks this person is shown are here. */
type Read = { mine?: HomeMineRead; orders?: HomeOrdersRead; today?: HomeTodayRead };
type Block = keyof Read;

// Each block's read is a hook, and a hook is called by a component of its own, so that a person who is not shown a block
// reads nothing for it: `Reading` hands the blocks one by one to their reader and the last reader draws the page.
function ReadMine(props: ReadingProps) {
  const mine = useHomeMine(props.page);
  return <Reading {...props} read={{ ...props.read, mine }} />;
}
function ReadOrders(props: ReadingProps) {
  const orders = useHomeOrders(props.page);
  return <Reading {...props} read={{ ...props.read, orders }} />;
}
function ReadToday(props: ReadingProps) {
  const today = useHomeToday(props.page);
  return <Reading {...props} read={{ ...props.read, today }} />;
}
const READERS = { mine: ReadMine, orders: ReadOrders, today: ReadToday };

type ReadingProps = { page: PageProps; blocks: Block[]; read: Read };
function Reading({ page, blocks, read }: ReadingProps) {
  const [block, ...rest] = blocks;
  if (block === undefined) return <OwnerBlocks page={page} read={read} />;
  const Reader = READERS[block];
  return <Reader page={page} blocks={rest} read={read} />;
}

/** The blocks, from what they read; where every one is empty the page says there is nothing to do. */
function OwnerBlocks({ page, read }: { page: PageProps; read: Read }) {
  const { t } = useTranslation();
  const { mine, orders, today } = read;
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
 * "Giao hàng hôm nay" with the days not closed. "Tạo đơn hàng" is the page's one filled press where the person may create
 * orders, full width under the title on a phone and in the header from 768; where nothing is left to do the page says so.
 */
export function OwnerHome(page: PageProps) {
  const { t } = useTranslation();
  const phone = usePhone();
  const { user } = page;
  const blocks: Block[] = [
    ...(mayDrive(user) ? (['mine'] as const) : []),
    ...(mayOpen(user, 'orders') ? (['orders'] as const) : []),
    ...(mayOpen(user, 'deliveries') ? (['today'] as const) : []),
  ];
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
      <Reading page={page} blocks={blocks} read={{}} />
    </PageShell>
  );
}
