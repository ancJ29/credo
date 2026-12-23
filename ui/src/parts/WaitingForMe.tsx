import type { Language } from '@credo/shared';
import { toCollectOf } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { useNavigate } from 'react-router';
import { shownDay } from '../day';
import { GroupedList } from '../components/molecules/GroupedList';
import { useMoney } from '../number';
import type { PageProps } from '../page';
import { useCarried } from '../sees';
import { MadeDays } from './MadeDays';
import { deliveryPath } from './DayDeliveries';
import { mayDrive } from '../nav';

/**
 * The phone's orders list starts with "For you to deliver · n": the signed-in driver's own waiting deliveries of
 * today and of the six days before, each the customer's name with the delivery's number and the money to collect under it, one press to open
 * the delivery. It draws the same days the driver's own page does, only for whoever may open it, and is not drawn when
 * nothing waits or while something is typed in the search (`searching`). The app's own ask keeps the days current, and a check that fails says so in one line, with a press to try again, over the deliveries it still holds.
 */
export function WaitingForMe({ page, searching }: { page: PageProps; searching: boolean }) {
  if (searching || !mayDrive(page.user)) return null;
  return <Waiting page={page} />;
}

function Waiting({ page }: { page: PageProps }) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  /** A row's last words: what there is to collect, or that there is nothing. */
  const collectLine = (amount: number | undefined) =>
    amount === undefined
      ? ''
      : amount > 0
        ? t('orders.collect', { total: money(amount) })
        : t('myDeliveries.noCollect');
  const navigate = useNavigate();
  const day = page.today();
  const { earlier, today, made, ...copies } = useCarried(page);
  const waiting = [...earlier, ...today.filter((one) => one.state === 'waiting')];
  const failure = (made.stopped || copies.checkFailed) && (
    <FormMessage
      kind="error"
      act={
        <ActionButton meaning="other" onClick={() => void made.check()}>
          {t('common.retry')}
        </ActionButton>
      }
    >
      {t('common.loadFailed')}
    </FormMessage>
  );
  if (waiting.length === 0) return failure || null;
  return (
    <>
      {failure}
      {!made.whole && !made.stopped && <MadeDays {...made.line} />}
      <GroupedList
        groups={[
          {
            key: 'to-deliver',
            // The count is of every day's waiting requests: not drawn before every day is read.
            title: made.whole
              ? `${t('myDeliveries.toDo')} · ${waiting.length}`
              : t('myDeliveries.toDo'),
            rows: waiting.map((one) => ({
              key: one.id,
              name: one.customer.name,
              line: [
                ...(one.day === day
                  ? []
                  : [
                      t('myDeliveries.since', {
                        day: shownDay(one.day, i18n.language as Language),
                      }),
                    ]),
                one.number,
                collectLine(toCollectOf(one)),
              ]
                .filter((part) => part !== '')
                .join(' · '),
              onOpen: () => void navigate(deliveryPath(one, true)),
            })),
          },
        ]}
      />
    </>
  );
}
