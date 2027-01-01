import { addDays, type OrderDoc } from '@credo/shared';
import { Stack } from '@mantine/core';
import { IconCopy, IconPencil, IconPhone } from '@tabler/icons-react';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { PageFoot } from '../components/organisms/PageFoot';
import { Dialog } from '../components/organisms/Dialog';
import { shownDay } from '../day';
import { useMoney } from '../number';
import type { PageProps } from '../page';
import { OrderHead } from '../parts/OrderHead';
import { SendForm } from '../parts/OrderSend';
import { OrderView } from '../parts/OrderView';
import { PageShell } from '../parts/PageShell';
import { makeQueryClient } from '../queries';
import { customerOf, DAY, linesOf, totalOf } from './noteSample';
import { SAMPLE_FLOW } from './flowSample';
import { NOTHING, SAMPLES, useLanguage } from './samples';
import { ICON_SIZES } from './tokens';

const ID = 'O2026112300000000000000000000000001';
const NUMBER = 'DH-261216-001';

/** Calls that are never answered: the sample's page reads nothing, and draws what the order itself holds. */
const PAGE = {
  api: new Proxy({}, { get: () => () => new Promise(() => {}) }),
  user: { id: 'sample', name: 'sample', root: true, permissions: {} },
  today: () => DAY,
  onSignedOut: NOTHING,
  onForbidden: NOTHING,
} as unknown as PageProps;

/** An order as the office's page draws it on a phone (`OrderPage`), from its parts: the head (the number, the badge, the customer, "⋯" and the status buttons), the order's one page (`OrderView`) and the take-away last. `draft` is one still to be confirmed; `memos` is a company that keeps memos, with the tab "Nội bộ"; `confirming` asks the confirm's driver and day in its dialog. */
export function OrderSample({
  confirming,
  draft,
  memos,
}: {
  confirming?: boolean;
  draft?: boolean;
  memos?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const language = useLanguage();
  const words = SAMPLES[language];
  const money = useMoney();
  const [queries] = useState(() => makeQueryClient());
  const [tab, setTab] = useState('info');
  const [asking, setAsking] = useState(confirming === true);
  const [driverId, setDriverId] = useState('');
  const [day, setDay] = useState(DAY);
  const unconfirmed = confirming === true || draft === true;
  const lines = linesOf(language);
  const total = totalOf(language);
  const driver = { id: 'driver', code: 'EMP-0006', name: words.people[1].name };
  const customer = customerOf(language);
  const doc = {
    v: '1',
    record: {
      id: ID,
      number: NUMBER,
      day: DAY,
      state: unconfirmed ? 'draft' : 'confirmed',
      customer,
      lines,
      total,
      request: unconfirmed
        ? null
        : {
            id: 'request',
            number: 'GH-261216-001',
            driver,
            day: DAY,
            state: 'waiting',
          },
    },
  } as unknown as OrderDoc;
  const menu = [
    ...(unconfirmed
      ? [
          {
            label: t('orders.correct'),
            icon: <IconPencil size={ICON_SIZES.button} />,
            onClick: NOTHING,
          },
        ]
      : []),
    {
      label: t('orders.copy'),
      icon: <IconCopy size={ICON_SIZES.button} />,
      onClick: NOTHING,
    },
    { label: t('staff.call'), icon: <IconPhone size={ICON_SIZES.button} />, onClick: NOTHING },
  ];
  const onTheWay = SAMPLE_FLOW.kinds.order.statuses[1];
  return (
    <QueryClientProvider client={queries}>
      <Stack p="md">
        <PageShell
          title={t('orders.orderTitle', { number: NUMBER })}
          back={{ href: '/orders', children: t('orders.back') }}
          head={
            <OrderHead
              number={t('orders.orderTitle', { number: NUMBER })}
              status={unconfirmed ? 'draft' : 'confirmed'}
              statusWord={undefined}
              statusColour={undefined}
              facts={`${t('orders.orderedOnRow', { day: shownDay(DAY, i18n.language as 'vi' | 'en') })} · ${money(total)}`}
              menu={null}
              back={{ href: '#', children: t('orders.back'), parent: t('nav.orders') }}
              buttons={null}
            />
          }
          foot={
            <PageFoot
              label={t('orders.statusMoves')}
              main={
                <ActionButton
                  meaning="main"
                  tall
                  wide
                  onClick={unconfirmed ? () => setAsking(true) : NOTHING}
                >
                  {unconfirmed ? t('orders.confirm') : onTheWay.word[language]}
                </ActionButton>
              }
            />
          }
          card={{
            words: customer.name,
            parent: t('nav.orders'),
            more: { label: t('person.moreActs'), acts: menu },
          }}
          status="ready"
        >
          <OrderView
            doc={doc}
            mayOpenRequest
            viewer={memos ? { ...PAGE, memos: true } : PAGE}
            sayMoved={draft === true}
            tab={tab}
            onTab={setTab}
          />
          <Stack gap={8} align="stretch" data-last-press>
            <ActionButton meaning="other" wide actColour="danger" actIcon="circle-x">
              {t('orders.cancelOrder')}
            </ActionButton>
          </Stack>
          {asking && (
            <Dialog
              opened
              onClose={() => setAsking(false)}
              title={t('orders.confirm')}
              acts={{
                main: {
                  label: t('orders.confirmSubmit'),
                  onClick: () => setAsking(false),
                  disabled: driverId === '',
                },
              }}
            >
              <SendForm
                drivers={[driver]}
                driverId={driverId}
                day={day}
                minDay={DAY}
                maxDay={addDays(DAY, 60)}
                give={{
                  boxes: [
                    {
                      productId: lines[0].productId,
                      code: lines[0].code,
                      name: lines[0].name,
                      unit: lines[0].unit,
                      rest: lines[0].quantity,
                      text: '1',
                      bad: false,
                    },
                  ],
                  lines: undefined,
                  ready: true,
                }}
                onQuantity={NOTHING}
                onDriverNote={NOTHING}
                onDriver={setDriverId}
                onDay={setDay}
              />
            </Dialog>
          )}
        </PageShell>
      </Stack>
    </QueryClientProvider>
  );
}
