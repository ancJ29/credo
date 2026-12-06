import { type Language, photoAddressRequestOf } from '@credo/shared';
import { Image, Stack, Text, Title } from '@mantine/core';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { shownDay } from '../../day';
import { Loaded } from '../../frame/Loaded';
import { CustomerBlock, LinesTable, ProofPhoto } from '../../parts/OrderParts';
import { useMoney } from '../../number';
import { type PageProps, refusal, useLoad } from '../../page';
import { WEIGHTS } from '../../design-system/tokens';
import { ActionButton } from '../../components/atoms/ActionButton';
import { CopyFailed } from '../../parts/CopyAge';
import { PageShell } from '../../parts/PageShell';
import { FormMessage } from '../../components/molecules/FormMessage';
import { Panel } from '../../components/organisms/Panel';
import { SectionCard } from '../../components/organisms/SectionCard';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';

/**
 * One of the driver's requests opened on the phone: the customer, the goods and the money to
 * collect, and for a waiting one a single button, Delivered, which opens the camera. The photo is
 * made small and shown before it is sent, to send or to take again; a send that fails keeps it.
 * The office having cancelled the request first, the driver reads so and nothing is delivered.
 * On a phone nothing folds: the card, then the customer, the goods and the money open, the presses full width.
 */
export function MyDeliveryPage(page: PageProps) {
  const { api } = page;
  const { day = '', id = '' } = useParams();
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const loaded = useLoad(['delivery', day, id], () => api.getDelivery(day, id), page);
  const phone = usePhone();
  // A pull from the page's top reads the request again with what is drawn kept, while the page is read.
  const pulling = usePullMark(loaded.check, phone, t('common.copyRefresh'));
  const language = i18n.language as Language;
  /** The photo as it will be sent: made small, kept until it is sent. */
  const [photo, setPhoto] = useState<string | null>(null);
  const [problem, setProblem] = useState<'unusable' | 'failed' | null>(null);
  const [busy, setBusy] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const doc = loaded.data;

  async function choose(file: File | undefined) {
    if (!file) return;
    setProblem(null);
    try {
      setPhoto(await page.shrink(file));
    } catch {
      setProblem('unusable');
    }
  }

  async function send(version: string) {
    setBusy(true);
    setProblem(null);
    try {
      // The photo first: an address is asked for, the picture goes to it, then the request is marked
      // delivered. A stop between leaves the request waiting, and Send again asks afresh.
      const asked = await api.askPhotoAddress(day, id, photoAddressRequestOf(photo!));
      let result;
      if (asked.kind === 'address') {
        await api.putPhoto(asked.url, photo!);
        result = await api.deliver(day, id, { version });
      } else result = asked;
      if (result.kind === 'done') loaded.put(result.doc);
      else if (result.current) loaded.put(result.current);
      else loaded.reload();
      // Sent, or refused because the request is no longer waiting: the photo is not needed now.
      setPhoto(null);
    } catch (error) {
      refusal(error, page);
      setProblem('failed');
    }
    setBusy(false);
  }

  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {doc && (
        <PageShell
          title={t('orders.requestTitle', { number: doc.request.number })}
          back={{ href: '/my-deliveries', children: t('myDeliveries.back') }}
          card={{
            words: t('orders.forDay', { day: shownDay(doc.request.day, language) }),
            parent: t('nav.myDeliveries'),
          }}
          recordStatus={doc.request.state}
          status="ready"
          onRetry={loaded.reload}
        >
          {pulling}
          <CopyFailed failed={loaded.checkFailed} />
          {doc.request.state === 'cancelled' && (
            <FormMessage kind="error">{t('myDeliveries.cancelled')}</FormMessage>
          )}
          {doc.request.state === 'delivered' && (
            <FormMessage kind="success">{t('myDeliveries.done')}</FormMessage>
          )}
          {phone ? (
            <>
              <SectionCard record title={t('orders.customer')}>
                <CustomerBlock customer={doc.request.customer} />
              </SectionCard>
              <SectionCard record title={t('orders.lines')}>
                <LinesTable lines={doc.request.lines} total={doc.request.total} />
              </SectionCard>
            </>
          ) : (
            <>
              <Panel>
                <Stack gap="sm">
                  <Text>{t('orders.forDay', { day: shownDay(doc.request.day, language) })}</Text>
                  <CustomerBlock customer={doc.request.customer} />
                </Stack>
              </Panel>
              <LinesTable lines={doc.request.lines} total={doc.request.total} />
            </>
          )}
          <Text fw={WEIGHTS.title} size="lg">
            {t('orders.collect', { total: money(doc.request.total) })}
          </Text>
          {doc.request.state === 'delivered' && (
            <ProofPhoto page={page} day={doc.request.day} id={doc.request.id} />
          )}
          {doc.request.state === 'waiting' && (
            <Stack gap="sm">
              {/* The camera, opened by the buttons below; the picture it gives is chosen here. */}
              <input
                ref={camera}
                type="file"
                accept="image/*"
                capture="environment"
                aria-label={t('myDeliveries.photoField')}
                tabIndex={-1}
                style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
                onChange={(event) => void choose(event.currentTarget.files?.[0])}
              />
              {problem === 'unusable' && (
                <FormMessage kind="error">{t('myDeliveries.unusable')}</FormMessage>
              )}
              {problem === 'failed' && (
                <FormMessage kind="error">{t('myDeliveries.sendFailed')}</FormMessage>
              )}
              {photo === null ? (
                <ActionButton meaning="main" wide={phone} onClick={() => camera.current?.click()}>
                  {t('myDeliveries.deliver')}
                </ActionButton>
              ) : (
                <>
                  <Title order={3}>{t('myDeliveries.photoTitle')}</Title>
                  <Image src={photo} alt={t('myDeliveries.photoAlt')} radius="md" />
                  <ActionButton
                    meaning="main"
                    wide={phone}
                    busy={busy}
                    onClick={() => void send(doc.version)}
                  >
                    {t('myDeliveries.send')}
                  </ActionButton>
                  <ActionButton
                    meaning="other"
                    wide={phone}
                    onClick={() => camera.current?.click()}
                  >
                    {t('myDeliveries.again')}
                  </ActionButton>
                </>
              )}
            </Stack>
          )}
        </PageShell>
      )}
    </Loaded>
  );
}
