import { type IconKind, isHexColour, markLettersAreDrawn, type PictureKind } from '@credo/shared';
import { ColorInput, Stack, Switch, Text, TextInput } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useId } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { GroupPageProps } from '../groupPage';
import { smallIcon } from '../icons';
import { usePhone } from '../usePhone';
import { BrandingPreview } from './BrandingPreview';
import { ActionButton } from '../components/atoms/ActionButton';
import { ChangedField } from './ChangedField';
import { ColourButtons } from './ColourButtons';
import { IdentityFields } from './IdentityFields';
import { markLettersOf } from '../logoSet';
import { markLetter } from '../markLetter';
import { LogoMaker } from './LogoMaker';
import { PictureField } from './PictureField';
import { SettingsSection } from '../components/atoms/SettingsSection';
import classes from './settings.module.css';

/** Branding's page: its three sections and the preview, each field that changed marked. */
export function BrandingPage({
  code,
  draft,
  config,
  changed,
  foldOpen,
  change,
  pictures,
  messageOf,
  onChoose,
  onRemove,
  logoMaker,
}: GroupPageProps) {
  const [making, { open: openMaker, close: closeMaker }] = useDisclosure(false);
  const was = (...fields: string[]) => fields.some((field) => changed.includes(field));
  const phone = usePhone();
  const codeId = useId();
  /** An icon's address where one is stored: the drawn one, which has no version, is no picture to remove. */
  const storedIcon = (kind: IconKind) =>
    pictures[kind]?.version ? pictures[kind].address : undefined;
  /** Whether no picture of the four is stored: the note under the tiles says what the app uses then. */
  const noPicture = [
    pictures.logo?.address,
    pictures['logo-on-colour']?.address,
    storedIcon('tab-icon'),
    storedIcon('app-icon'),
  ].every((address) => !address);
  const { t } = useTranslation();
  const brand = isHexColour(draft.colour) ? draft.colour : config.colour;
  const letter = markLetter(draft.name, draft.markLetters);
  /** Whether the company was given letters the app draws: the tiles and the note then say them. */
  const lettered = draft.markLetters !== undefined && markLettersAreDrawn(draft.markLetters);
  const iconNone = lettered
    ? t('settings.iconDrawnLetters', { letters: letter })
    : t('settings.iconDrawn');
  const tile = (
    kind: PictureKind,
    words: { label: string; none: string; choose: string; remove: string },
    address: string | undefined,
  ) => (
    <PictureField
      label={words.label}
      picture={address}
      none={words.none}
      letter={letter}
      brand={brand}
      choose={words.choose}
      chooseText={t(phone ? 'settings.pictureChooseShort' : 'settings.pictureChoose')}
      remove={words.remove}
      message={messageOf(kind)}
      onChoose={onChoose(kind)}
      onRemove={() => onRemove(kind)}
    />
  );
  return (
    <div className={classes.group}>
      <div className={classes.cards}>
        <Stack gap="lg" className={classes.sections}>
          <SettingsSection title={t('settings.identity')}>
            <IdentityFields
              name={draft.name}
              formattedName={draft.formattedName}
              description={draft.description}
              foldOpen={foldOpen}
              changed={{
                name: was('name'),
                formattedName: was('formattedName'),
                description: was('description'),
              }}
              onChange={(field, value) => change({ [field]: value })}
            />
          </SettingsSection>
          <SettingsSection title={t('settings.pictures')} beside>
            <Stack gap="sm">
              <div className={classes.tiles}>
                {tile(
                  'logo',
                  {
                    label: t('settings.logo'),
                    none: t('settings.logoNone'),
                    choose: t('settings.logoChoose'),
                    remove: t('settings.logoRemove'),
                  },
                  pictures.logo?.address,
                )}
                {tile(
                  'logo-on-colour',
                  {
                    label: t('settings.logoOnColour'),
                    none: t('settings.logoOnColourNone'),
                    choose: t('settings.logoOnColourChoose'),
                    remove: t('settings.logoOnColourRemove'),
                  },
                  pictures['logo-on-colour']?.address,
                )}
                {tile(
                  'tab-icon',
                  {
                    label: t('settings.tabIcon'),
                    none: iconNone,
                    choose: t('settings.tabIconChoose'),
                    remove: t('settings.tabIconRemove'),
                  },
                  storedIcon('tab-icon'),
                )}
                {tile(
                  'app-icon',
                  {
                    label: t('settings.appIcon'),
                    none: iconNone,
                    choose: t('settings.appIconChoose'),
                    remove: t('settings.appIconRemove'),
                  },
                  storedIcon('app-icon'),
                )}
              </div>
              {logoMaker && (
                <ChangedField changed={was('markLetters')}>
                  <TextInput
                    label={t('settings.markLetters')}
                    description={t('settings.markLettersHint')}
                    error={
                      draft.markLetters !== undefined && !lettered
                        ? t('settings.markLettersNone')
                        : undefined
                    }
                    value={draft.markLetters ?? ''}
                    onChange={(event) =>
                      change({ markLetters: markLettersOf(event.currentTarget.value) })
                    }
                  />
                </ChangedField>
              )}
              {logoMaker && (
                <div>
                  <ActionButton meaning="other" onClick={openMaker}>
                    {t('settings.logoMaker.open')}
                  </ActionButton>
                  {/* its own form must not sit inside the page's form */}
                  {making &&
                    createPortal(
                      <LogoMaker
                        opened={making}
                        onClose={closeMaker}
                        name={draft.name}
                        brand={brand}
                        whiteHeader={draft.whiteHeader}
                        replaces={!noPicture}
                        save={logoMaker.save}
                        draw={logoMaker.draw}
                      />,
                      document.body,
                    )}
                </div>
              )}
              {noPicture && (
                <Text size="sm" c="dimmed">
                  {lettered
                    ? t('settings.picturesNoneLetters', { letters: letter })
                    : t('settings.picturesNone')}
                </Text>
              )}
            </Stack>
          </SettingsSection>
          <SettingsSection title={t('settings.frame')}>
            <Stack gap="md">
              <ChangedField changed={was('colour')}>
                <Stack gap="md">
                  <ColourButtons colour={draft.colour} onPick={(colour) => change({ colour })} />
                  <div className={classes.code}>
                    <Text component="label" htmlFor={codeId} size="sm">
                      {t('settings.colour')}
                    </Text>
                    <ColorInput
                      id={codeId}
                      w={180}
                      format="hex"
                      withEyeDropper={false}
                      value={draft.colour}
                      onChange={(colour) => change({ colour })}
                    />
                  </div>
                </Stack>
              </ChangedField>
              {(['whiteHeader', 'whiteMenu', 'menuIcons'] as const).map((field) => (
                <ChangedField key={field} changed={was(field)} row>
                  <Switch
                    label={t(`settings.${field}`)}
                    aria-label={t(`settings.${field}`)}
                    labelPosition="left"
                    classNames={{ body: classes.switchBody }}
                    checked={draft[field]}
                    onChange={(event) => change({ [field]: event.currentTarget.checked })}
                  />
                </ChangedField>
              ))}
            </Stack>
          </SettingsSection>
        </Stack>
      </div>
      <div className={classes.preview}>
        <BrandingPreview
          code={code}
          name={draft.name}
          logo={pictures.logo?.address}
          headerLogo={pictures.logo?.address}
          headerLogoOnColour={pictures['logo-on-colour']?.address}
          formatted={draft.formattedName}
          description={draft.description}
          brand={brand}
          letters={draft.markLetters}
          whiteHeader={draft.whiteHeader}
          tabIcon={pictures['tab-icon']?.address ?? ''}
          appIcon={smallIcon(pictures['app-icon']?.address ?? '')}
          dirty={changed.length > 0}
          changed={{
            name: was('name', 'formattedName'),
            description: was('description'),
          }}
        />
      </div>
    </div>
  );
}
