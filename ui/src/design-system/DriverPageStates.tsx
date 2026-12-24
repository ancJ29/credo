import { PROOF_MAX, toCollectOf } from '@credo/shared';
import { Radio, Stack, Text } from '@mantine/core';
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconCamera,
  IconCheck,
  IconCircleX,
  IconCopy,
  IconList,
  IconRefresh,
} from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AmountBox } from '../components/atoms/AmountBox';
import { BarPress } from '../components/atoms/BarPress';
import { HeldPhotos } from '../components/atoms/HeldPhotos';
import { LineRows } from '../components/atoms/LineRows';
import { OpenPress } from '../components/atoms/OpenPress';
import { StatusBadge } from '../components/atoms/StatusBadge';
import { ChoiceCard } from '../components/molecules/ChoiceCard';
import { BottomBar } from '../components/organisms/BottomBar';
import { numberOf, useCollectWords } from '../number';
import type { PageProps } from '../page';
import { CallAndMap } from '../parts/CallAndMap';
import { CustomerCard, NoteHead, StatusBox } from '../parts/DeliveryNote';
import { deliveryReasons } from '../parts/OrderParts';
import { PageShell } from '../parts/PageShell';
import { DAY, linesOf, noteOf, PHOTO } from './noteSample';
import { NOTHING, useLanguage } from './samples';
import { ICON_SIZES, TYPE, WIDTHS } from './tokens';

/** What the driver's delivery shows in each state. */
type Step = 'waiting' | 'photo' | 'delivered' | 'failed' | 'cancelled';

/** The signed-in driver the sample's customer card asks what may be opened. */
const PAGE = { user: { name: 'sample', root: false, permissions: {} } } as unknown as PageProps;

/** One delivery as the driver's page draws it (`MyDeliveryPage`), from its parts: the head, the customer with the call and the map, the money to collect, the goods, "Không giao được" and the bar at the foot with the press its state offers. */
function DriverDelivery({ step }: { step: Step }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const collectWords = useCollectWords();
  const [reason, setReason] = useState('');
  const [failOpen, setFailOpen] = useState(false);
  const state = step === 'delivered' || step === 'cancelled' ? step : 'waiting';
  const request = noteOf(language, {
    state,
    ...(step === 'cancelled' ? { cancelReason: deliveryReasons(t)[0] } : {}),
  });
  const dayWords = t('myDeliveries.forToday', { date: DAY.slice(8) });
  const taken = step === 'photo' || step === 'failed';
  const photos = taken
    ? (step === 'photo' ? ['first', 'second'] : ['first']).map((id) => ({ id, picture: PHOTO }))
    : [];
  const reasonsOpen = failOpen && state === 'waiting';
  const back = (
    <BarPress
      tone="plain"
      icon={<IconArrowLeft size={ICON_SIZES.bar} aria-hidden />}
      onClick={NOTHING}
      auto
    >
      {t('myDeliveries.back')}
    </BarPress>
  );
  return (
    <Stack p="md">
      <PageShell
        title={t('orders.requestTitle', { number: request.number })}
        back={{ href: '#', children: t('myDeliveries.back') }}
        card={{ words: t('orders.forDay', { day: dayWords }), parent: t('nav.myDeliveries') }}
        head={
          <NoteHead
            request={request}
            today={DAY}
            dayWords={dayWords}
            badge={<StatusBadge status={request.state} />}
            menu={[
              {
                label: t('orders.menuCopy'),
                icon: <IconCopy size={ICON_SIZES.field} />,
                onClick: NOTHING,
              },
            ]}
            loneAct
          />
        }
        status="ready"
      >
        <Stack gap="md">
          {step === 'cancelled' && (
            <StatusBox
              state="cancelled"
              colour={undefined}
              icon={undefined}
              title={t('myDeliveries.cancelledTitle')}
              line={t('orders.cancelledWhy', { reason: request.cancelReason })}
              role="alert"
            />
          )}
          {step === 'delivered' && (
            <StatusBox
              state="delivered"
              colour={undefined}
              icon={undefined}
              title={t('myDeliveries.doneAt', { time: '10:42' })}
              line={t('myDeliveries.done')}
            />
          )}
          {taken && (
            <HeldPhotos
              photos={photos}
              shown={photos[0]}
              onShow={NOTHING}
              onRemove={NOTHING}
              alt={t('myDeliveries.photoAlt')}
              thumb={(n) => t('myDeliveries.photoThumb', { n })}
              remove={t('myDeliveries.removePhoto')}
              caption={t('myDeliveries.photoCount', { count: photos.length, max: PROOF_MAX })}
            />
          )}
          {step === 'failed' && (
            <StatusBox
              state="cancelled"
              colour={undefined}
              icon={undefined}
              glyph={<IconAlertTriangle size={ICON_SIZES.button} aria-hidden />}
              title={t('myDeliveries.unsent')}
              line={t('myDeliveries.unsentText')}
              role="alert"
            />
          )}
          <CustomerCard
            page={PAGE}
            customer={request.customer}
            acts={<CallAndMap customer={request.customer} />}
          />
          <AmountBox
            label={t('myDeliveries.collectLabel')}
            amount={collectWords(toCollectOf(request))!}
          />
          {!reasonsOpen && (
            <LineRows
              rows={linesOf(language).map((line) => ({
                key: line.productId,
                name: line.name,
                line: line.code,
                figure: `${numberOf(line.quantity, language)} ${line.unit}`,
              }))}
            />
          )}
          {state === 'waiting' && (
            <OpenPress
              stepColour="danger"
              icon={<IconCircleX size={ICON_SIZES.button} aria-hidden />}
              open={reasonsOpen}
              onToggle={() => setFailOpen(!failOpen)}
            >
              {t('myDeliveries.fail')}
            </OpenPress>
          )}
          {reasonsOpen && (
            <>
              <Radio.Group aria-label={t('orders.cancelWhy')} value={reason} onChange={setReason}>
                <Stack gap="xs">
                  {deliveryReasons(t).map((one) => (
                    <ChoiceCard key={one} value={one} on={one === reason}>
                      {one}
                    </ChoiceCard>
                  ))}
                </Stack>
              </Radio.Group>
              <Text {...TYPE.caption}>{t('myDeliveries.failHelp')}</Text>
            </>
          )}
        </Stack>
        <BottomBar column={WIDTHS.table}>
          {state === 'waiting' && back}
          {state !== 'waiting' ? (
            <BarPress
              tone="main"
              icon={<IconList size={ICON_SIZES.bar} aria-hidden />}
              onClick={NOTHING}
            >
              {t('myDeliveries.toList')}
            </BarPress>
          ) : reasonsOpen ? (
            <BarPress
              tone="danger"
              icon={<IconCircleX size={ICON_SIZES.bar} aria-hidden />}
              disabled={reason === ''}
              onClick={NOTHING}
            >
              {t('myDeliveries.failMain')}
            </BarPress>
          ) : step === 'waiting' ? (
            <BarPress
              tone="main"
              icon={<IconCamera size={ICON_SIZES.bar} aria-hidden />}
              onClick={NOTHING}
            >
              {t('myDeliveries.deliver')}
            </BarPress>
          ) : (
            <BarPress
              tone="success"
              icon={
                step === 'failed' ? (
                  <IconRefresh size={ICON_SIZES.bar} aria-hidden />
                ) : (
                  <IconCheck size={ICON_SIZES.bar} aria-hidden />
                )
              }
              onClick={NOTHING}
            >
              {step === 'failed' ? t('myDeliveries.resend') : t('myDeliveries.send')}
            </BarPress>
          )}
        </BottomBar>
      </PageShell>
    </Stack>
  );
}

/** The driver's delivery in five states: waiting, the photo taken, delivered, a send that failed and cancelled by the office. */
export const PhonePageStates = (
  [
    ['One delivery', 'waiting'],
    ['The photo taken', 'photo'],
    ['Delivered', 'delivered'],
    ['A send that failed', 'failed'],
    ['Cancelled by the office', 'cancelled'],
  ] as const
).map(([name, step]) => ({
  name,
  node: <DriverDelivery step={step} />,
  phone: true as const,
}));
