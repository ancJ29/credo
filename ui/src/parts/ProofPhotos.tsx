import { type DeliveryPhotoItem, type Language } from '@credo/shared';
import { Image, Stack, Text } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { dayOf, minuteOf } from '../day';
import { TYPE, WIDTHS } from '../design-system/tokens';
import { Loaded } from '../frame/Loaded';
import { type PageProps, useLoad } from '../page';
import { usePhone } from '../usePhone';

/** One of a request's photos, drawn whole with its caption (who took it, when and how). A picture that never arrived says so in its own place. */
function ProofOne({
  photo,
  phone,
  language,
}: {
  photo: DeliveryPhotoItem;
  phone: boolean;
  language: Language;
}) {
  const { t } = useTranslation();
  const [missing, setMissing] = useState(false);
  if (missing) return <FormMessage kind="warning">{t('orders.proofMissing')}</FormMessage>;
  const { taken } = photo;
  return (
    <Stack gap="xs">
      <Image
        src={photo.url}
        alt={t('orders.proofAlt')}
        radius="md"
        maw={phone ? undefined : PROOF_WIDTH}
        // On a phone a proof is drawn whole at no more than half the screen's height, so what follows it is in reach.
        mah={phone ? '50dvh' : undefined}
        fit={phone ? 'contain' : undefined}
        onError={() => setMissing(true)}
      />
      {taken && (
        <Text {...TYPE.caption}>
          {t(taken.source === 'file' ? 'orders.proofTakenFile' : 'orders.proofTaken', {
            name: taken.by,
            time: minuteOf(taken.at, language),
            day: dayOf(taken.at, language),
          })}
        </Text>
      )}
    </Stack>
  );
}

/** A request's photos already read, stacked in the order kept, with no frame of their own: the section that holds them draws it (from 768 each at most 420 wide). */
export function ProofList({ photos }: { photos: readonly DeliveryPhotoItem[] }) {
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = usePhone();
  return (
    <Stack gap="md">
      {photos.map((photo, at) => (
        <ProofOne key={`${at}-${photo.url}`} photo={photo} phone={phone} language={language} />
      ))}
    </Stack>
  );
}

/** A delivered request's photos, drawn from the addresses its own route gives (`ProofList`). */
export function ProofPhotos({ page, id }: { page: PageProps; id: string }) {
  const loaded = useLoad(['delivery-photo', id], () => page.api.getDeliveryPhoto(id), page, {
    fresh: true,
  });
  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {loaded.data && <ProofList photos={loaded.data.photos} />}
    </Loaded>
  );
}

/** The widest a delivery's photo is drawn on the order's page from 768. */
const PROOF_WIDTH = WIDTHS.field;
