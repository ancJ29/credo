import { Drawer, Group, Text, Title } from '@mantine/core';
import { IconEye } from '@tabler/icons-react';
import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { IconAction } from '../components/atoms/IconAction';
import { ICON_SIZES, TYPE, WEIGHTS } from '../design-system/tokens';
import { BrandPreview } from './BrandPreview';
import { IconPreview } from './IconPreview';
import classes from './settings.module.css';
import { usePhone } from '../usePhone';

/** Whether the phone's preview drawer is open, and how it is closed: set by the page whose title row holds the "Preview" act (`PreviewAct`), read by `BrandingPreview`. With none set a phone draws no preview. */
export const PreviewSheet = createContext<{ opened: boolean; close: () => void } | undefined>(
  undefined,
);

/** The phone's way to the preview: its icon in the page's title row, named "Preview", opening the drawer `BrandingPreview` draws. */
export function PreviewAct({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <IconAction
      accent
      opens="dialog"
      label={t('settings.preview')}
      icon={<IconEye size={ICON_SIZES.bar} aria-hidden />}
      onClick={onOpen}
    />
  );
}

/** What Branding shows of itself as it will look: the header and the sign-in card, the tab and the phone icon, on the sunken surface, with "Includes unsaved changes" while the form differs from what is saved. On a phone it is the drawer the title row's `PreviewAct` opens, the same in a drawer. */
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
  const sheet = useContext(PreviewSheet);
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
    return sheet ? (
      <Drawer
        opened={sheet.opened}
        onClose={sheet.close}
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
    ) : null;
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
