import { dayCopy, type Language } from '@credo/shared';
import { Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { NoteMark } from '../components/atoms/NoteMark';
import { TYPE } from '../design-system/tokens';
import { useCopy } from '../copies';
import { textIn } from '../listSheet';
import { isLate, isUrgent } from '../deliveryMarks';
import { minuteOf } from '../day';
import { carriedToday } from '../home';
import { useMoney } from '../number';
import type { PageProps } from '../page';
import { carries, useCarried } from '../sees';
import { CallAndMap } from './CallAndMap';
import { CopyFailed } from './CopyAge';
import { deliveryPath } from './DayDeliveries';
import { ClosedBox } from './DayClose';
import { FilledCustomer } from './CustomerContact';
import { HomeBlock, type HomeRow, type Report, useReportEmpty } from './HomeBlock';
import { MadeDays } from './MadeDays';
import classes from './HomeBlock.module.css';

/**
 * A person's own deliveries on the home (only for whoever may be named a driver, who is shown every sum a delivery collects): how many notes are left and the cash on them, the next one as a card (the late first,
 * then the urgent, then by number: the office's order of a driver's day) with the customer, the address, the money to collect
 * and "Gọi", "Bản đồ" and "Mở phiếu giao"; the others as rows, and one row for what was delivered today. With nothing left and
 * something delivered, "Đã giao hết" and the cash to hand in, or the close's box once the office closed the day. With nothing
 * at all it draws nothing, unless it is the whole home (`always`), which says there is none today.
 */
export function HomeMine({
  page,
  carried,
  always,
  report,
}: {
  page: PageProps;
  carried: ReturnType<typeof useCarried>;
  always: boolean;
  report?: Report;
}) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const day = page.today();
  const { made } = carried;
  const closedCopy = useCopy(dayCopy('closed-days', day), page, { every: true });
  const figures = carriedToday(carried, day);
  const language = i18n.language as Language;
  const closed = closedCopy.data?.records.find(({ record }) => carries(page.user, record))?.record;
  const { next, rest, left, delivered } = figures;
  const failure = <CopyFailed failed={carried.checkFailed} />;
  const reading = !made.stopped && <MadeDays {...made.line} />;
  const nothing = left === 0 && delivered === 0;
  useReportEmpty(report, 'mine', made.whole && nothing);
  if (nothing && (!made.whole || !always)) {
    return always ? (
      <HomeBlock title={t('nav.myDeliveries')}>
        {failure}
        {reading}
      </HomeBlock>
    ) : null;
  }
  const rows: HomeRow[] = [
    ...rest.map((one) => ({
      key: one.id,
      name: one.customer.name,
      line: one.number,
      side: one.total === undefined ? undefined : money(one.total),
      to: deliveryPath(one, true),
    })),
    ...(delivered > 0 && left > 0
      ? [
          {
            key: 'delivered',
            name: `${t('home.delivered')} · ${delivered}`,
            side: figures.handIn > 0 ? money(figures.handIn) : undefined,
            to: '/my-deliveries?tab=delivered',
          },
        ]
      : []),
  ];
  return (
    <HomeBlock title={t('nav.myDeliveries')} rows={rows}>
      {failure}
      {reading}
      {next && (
        <>
          {made.whole && (
            <Text {...TYPE.caption}>
              {figures.toCollect > 0
                ? `${t('home.left', { n: left })} · ${money(figures.toCollect)}`
                : t('home.left', { n: left })}
            </Text>
          )}
          <div className={classes.card}>
            <Text component="h4" className={classes.cardName}>
              {next.customer.name}
            </Text>
            <FilledCustomer page={page} customer={next.customer}>
              {(customer) => (
                <>
                  <Text {...TYPE.caption}>{textIn(customer.extra['address'])}</Text>
                  <CallAndMap customer={customer} />
                </>
              )}
            </FilledCustomer>
            {(isLate(next, day) || isUrgent(next)) && (
              <div className={classes.marks}>
                {isLate(next, day) && <NoteMark kind="late" />}
                {isUrgent(next) && <NoteMark kind="urgent" />}
              </div>
            )}
            {next.total !== undefined && (
              <div className={classes.collect}>
                <span>{t('myDeliveries.collectLabel')}</span>
                <span>{next.total > 0 ? money(next.total) : t('myDeliveries.noCollect')}</span>
              </div>
            )}
            <ActionButton meaning="main" wide to={deliveryPath(next, true)}>
              {t('home.openNote')}
            </ActionButton>
          </div>
        </>
      )}
      {made.whole && !next && delivered > 0 && (
        <>
          {closed ? (
            <ClosedBox
              title={t('reconcile.closedTitle')}
              text={minuteOf(closed.closedAt, language)}
              recorded={
                closed.handedIn === undefined
                  ? undefined
                  : t('reconcile.closeCash', { amount: money(closed.handedIn) })
              }
            />
          ) : (
            <div className={classes.card}>
              <Text component="h4" className={classes.cardName}>
                {t('home.allDone')}
              </Text>
              {figures.handIn > 0 && (
                <div className={classes.collect}>
                  <span>{t('myDeliveries.collectLabel')}</span>
                  <span>{money(figures.handIn)}</span>
                </div>
              )}
            </div>
          )}
        </>
      )}
      {nothing && (
        <>
          <Text {...TYPE.caption}>{t('home.noNotes')}</Text>
          <ActionButton meaning="other" wide to="/my-deliveries">
            {t('nav.myDeliveries')}
          </ActionButton>
        </>
      )}
    </HomeBlock>
  );
}
