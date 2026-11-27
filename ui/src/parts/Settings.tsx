import {
  type IconKind,
  isHexColour,
  isIconKind,
  type Language,
  LANGUAGES,
  logoIsValid,
  MAX_LOGO_BYTES,
  type PictureKind,
  type Pictures,
  type TenantConfig,
} from '@credo/shared';
import { Checkbox, ColorInput, NativeSelect, Stack, Switch, Text } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { type SubmitEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGE_NAMES } from '../i18n';
import { Loaded } from '../frame/Loaded';
import { ActionButton } from '../components/atoms/ActionButton';
import { BackLink } from '../components/atoms/BackLink';
import { FormMessage } from '../components/molecules/FormMessage';
import { PageHeader } from '../components/organisms/PageHeader';
import { PageState } from '../components/organisms/PageState';
import { TONES, WEIGHTS } from '../design-system/tokens';
import { makeIcon as makeIconReal, type MadeIcon, smallIcon } from '../icons';
import {
  changedFields,
  FIELD_WORDS,
  GROUPS,
  type GroupId,
  isDirty,
  isSaved,
  type SavedGroup,
  settingsAddress,
  withGroup,
} from '../settingsGroups';
import { BrandingPreview } from './BrandingPreview';
import { ChangedField } from './ChangedField';
import { ColourButtons } from './ColourButtons';
import { IdentityFields } from './IdentityFields';
import { markLetter } from './markLetter';
import { PictureField } from './PictureField';
import { SettingsLanding } from './SettingsLanding';
import { SettingsSaveBar } from './SettingsSaveBar';
import { SettingsSection } from './SettingsSection';
import classes from './settings.module.css';

type Props = {
  status: 'loading' | 'failed' | 'ready';
  /** The stored settings, or what was typed when the last save failed. */
  config: TenantConfig;
  /** How the last save ended; a save over a newer one is a conflict. */
  outcome: 'saved' | 'failed' | 'refused' | 'conflict' | null;
  saving: boolean;
  /** The stored settings with one group's change. */
  onSave: (config: TenantConfig) => void;
  /** The group the address names, or none for the landing. */
  group: GroupId | null;
  onRetry: () => void;
  /** Shows the newer settings after a conflict. */
  onReload: () => void;
  /** The company's pictures as the settings' reply names them: each is saved at its choice, never with the rest. */
  pictures: Pictures;
  /** The page takes a picture chosen (a data URL) or removed (none), and saves it at once. */
  onPicture: (kind: PictureKind, picture: string | null, small?: string) => void;
  /** How the last picture's save ended, and which picture it was. */
  pictureOutcome: {
    kind: PictureKind;
    outcome: 'saved' | 'failed' | 'refused' | 'conflict';
  } | null;
  /** Where the mock draws a form already typed in: what the draft starts as, over the stored `config`. */
  typed?: TenantConfig;
  /** Why a logo was refused at the chooser, where the mock draws it before any file is chosen. */
  logoRefusal?: LogoRefusal;
  /** Makes an icon's file the sides its kind asks; the browser's canvas, which the tests put a stand-in for. */
  makeIcon?: (file: File, kind: IconKind) => Promise<MadeIcon>;
};

type LogoRefusal = 'logoNotImage' | 'logoTooLarge' | 'iconTooSmall' | 'iconTooLarge';

/** What each outcome of a picture's save says, and in which kind of message. */
const PICTURE_OUTCOMES = {
  saved: { kind: 'saved', word: 'settings.saved' },
  failed: { kind: 'error', word: 'settings.saveFailed' },
  refused: { kind: 'error', word: 'settings.saveRefused' },
  conflict: { kind: 'error', word: 'settings.conflict' },
} as const;

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.readAsDataURL(file);
  });

function SettingsForm({
  group,
  config,
  outcome,
  saving,
  onSave,
  onReload,
  pictures,
  onPicture,
  pictureOutcome,
  logoRefusal,
  typed,
  makeIcon = makeIconReal,
}: Props) {
  const { t } = useTranslation();
  /** On a phone the pictures are a list and the preview waits behind a row. */
  const phone = useMediaQuery('(max-width: 47.99em)');
  const codeId = useId();
  const [draft, setDraft] = useState(typed ?? config);
  const change = (next: Partial<TenantConfig>) => setDraft((was) => ({ ...was, ...next }));
  /** The outcome last drawn: a save that ended saved takes the group's saved values into the draft, so what the back end trimmed is no longer "unsaved". */
  const [drawn, setDrawn] = useState(outcome);
  const justSaved = GROUPS.filter(isSaved).find((candidate) => candidate.id === group);
  if (drawn !== outcome) {
    setDrawn(outcome);
    if (outcome === 'saved' && justSaved) setDraft((was) => withGroup(was, config, justSaved));
  }
  /** Why the file just chosen for each picture was not taken: it is told to no one. */
  const [refused, setRefused] = useState<Partial<Record<PictureKind, LogoRefusal | null>>>({
    logo: logoRefusal ?? null,
  });

  const choosePicture = (kind: PictureKind) => (file: File | null) => {
    if (!file) return;
    const refusal = !file.type.startsWith('image/')
      ? 'logoNotImage'
      : file.size > MAX_LOGO_BYTES
        ? 'logoTooLarge'
        : null;
    const refuse = (why: LogoRefusal | null) => setRefused((was) => ({ ...was, [kind]: why }));
    refuse(refusal);
    if (refusal) return;
    if (!isIconKind(kind))
      return void readAsDataUrl(file).then((picture) => onPicture(kind, picture));
    // An icon is made the sides its kind asks, in the browser, and saved at once with its second size.
    // The made icon's bytes are bounded as the save bounds them, so a refusal here has a word of its own.
    void makeIcon(file, kind).then(
      (made) =>
        made === 'tooSmall'
          ? refuse('iconTooSmall')
          : !logoIsValid(made.picture) || (made.small !== undefined && !logoIsValid(made.small))
            ? refuse('iconTooLarge')
            : onPicture(kind, made.picture, made.small),
      () => refuse('logoNotImage'),
    );
  };

  /** A removal saves, so the refusal of the file chosen before it is cleared with it. */
  const remove = (kind: PictureKind) => {
    setRefused((was) => ({ ...was, [kind]: null }));
    onPicture(kind, null);
  };

  /** An icon's address where one is stored: the drawn one, which has no version, is no picture to remove. */
  const storedIcon = (kind: IconKind) =>
    pictures[kind]?.version ? pictures[kind].address : undefined;

  /** What sits under a picture's field: its refusal at the chooser, else how its save ended. */
  const messageOf = (kind: PictureKind) => {
    const why = refused[kind];
    if (why) {
      return { kind: 'error' as const, text: t(`settings.${why}`, { max: MAX_LOGO_BYTES / 1024 }) };
    }
    if (pictureOutcome?.kind !== kind) return undefined;
    const said = PICTURE_OUTCOMES[pictureOutcome.outcome];
    return { kind: said.kind, text: t(said.word) };
  };

  /** Whether no picture of the four is stored: the note under the tiles says what the app uses then. */
  const noPicture = [
    pictures.logo?.address,
    pictures['logo-on-colour']?.address,
    storedIcon('tab-icon'),
    storedIcon('app-icon'),
  ].every((address) => !address);

  const found = GROUPS.find((candidate) => candidate.id === group);
  const dirtyIds = GROUPS.filter((candidate) => isDirty(candidate, config, draft)).map(
    (candidate) => candidate.id,
  );

  /** A saved group's page: its sections, and the bar while it holds a change. */
  const savedPage = (saved: SavedGroup) => {
    const changed = changedFields(saved, config, draft);
    const why = saved.problem(draft);
    const problem = why && t(why);
    return (
      <form
        onSubmit={(event: SubmitEvent) => {
          event.preventDefault();
          onSave(withGroup(config, draft, saved));
        }}
      >
        <Stack gap="lg">
          {outcome === 'failed' && (
            <FormMessage kind="error">{t('settings.saveFailed')}</FormMessage>
          )}
          {outcome === 'refused' && (
            <FormMessage kind="error">{t('settings.saveRefused')}</FormMessage>
          )}
          {outcome === 'conflict' && (
            <FormMessage
              kind="warning"
              act={
                <ActionButton meaning="other" onClick={onReload}>
                  {t('settings.conflictReload')}
                </ActionButton>
              }
            >
              {t('settings.conflict')}
            </FormMessage>
          )}
          {saved.id === 'branding' ? brandingPage(changed) : languagesPage}
          {changed.length > 0 && (
            <SettingsSaveBar
              group={t(`settings.group.${saved.id}.name`)}
              fields={changed.map((field) => t(FIELD_WORDS[field]))}
              problem={problem}
              saving={saving}
              onUndo={() => setDraft((was) => withGroup(was, config, saved))}
            />
          )}
        </Stack>
      </form>
    );
  };

  /** Branding's page: its three sections and the preview, each field that changed marked. */
  const brandingPage = (changed: readonly string[]) => {
    const was = (...fields: string[]) => fields.some((field) => changed.includes(field));
    const brand = isHexColour(draft.colour) ? draft.colour : config.colour;
    const letter = markLetter(draft.name);
    const tile = (
      kind: PictureKind,
      words: { label: string; hint: string; none: string; choose: string; remove: string },
      address: string | undefined,
    ) => (
      <PictureField
        label={words.label}
        hint={words.hint}
        picture={address}
        none={words.none}
        letter={letter}
        colour={brand}
        choose={words.choose}
        chooseText={t(phone ? 'settings.pictureChooseShort' : 'settings.pictureChoose')}
        remove={words.remove}
        message={messageOf(kind)}
        onChoose={choosePicture(kind)}
        onRemove={() => remove(kind)}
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
              line={t('settings.picturesNote')}
              beside
            >
              <Stack gap="sm">
                <div className={classes.tiles}>
                  {tile(
                    'logo',
                    {
                      label: t('settings.logo'),
                      hint: t('settings.logoHint'),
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
                      hint: t('settings.logoOnColourHint'),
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
                      hint: t('settings.tabIconHint'),
                      none: t('settings.iconDrawn'),
                      choose: t('settings.tabIconChoose'),
                      remove: t('settings.tabIconRemove'),
                    },
                    storedIcon('tab-icon'),
                  )}
                  {tile(
                    'app-icon',
                    {
                      label: t('settings.appIcon'),
                      hint: t('settings.appIconHint'),
                      none: t('settings.iconDrawn'),
                      choose: t('settings.appIconChoose'),
                      remove: t('settings.appIconRemove'),
                    },
                    storedIcon('app-icon'),
                  )}
                </div>
                {noPicture && (
                  <Text size="sm" c="dimmed">
                    {t('settings.picturesNone')}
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
            name={draft.name}
            logo={pictures.logo?.address}
            headerLogo={pictures.logo?.address}
            headerLogoOnColour={pictures['logo-on-colour']?.address}
            formatted={draft.formattedName}
            description={draft.description}
            brand={brand}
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
  };

  /** The languages in use, each with its line (the default one cannot be turned off, and says why), and the default among those in use. */
  const languagesPage = (
    <Stack gap="lg" className={classes.sections}>
      <SettingsSection title={t('settings.languages')}>
        <Checkbox.Group
          value={draft.languages}
          onChange={(languages) =>
            change({ languages: LANGUAGES.filter((language) => languages.includes(language)) })
          }
        >
          <Stack gap="sm">
            {LANGUAGES.map((language) => (
              <Checkbox
                key={language}
                value={language}
                label={LANGUAGE_NAMES[language]}
                disabled={language === draft.defaultLanguage}
                description={t(
                  language === draft.defaultLanguage
                    ? 'settings.languageDefaultLine'
                    : 'settings.languageLine',
                )}
              />
            ))}
          </Stack>
        </Checkbox.Group>
      </SettingsSection>
      <SettingsSection
        title={t('settings.defaultLanguage')}
        line={t('settings.defaultLanguageHint')}
      >
        <NativeSelect
          aria-label={t('settings.defaultLanguage')}
          value={draft.defaultLanguage}
          data={draft.languages.map((language) => ({
            value: language,
            label: LANGUAGE_NAMES[language],
          }))}
          onChange={(event) => change({ defaultLanguage: event.currentTarget.value as Language })}
        />
      </SettingsSection>
    </Stack>
  );

  if (!found) return <SettingsLanding config={config} unsaved={dirtyIds} />;
  const name = t(`settings.group.${found.id}.name`);
  return (
    <Stack gap="lg">
      <BackLink href={settingsAddress()}>{t('settings.title')}</BackLink>
      <PageHeader
        title={name}
        subtitle={isSaved(found) ? t(`settings.group.${found.id}.line`) : undefined}
        actions={
          outcome === 'saved' && (
            <Text role="status" fw={WEIGHTS.label} c={TONES.success}>
              {t('settings.savedMark')}
            </Text>
          )
        }
      />
      {isSaved(found) ? (
        savedPage(found)
      ) : (
        <PageState
          state="empty"
          title={t('settings.comingTitle')}
          add={
            <ActionButton meaning="other" to={settingsAddress()}>
              {t('settings.comingBack')}
            </ActionButton>
          }
        >
          {t('settings.comingText', { group: name.toLocaleLowerCase() })}
        </PageState>
      )}
    </Stack>
  );
}

/** The company's settings: a landing of every group, and a page for each, each saved alone. */
export function Settings(props: Props) {
  const { t } = useTranslation();
  return (
    <>
      {props.status !== 'ready' && <PageHeader title={t('settings.title')} />}
      <Loaded status={props.status} onRetry={props.onRetry}>
        <SettingsForm {...props} />
      </Loaded>
    </>
  );
}
