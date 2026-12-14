import { Group, Stack, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { DoorHeading } from '../components/atoms/DoorHeading';
import { DoorCard } from '../components/organisms/DoorCard';
import { ColourScope } from '../design-system/ColourScope';
import { TYPE } from '../design-system/tokens';
import { drawnLogos } from '../logoSet';
import { headerLook, HeaderBrand } from '../frame/Shell';

/** The preview's header and sign-in card, without a block or a title of their own (the page that holds them gives both), that show a company header and the title of its sign-in card in the colour given, with the logo on the card, the logos of the header (which chooses between them as the app header does), the formatted name and the description where given, before anything is saved; both pictures are hidden from a reader and take no focus, only the title and two captions are read. */
export function BrandPreview({
  name,
  logo,
  headerLogo,
  headerLogoOnColour,
  formatted,
  description,
  brand,
  whiteHeader,
  changed,
}: {
  name: string;
  logo?: string;
  headerLogo?: string;
  headerLogoOnColour?: string;
  formatted?: string;
  description?: string;
  brand: string;
  whiteHeader?: boolean;
  /** The name or the description of the card that changed and is not saved yet: outlined. */
  changed?: { name?: boolean; description?: boolean };
}) {
  const { t } = useTranslation();
  const white = !!whiteHeader;
  const drawn = drawnLogos(name, brand);
  return (
    <ColourScope colour={brand}>
      <Stack gap="lg">
        <Stack gap="xs">
          <Text {...TYPE.caption}>{t('settings.previewHeader')}</Text>
          <div aria-hidden inert data-preview="header" {...headerLook(white)}>
            <Group h={56} px="md" wrap="nowrap">
              <HeaderBrand
                name={name}
                formatted={formatted}
                logo={headerLogo}
                logoOnColour={headerLogoOnColour}
                drawn={drawn}
                white={white}
              />
            </Group>
          </div>
        </Stack>
        <Stack gap="xs">
          <Text {...TYPE.caption}>{t('settings.previewCard')}</Text>
          <div aria-hidden inert data-preview="card">
            <DoorCard
              name={name}
              logo={logo}
              drawn={drawn.logo}
              formatted={formatted}
              description={description}
              changed={changed}
            >
              <DoorHeading title={t('auth.title')} />
            </DoorCard>
          </div>
        </Stack>
      </Stack>
    </ColourScope>
  );
}
