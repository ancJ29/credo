import { Drawer, Group, Text, Title } from '@mantine/core';
import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { BottomSheet } from '../components/atoms/BottomSheet';
import { PRESS_QUERY, TYPE } from '../design-system/tokens';
import { BrandPreview } from './BrandPreview';
import { IconPreview } from './IconPreview';
import classes from './settings.module.css';
import { useMatches } from '../useMatches';

/** Whether the preview drawer of a screen below 1200 is open, and how it is closed: set by the page whose title row holds the "Preview" act (`PreviewAct`), read by `BrandingPreview`. With none set such a screen draws no preview. */
export const PreviewSheet = createContext<{ opened: boolean; close: () => void } | undefined>(
  undefined,
);

/** The way to the preview below 1200: its words "Preview" as a quiet act in the page's title row, saying it opens the dialog `BrandingPreview` draws as a drawer. */
export function PreviewAct({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  return (
    <ActionButton meaning="quiet" opens="dialog" onClick={onOpen}>
      {t('settings.preview')}
    </ActionButton>
  );
}

/** What Branding shows of itself as it will look: the header and the sign-in card, the tab and the phone icon, on the sunken surface, with "Includes unsaved changes" while the form differs from what is saved. Below 1200 it is the drawer the title row's `PreviewAct` opens, the same in a drawer. */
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
  const folded = useMatches(null, PRESS_QUERY);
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
  if (folded)
    return sheet ? (
      <BottomSheet
        opened={sheet.opened}
        onClose={sheet.close}
        title={t('settings.preview')}
        closeLabel={t('settings.previewClose')}
      >
        <Drawer.Body>
          <div className={classes.panel}>
            {note}
            {body}
          </div>
        </Drawer.Body>
      </BottomSheet>
    ) : null;
  return (
    <div className={classes.panel}>
      <Group justify="space-between" gap="xs">
        <Title order={3} {...TYPE.rowTitle}>
          {t('settings.preview')}
        </Title>
        {note}
      </Group>
      {body}
    </div>
  );
}
