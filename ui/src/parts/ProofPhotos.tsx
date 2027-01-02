import { type DeliveryPhotoItem, type Language } from '@credo/shared';
import { Box, Image, SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '../api';
import { ActionButton } from '../components/atoms/ActionButton';
import { MapLink } from '../components/atoms/MapLink';
import { PHOTO_SIDE, PhotoGap } from '../components/atoms/PhotoGap';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { dayOf, minuteOf } from '../day';
import { TYPE, WIDTHS } from '../design-system/tokens';
import { Loaded } from '../frame/Loaded';
import { type PageProps, useLoad } from '../page';
import { usePhone } from '../usePhone';
import { mapOf } from './OrderParts';
import { usePicture } from './usePicture';

/** One of a request's photos, drawn whole with its caption (who took it, when and how) and the way to the map where it has a place. Where there is no picture to draw, its place says why (`usePicture`); one that only did not load has a press that reads the addresses again. */
function ProofOne({
  api,
  photo,
  phone,
  language,
  cancelled,
  onRetry,
  onOpen,
  whole = false,
}: {
  /** The photo opened in its window: as wide as the window, whole, never taller than most of the screen. */
  whole?: boolean;
  /** Given for a photo of a grid: a press on the picture opens it whole. */
  onOpen?: (() => void) | undefined;
  api: Pick<Api, 'pictureIsGone'>;
  photo: DeliveryPhotoItem;
  phone: boolean;
  language: Language;
  cancelled: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const pictures = usePicture(api);
  const state = pictures.stateOf(photo.url);
  if (state === 'failed') {
    const again = () => {
      pictures.retry();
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
  const picture =
    state === 'shown' ? (
      <Image
        src={photo.url}
        alt={t(cancelled ? 'orders.proofAltAny' : 'orders.proofAlt')}
        radius="md"
        maw={phone || whole ? undefined : PROOF_WIDTH}
        // On a phone a proof is drawn whole at no more than half the screen's height, so what follows it is in reach.
        mah={whole ? '75dvh' : phone ? '50dvh' : undefined}
        fit={phone || whole ? 'contain' : undefined}
        // A grid's pictures are squares of one size, each cut to its square until it is opened.
        {...(onOpen ? { h: PHOTO_SIDE, fit: 'cover' as const } : {})}
        onError={() => pictures.onError(photo.url!)}
      />
    ) : (
      // no picture: its place says why, as high as a square of the grid, and opens nothing
      <Box h={PHOTO_SIDE} maw={phone || whole ? undefined : PROOF_WIDTH}>
        <PhotoGap kind={state === 'asking' ? undefined : state} />
      </Box>
    );
  return (
    <Stack gap="xs">
      {onOpen && state === 'shown' ? (
        <UnstyledButton onClick={onOpen}>{picture}</UnstyledButton>
      ) : (
        picture
      )}
      {taken && (
        <Text {...TYPE.caption}>
          {t(taken.source === 'file' ? 'orders.proofTakenFile' : 'orders.proofTaken', {
            name: taken.by,
            time: minuteOf(taken.at, language),
            day: dayOf(taken.at, language),
          })}
        </Text>
      )}
      {taken?.place && <MapLink url={mapOf(taken.place)} />}
    </Stack>
  );
}

/** A request's photos already read, stacked in the order kept, with no frame of their own: the section that holds them draws it (from 768 each at most 420 wide). As a `grid` (two across on a phone, four from 768) each of two or more is a square that opens whole in a window. `onRetry` reads their addresses again. */
export function ProofList({
  api,
  photos,
  onRetry,
  cancelled = false,
  grid = false,
}: {
  api: Pick<Api, 'pictureIsGone'>;
  photos: readonly DeliveryPhotoItem[];
  onRetry: () => void;
  cancelled?: boolean;
  grid?: boolean;
}) {
  const { t, i18n } = useTranslation();
  /** The place of the photo opened, so that one read again is drawn at its new address. */
  const [opened, setOpened] = useState<number | null>(null);
  const language = i18n.language as Language;
  const phone = usePhone();
  if (photos.length === 0) return null;
  // one photo stays whole: a square would cut it for nothing
  const gridded = grid && photos.length > 1;
  const drawn = photos.map((photo, at) => (
    <ProofOne
      key={at}
      api={api}
      photo={photo}
      phone={phone}
      language={language}
      cancelled={cancelled}
      onRetry={onRetry}
      onOpen={gridded ? () => setOpened(at) : undefined}
    />
  ));
  if (!gridded) return <Stack gap="md">{drawn}</Stack>;
  return (
    <>
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs">
        {drawn}
      </SimpleGrid>
      {opened !== null && photos[opened] && (
        <Dialog opened wide onClose={() => setOpened(null)} title={t('orders.proofAlt')}>
          <ProofOne
            api={api}
            photo={photos[opened]}
            phone={phone}
            language={language}
            cancelled={cancelled}
            onRetry={onRetry}
            whole
          />
        </Dialog>
      )}
    </>
  );
}

/** A delivered request's photos, drawn from the addresses its own route gives (`ProofList`). */
export function ProofPhotos({ page, id, grid }: { page: PageProps; id: string; grid?: boolean }) {
  const loaded = useLoad(['delivery-photo', id], () => page.api.getDeliveryPhoto(id), page, {
    fresh: true,
  });
  return (
    <Loaded status={loaded.status} onRetry={loaded.reload}>
      {loaded.data && (
        <ProofList
          api={page.api}
          photos={loaded.data.photos}
          grid={grid}
          onRetry={() => void loaded.check()}
        />
      )}
    </Loaded>
  );
}

/** The widest a delivery's photo is drawn on the order's page from 768. */
const PROOF_WIDTH = WIDTHS.field;
