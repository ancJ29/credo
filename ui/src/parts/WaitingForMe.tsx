import type { Language } from '@credo/shared';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { useNavigate } from 'react-router';
import { shownDay } from '../day';
import { GroupedList } from '../components/molecules/GroupedList';
import { useMoney } from '../number';
import { type PageProps, useLoad } from '../page';
import { mayDrive } from '../nav';

/**
 * The phone's orders list starts with "For you to deliver · n": the signed-in driver's own waiting deliveries of
 * today and of the six days before, each the customer's name with the delivery's number and the money to collect under it, one press to open
 * the delivery. It reads the same day's "My deliveries" as the driver's own page, only for whoever may open it,
 * and is not drawn when nothing waits or while something is typed in the search (`searching`). It is read again each time the person comes back to the app, and a read that fails says so in one line, with a press to try again, over the deliveries it still holds.
 */
export function WaitingForMe({ page, searching }: { page: PageProps; searching: boolean }) {
  if (searching || !mayDrive(page.user)) return null;
  return <Waiting page={page} />;
}

function Waiting({ page }: { page: PageProps }) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const navigate = useNavigate();
  const day = page.today();
  const loaded = useLoad(['my-deliveries', day], () => page.api.myDeliveries(day), page, {
    again: true,
  });
  const waiting = (loaded.data ?? []).filter((one) => one.state === 'waiting');
  const failed = loaded.status === 'failed' || loaded.checkFailed;
  const failure = failed && (
    <FormMessage
      kind="error"
      act={
        <ActionButton meaning="other" onClick={() => void loaded.check()}>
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
      <GroupedList
        groups={[
          {
            key: 'to-deliver',
            title: `${t('myDeliveries.toDo')} · ${waiting.length}`,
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
                t('orders.collect', { total: money(one.total) }),
              ].join(' · '),
              onOpen: () => void navigate(`/my-deliveries/${one.day}/${one.id}`),
            })),
          },
        ]}
      />
    </>
  );
}
