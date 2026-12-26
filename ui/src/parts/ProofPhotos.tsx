import { type DeliveryPhotoItem, type Language } from '@credo/shared';
import { Image, Stack, Text } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import { dayOf, minuteOf } from '../day';
import { TYPE, WIDTHS } from '../design-system/tokens';
import { Loaded } from '../frame/Loaded';
import { type PageProps, useLoad } from '../page';
import { usePhone } from '../usePhone';

/** One of a request's photos, drawn whole with its caption (who took it, when and how). A picture that did not load says so in its own place, with a press that reads the addresses again. */
function ProofOne({
  photo,
  phone,
  language,
  cancelled,
  onRetry,
}: {
  photo: DeliveryPhotoItem;
  phone: boolean;
  language: Language;
  cancelled: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const [missing, setMissing] = useState(false);
  if (missing) {
    const again = () => {
      setMissing(false);
      onRetry();
    };
    return (
      <FormMessage
        kind="warning"
        act={
          <ActionButton meaning="plain" onClick={again}>
            {t('common.retry')}
          </ActionButton>
        }
      >
        {t('orders.proofMissing')}
      </FormMessage>
    );
  }
  const { taken } = photo;
  return (
    <Stack gap="xs">
      <Image
        src={photo.url}
        alt={t(cancelled ? 'orders.proofAltAny' : 'orders.proofAlt')}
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

/** A request's photos already read, stacked in the order kept, with no frame of their own: the section that holds them draws it (from 768 each at most 420 wide). `onRetry` reads their addresses again. */
export function ProofList({
  photos,
  onRetry,
  cancelled = false,
}: {
  photos: readonly DeliveryPhotoItem[];
  onRetry: () => void;
  cancelled?: boolean;
}) {
  const { i18n } = useTranslation();
  const language = i18n.language as Language;
  const phone = usePhone();
  if (photos.length === 0) return null;
  return (
    <Stack gap="md">
      {photos.map((photo, at) => (
        <ProofOne
          key={`${at}-${photo.url}`}
          photo={photo}
          phone={phone}
          language={language}
          cancelled={cancelled}
          onRetry={onRetry}
        />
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
      {loaded.data && (
        <ProofList photos={loaded.data.photos} onRetry={() => void loaded.check()} />
      )}
    </Loaded>
  );
}

/** The widest a delivery's photo is drawn on the order's page from 768. */
const PROOF_WIDTH = WIDTHS.field;
