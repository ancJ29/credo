import {
  drawnLetters,
  type IconKind,
  isHexColour,
  markLettersAreDrawn,
  PICTURE_KINDS,
  type PictureKind,
} from '@credo/shared';
import { ColorInput, Stack, Text, TextInput } from '@mantine/core';
import { SettingSwitch } from '../components/atoms/SettingSwitch';
import { useDisclosure } from '@mantine/hooks';
import { useId } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { GroupPageProps } from '../groupPage';
import { smallIcon } from '../icons';
import { useMatches } from '../useMatches';
import { usePhone } from '../usePhone';
import { BrandingPreview } from './BrandingPreview';
import { ActionButton } from '../components/atoms/ActionButton';
import { ChangedField } from './ChangedField';
import { ColourButtons } from './ColourButtons';
import { IdentityFields } from './IdentityFields';
import { logoSet, markLettersOf, svgUrl } from '../logoSet';
import { markLetter } from '../markLetter';
import { LogoMaker } from './LogoMaker';
import { PictureField } from './PictureField';
import { SettingsSection } from '../components/molecules/SettingsSection';
import { paletteOfColour } from '../design-system/palettes';
import { PRESS_QUERY, WIDTHS } from '../design-system/tokens';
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
  /** Below 1200 the preview waits behind the title row's act. */
  const folded = useMatches(null, PRESS_QUERY);
  const codeId = useId();
  /** An icon's address where one is stored: the drawn one, which has no version, is no picture to remove. */
  const storedIcon = (kind: IconKind) =>
    pictures[kind]?.version ? pictures[kind].address : undefined;
  /** Whether no picture of the four is stored: the logo maker then replaces nothing. */
  const held = [
    pictures.logo?.address,
    pictures['logo-on-colour']?.address,
    storedIcon('tab-icon'),
    storedIcon('app-icon'),
  ].filter(Boolean).length;
  const noPicture = held === 0;
  /** The switches of the frame that are on. */
  const switchesOn = (['whiteHeader', 'whiteMenu', 'menuIcons'] as const).filter(
    (field) => draft[field],
  );
  const { t } = useTranslation();
  const brand = isHexColour(draft.colour) ? draft.colour : config.colour;
  const letter = markLetter(draft.name, draft.markLetters);
  /** The colour as a person calls it: its palette's name, or the code where it is none of them. */
  const palette = paletteOfColour(draft.colour);
  const colourName = palette ? t(`settings.palettes.${palette.name}`) : draft.colour;
  /** Whether the company was given letters the app draws: the tiles and the note then say them. */
  const lettered = draft.markLetters !== undefined && markLettersAreDrawn(draft.markLetters);
  /** Whether letters were typed that the app does not draw: the box says so, and its fold opens. */
  const lettersRefused = draft.markLetters !== undefined && !lettered;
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
      removeText={phone ? t('settings.pictureRemoveShort') : words.remove}
      message={messageOf(kind)}
      onChoose={onChoose(kind)}
      onRemove={() => onRemove(kind)}
    />
  );
  // With no icon of its own stored, the two icons are drawn by the app from the name, the letters and the colour: once
  // one of those differs from what is saved, the stored addresses are old and the preview draws them from the draft.
  const redrawn = was('colour', 'name', 'markLetters')
    ? logoSet(drawnLetters(draft.name, code ?? '', draft.markLetters).join(''), brand)
    : null;
  const tabIcon =
    redrawn !== null && !storedIcon('tab-icon')
      ? svgUrl(redrawn.tab)
      : (pictures['tab-icon']?.address ?? '');
  const appIcon =
    redrawn !== null && !storedIcon('app-icon')
      ? svgUrl(redrawn.app)
      : smallIcon(pictures['app-icon']?.address ?? '');
  const preview = (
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
      tabIcon={tabIcon}
      appIcon={appIcon}
      dirty={changed.length > 0}
      changed={{
        name: was('name', 'formattedName'),
        description: was('description'),
      }}
    />
  );
  return (
    <div className={classes.frame}>
      <div className={classes.group}>
        <div className={classes.cards}>
          <Stack gap="lg" className={classes.sections}>
            <SettingsSection
              title={t('settings.identity')}
              split
              fold={{
                line: draft.name,
                opens: draft.name.trim() === '',
              }}
            >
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
            <SettingsSection
              title={t('settings.pictures')}
              split
              fold={{
                // no line where there is no picture to count
                line: held === 0 ? undefined : t('settings.foldPictures', { count: held }),
                opens:
                  lettersRefused || PICTURE_KINDS.some((kind) => messageOf(kind) !== undefined),
              }}
            >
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
                      error={lettersRefused ? t('settings.markLettersNone') : undefined}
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
                          letters={draft.markLetters}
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
              </Stack>
            </SettingsSection>
            <SettingsSection
              title={t('settings.frame')}
              split
              fold={{
                line: [
                  t('settings.foldFrame', { colour: colourName }),
                  ...switchesOn.map((field) => t(`settings.${field}`)),
                ].join(' · '),
                lineTwo: true,
                opens: !isHexColour(draft.colour),
              }}
            >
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
                        w={WIDTHS.colour}
                        format="hex"
                        withEyeDropper={false}
                        value={draft.colour}
                        onChange={(colour) => change({ colour })}
                      />
                    </div>
                  </Stack>
                </ChangedField>
                <Stack gap="md" maw={WIDTHS.column}>
                  {(['whiteHeader', 'whiteMenu', 'menuIcons'] as const).map((field) => (
                    <ChangedField key={field} changed={was(field)} row>
                      <SettingSwitch
                        label={t(`settings.${field}`)}
                        start
                        checked={draft[field]}
                        onChange={(checked) => change({ [field]: checked })}
                      />
                    </ChangedField>
                  ))}
                </Stack>
              </Stack>
            </SettingsSection>
          </Stack>
        </div>
        {folded ? (
          preview
        ) : (
          <div className={classes.preview} data-bar={changed.length > 0 ? 'true' : undefined}>
            {preview}
          </div>
        )}
      </div>
    </div>
  );
}
