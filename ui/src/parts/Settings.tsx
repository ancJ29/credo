import {
  type IconKind,
  isIconKind,
  logoIsValid,
  MAX_LOGO_BYTES,
  type PictureKind,
  type Pictures,
  type SettingsShown,
  type TenantConfig,
} from '@credo/shared';
import { Stack } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  type ComponentProps,
  type Dispatch,
  type SetStateAction,
  type SubmitEvent,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Loaded } from '../frame/Loaded';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { BackLink } from '../components/atoms/BackLink';
import { PageHeader } from '../components/organisms/PageHeader';
import { PageState } from '../components/organisms/PageState';
import { FormMessage } from '../components/molecules/FormMessage';
import { drawSvg, makeIcon as makeIconReal, type MadeIcon } from '../icons';
import type { SetEnd, SetPicture } from '../groupPage';
import {
  changedFields,
  FIELD_WORDS,
  GROUPS,
  type GroupId,
  isApart,
  isDirty,
  type SavedGroup,
  withGroup,
} from '../settingsGroups';
import type { PageProps } from '../page';
import { PreviewAct, PreviewSheet } from './BrandingPreview';
import { SettingsLanding } from './SettingsLanding';
import { SaveBar } from '../components/organisms/SaveBar';
import { useDraft } from '../useDraft';
import { useSectionBack } from './sectionBack';
import { PRESS_QUERY } from '../design-system/tokens';
import { useMatches } from '../useMatches';
import { usePhone } from '../usePhone';

type Props = {
  /** The company's code where the page knows it. */
  code?: string;
  status: 'loading' | 'failed' | 'ready';
  /** The stored settings. */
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
  /** The page's own title, line and way back, drawn in place of the group's name and the way back to Settings (and, while the settings load, of "Settings"): another screen's use of the root's page. */
  head?: Pick<ComponentProps<typeof PageHeader>, 'title' | 'back' | 'tag'>;
  /** The groups the landing draws: a group set false is left out. None draws every group, as the operator's page and the gallery do. */
  shown?: SettingsShown;
  /** What a group that keeps its own record is drawn with: the staff area's page props, which carry who is signed in. None draws such a group nowhere. */
  apart?: PageProps;
  /** Where the mock draws a form already typed in: what the draft starts as, over the stored `config`. */
  typed?: TenantConfig;
  /** Where the mock draws the formatted-name fold open, as the walk has opened it. */
  foldOpen?: boolean;
  /** Why a logo was refused at the chooser, where the mock draws it before any file is chosen. */
  logoRefusal?: LogoRefusal;
  /** Makes an icon's file the sides its kind asks; the browser's canvas, which the tests put a stand-in for. */
  makeIcon?: (file: File, kind: IconKind) => Promise<MadeIcon>;
  /** Saves a set of logos one picture after another; given, the Branding page can make one (the console's page of a client). */
  onLogoSet?: (set: SetPicture[]) => Promise<SetEnd>;
  /** Draws an SVG as a PNG of a side; the browser's canvas, which the tests put a stand-in for. */
  drawSvg?: (drawing: string, side: number) => Promise<string>;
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
  code,
  draft,
  setDraft,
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
  foldOpen,
  makeIcon = makeIconReal,
  onLogoSet,
  drawSvg: draw = drawSvg,
  apart,
  head,
  shown,
}: Props & {
  /** What the form holds: the stored settings with this person's changes. */
  draft: TenantConfig;
  setDraft: Dispatch<SetStateAction<TenantConfig>>;
}) {
  const { t } = useTranslation();
  const sectionBack = useSectionBack();
  const phone = usePhone();
  /** Below 1200, where Branding's preview waits behind the title row's act. */
  const folded = useMatches(null, PRESS_QUERY);
  /** Whether Branding's preview, which a phone opens from the title row, is open. */
  const [previewOpened, { open: openPreview, close: closePreview }] = useDisclosure(false);
  const change = (next: Partial<TenantConfig>) => setDraft((was) => ({ ...was, ...next }));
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
          {/* The save done is the header's mark, so only what went wrong is said here. */}
          <SaveMessage
            outcome={outcome === 'saved' ? null : outcome}
            words={{
              saved: t('settings.savedMark'),
              failed: t('settings.saveFailed'),
              forbidden: t('settings.saveFailed'),
              // only Branding holds the logo, the name and the colour its words name
              refused: t(saved.id === 'branding' ? 'settings.saveRefused' : 'setup.saveRefused'),
              conflict: t('settings.conflict'),
              reload: t('settings.conflictReload'),
            }}
            onReload={onReload}
          />
          <saved.page
            code={code}
            draft={draft}
            config={config}
            changed={changed}
            change={change}
            foldOpen={foldOpen}
            pictures={pictures}
            messageOf={messageOf}
            onChoose={choosePicture}
            onRemove={remove}
            logoMaker={onLogoSet && { save: onLogoSet, draw }}
          />
          {changed.length > 0 && (
            <SaveBar
              fields={changed.map((field) => t(FIELD_WORDS[field]))}
              problem={problem}
              busy={saving}
              onUndo={() => setDraft((was) => withGroup(was, config, saved))}
            />
          )}
        </Stack>
      </form>
    );
  };

  if (!found)
    return <SettingsLanding config={config} unsaved={dirtyIds} user={apart?.user} shown={shown} />;
  const name = t(`settings.group.${found.id}.name`);
  if (isApart(found)) {
    // Its page draws its own title and way back and saves itself; to anyone it does not allow it is the forbidden notice.
    return (
      <Stack gap="lg">
        {apart && found.allowed(apart.user) ? (
          <found.page {...apart} />
        ) : (
          <>
            {sectionBack && <BackLink href={sectionBack.href}>{sectionBack.children}</BackLink>}
            <PageState state="forbidden" title={t('forbidden.title')}>
              {t('forbidden.text')}
            </PageState>
          </>
        )}
      </Stack>
    );
  }
  const back = head?.back ?? sectionBack;
  const savedMark = outcome === 'saved' && (
    <FormMessage kind="saved">{t('settings.savedMark')}</FormMessage>
  );
  // Below 1200 Branding's preview is the title row's one act: on a phone, where the row has a way back, the saved mark goes under it, else the act stands beside the mark.
  const previewAct = folded && found.id === 'branding' && <PreviewAct onOpen={openPreview} />;
  const inRow = phone && !!previewAct && !!back;
  return (
    <PreviewSheet.Provider value={{ opened: previewOpened, close: closePreview }}>
      <Stack gap="lg">
        <PageHeader
          title={head?.title ?? name}
          subtitle={inRow && savedMark}
          tag={head?.tag}
          back={back}
          phoneAct={inRow && previewAct}
          actions={
            !inRow &&
            (previewAct ? (
              <>
                {savedMark}
                {previewAct}
              </>
            ) : (
              savedMark
            ))
          }
        />
        {savedPage(found)}
        {/* outside the form: it saves itself */}
        {apart && 'under' in found && <found.under {...apart} />}
      </Stack>
    </PreviewSheet.Provider>
  );
}

/** The company's settings: a landing of every group, and a page for each, each saved alone. */
export function Settings(props: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useDraft(props.config, props.outcome, props.group, props.typed);
  return (
    <>
      {props.status !== 'ready' && (
        <PageHeader title={props.head?.title ?? t('settings.title')} back={props.head?.back} />
      )}
      <Loaded status={props.status} onRetry={props.onRetry}>
        <SettingsForm {...props} draft={draft} setDraft={setDraft} />
      </Loaded>
    </>
  );
}
