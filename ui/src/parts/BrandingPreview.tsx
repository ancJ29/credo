import { Drawer, Group, Text, Title, UnstyledButton } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconChevronDown } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { inkOn } from '../design-system/onBrand';
import { TYPE, WEIGHTS } from '../design-system/tokens';
import { BrandPreview } from './BrandPreview';
import { IconPreview } from './IconPreview';
import { markLetter } from '../markLetter';
import classes from './settings.module.css';
import { usePhone } from '../usePhone';

/** What Branding shows of itself as it will look: the header and the sign-in card, the tab and the phone icon, on the sunken surface, with "Includes unsaved changes" while the form differs from what is saved. On a phone it is one row, "Preview", that opens the same in a drawer. */
export function BrandingPreview({
  code,
  name,
  logo,
  headerLogo,
  headerLogoOnColour,
  formatted,
  description,
  brand,
  letters,
  whiteHeader,
  tabIcon,
  appIcon,
  dirty,
  changed,
}: {
  /** The company's code where its page knows it. */
  code?: string;
  name: string;
  logo?: string;
  headerLogo?: string;
  headerLogoOnColour?: string;
  formatted?: string;
  description?: string;
  brand: string;
  /** The company's mark letters, where it was given any. */
  letters?: string;
  whiteHeader?: boolean;
  tabIcon: string;
  appIcon: string;
  /** Whether the form differs from what is saved. */
  dirty: boolean;
  /** The texts of the card that changed. */
  changed?: { name?: boolean; description?: boolean };
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const [opened, { open, close }] = useDisclosure(false);
  const note = dirty && <Text {...TYPE.caption}>{t('settings.previewChanged')}</Text>;
  const body = (
    <div className={classes.panelBody}>
      <BrandPreview
        code={code}
        name={name}
        logo={logo}
        headerLogo={headerLogo}
        headerLogoOnColour={headerLogoOnColour}
        formatted={formatted}
        description={description}
        brand={brand}
        letters={letters}
        whiteHeader={whiteHeader}
        changed={changed}
      />
      <IconPreview name={name} tabIcon={tabIcon} appIcon={appIcon} />
    </div>
  );
  if (phone)
    return (
      <>
        <UnstyledButton className={classes.previewRow} onClick={open} aria-haspopup="dialog">
          <span
            className={classes.mark}
            style={{ background: brand, color: inkOn(brand) }}
            aria-hidden
          >
            {markLetter(name, letters)}
          </span>
          <span style={{ flex: 1 }}>
            <Text fw={WEIGHTS.emphasis}>{t('settings.preview')}</Text>
          </span>
          <IconChevronDown size={18} aria-hidden />
        </UnstyledButton>
        <Drawer
          opened={opened}
          onClose={close}
          position="bottom"
          size="90%"
          title={t('settings.preview')}
          closeButtonProps={{ 'aria-label': t('settings.previewClose') }}
        >
          <div className={classes.panel}>
            {note}
            {body}
          </div>
        </Drawer>
      </>
    );
  return (
    <div className={classes.panel}>
      <Group justify="space-between" gap="xs">
        <Title order={3} fz="sm" fw={WEIGHTS.title}>
          {t('settings.preview')}
        </Title>
        {note}
      </Group>
      {body}
    </div>
  );
}
