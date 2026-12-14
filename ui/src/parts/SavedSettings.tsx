import type { ConfigDoc, PictureKind, SettingsShown, TenantConfig } from '@credo/shared';
import { type ComponentProps, useEffect, useState } from 'react';
import { type Api, ApiError, type PictureResult, type SaveResult } from '../api';
import type { SetEnd, SetPicture } from '../groupPage';
import { type PageProps, type Read, refusal } from '../page';
import { type GroupId, SAVED_SHOWN_MS } from '../settingsGroups';
import { type Outcome, useSave } from '../useSave';
import { Settings } from './Settings';

/** The two calls a settings page is wired to: the settings saved over the version read, and a picture saved over its tag. */
export type SettingsCalls = {
  save: (config: TenantConfig, version: string) => Promise<SaveResult>;
  savePicture: (
    kind: PictureKind,
    picture: string | null,
    version: string | null,
    small?: string,
  ) => Promise<PictureResult>;
};

/** The company's own calls: its routes, with the person's session. */
export const companyCalls = (api: Api): SettingsCalls => ({
  save: (config, version) => api.saveConfig(config, version),
  savePicture: (kind, picture, version, small) => api.savePicture(kind, picture, version, small),
});

/** The operator's calls for one client: its routes, with the operator's session. A conflict comes without its settings, as the company's own save answers it; the reload reads them. */
export const clientCalls = (api: Api, code: string): SettingsCalls => ({
  save: async (config, version) => {
    const result = await api.setClientSettings(code, { config, version });
    return result.kind === 'saved' ? result : { kind: 'conflict' };
  },
  savePicture: (kind, picture, version, small) =>
    api.setClientPicture(code, kind, picture, version, small),
});

type Props = {
  calls: SettingsCalls;
  /** The company's code where the page knows it. */
  code?: string;
  /** The group the page shows, or none for the landing. */
  group: GroupId | null;
  doc: ConfigDoc;
  /** The settings now stored, after a save: the whole page draws from them. */
  onDoc: (doc: ConfigDoc) => void;
  /** Reads the settings again and keeps them: the settings read, or null when the read failed (the page says so). */
  check: () => Promise<Read<ConfigDoc>>;
  onSignedOut: () => void;
  /** A 403 means what the person may do changed: the app reads who they are again. */
  onForbidden?: () => void;
  /** What a group that keeps its own record is drawn with. */
  apart?: PageProps;
  /** The page's own title and way back, in place of the root's. */
  head?: ComponentProps<typeof Settings>['head'];
  /** The groups the landing draws; none draws every group. */
  shown?: SettingsShown;
  /** Whether the Branding page can make a set of logos: the console's page of a client. */
  logoMaker?: boolean;
};

/** What a save left, as the settings page words it: a 403 says no more than a failure does. */
const ENDED = {
  forbidden: 'failed',
  failed: 'failed',
  refused: 'refused',
  conflict: 'conflict',
} as const;

const endedOf = (outcome: Outcome<ConfigDoc>) => (outcome ? ENDED[outcome.kind] : null);

/** Settings wired to calls: a save sends the version it was read at, and an outcome that is
 * not "saved" keeps what was typed. The company's own page and the operator's page of a client
 * both draw it, each with its own calls. */
export function SavedSettings({
  calls,
  code,
  group,
  doc,
  onDoc,
  check,
  onSignedOut,
  onForbidden,
  apart,
  head,
  shown,
  logoMaker,
}: Props) {
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>('ready');
  /** The settings as drawn while they are read again (`from`, the page's own record when the read began), and the newer ones the read answered (`to`), drawn until the page's record is no longer `from`: the open group takes them over what was typed in it. */
  const [drawn, setDrawn] = useState<{ from: ConfigDoc; to: ConfigDoc | null } | null>(null);
  if (drawn && drawn.to && doc !== drawn.from) setDrawn(null);
  const shownDoc = drawn ? (drawn.to ?? drawn.from) : doc;
  // A 403 on a save can be a group credo hid meanwhile: the settings are read again, quietly, so the
  // page redraws without it (a read that fails leaves the page as it is).
  const page = {
    onSignedOut,
    onForbidden: () => {
      onForbidden?.();
      void check();
    },
  };
  // A 400 is the BFF refusing these settings: trying again as they are can never succeed.
  const saving = useSave<ConfigDoc>(page, { refusedOn400: true });
  const pictureSaving = useSave<ConfigDoc>(page, { refusedOn400: true });
  /** The group whose save was sent last: another group shows none of its end. */
  const [from, setFrom] = useState<GroupId | null>(group);
  const [saved, setSaved] = useState(false);
  // An outcome belongs to the visit: it goes when the person leaves the group, and is not there on coming back.
  const [visiting, setVisiting] = useState(group);
  if (visiting !== group) {
    setVisiting(group);
    saving.clear();
    setSaved(false);
  }
  const [pictureKind, setPictureKind] = useState<PictureKind | null>(null);
  const [pictureSaved, setPictureSaved] = useState(false);

  // The "Saved" mark goes after a few seconds.
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), SAVED_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [saved]);

  /** One group's save: the stored settings with only that group's change. */
  async function save(config: TenantConfig) {
    setFrom(group);
    setSaved(false);
    const done = await saving.run(() => calls.save(config, doc.version));
    if (done) {
      onDoc(done.doc);
      setSaved(true);
    }
  }

  /** A picture saved at its choice, by its own call: the settings' version is not moved, so what is
   * typed and not yet saved stays. */
  async function savePicture(kind: PictureKind, picture: string | null, small?: string) {
    setPictureKind(kind);
    setPictureSaved(false);
    const done = await pictureSaving.run(async () => {
      // An icon none is stored for names the drawn one with the version '': nothing to save over.
      const read = doc.pictures[kind]?.version || null;
      const result = await calls.savePicture(kind, picture, read, small);
      if (result.doc) onDoc(result.doc);
      return result;
    });
    setPictureSaved(done !== null);
  }

  /** A set of logos saved one picture after another, each over the version read, the first that fails stopping it: what was saved and where it stopped. */
  async function saveSet(set: SetPicture[]): Promise<SetEnd> {
    const end: SetEnd = { saved: [] };
    for (const { kind, picture, small } of set) {
      try {
        const result = await calls.savePicture(
          kind,
          picture,
          doc.pictures[kind]?.version || null,
          small,
        );
        if (result.doc) onDoc(result.doc);
        if (result.kind === 'conflict') return { ...end, stopped: { kind, outcome: 'conflict' } };
      } catch (error) {
        refusal(error, page);
        const refused = error instanceof ApiError && error.status === 400;
        return { ...end, stopped: { kind, outcome: refused ? 'refused' : 'failed' } };
      }
      end.saved.push(kind);
    }
    return end;
  }

  /** The newer settings: read again. The open group takes them over what was typed in it, and the other groups keep their changes. */
  async function reload() {
    setDrawn({ from: doc, to: null });
    setStatus('loading');
    const answered = await check();
    if (answered) {
      saving.clear();
      setSaved(false);
    }
    setDrawn(answered && answered.data !== doc ? { from: doc, to: answered.data } : null);
    setStatus(answered ? 'ready' : 'failed');
  }

  const pictureEnded = pictureSaved ? 'saved' : endedOf(pictureSaving.outcome);
  return (
    <Settings
      code={code}
      status={status}
      group={group}
      config={shownDoc.config}
      outcome={from === group ? (saved ? 'saved' : endedOf(saving.outcome)) : null}
      saving={saving.busy && from === group}
      onSave={(config) => void save(config)}
      pictures={shownDoc.pictures}
      onPicture={(kind, picture, small) => void savePicture(kind, picture, small)}
      pictureOutcome={
        pictureKind !== null && pictureEnded !== null
          ? { kind: pictureKind, outcome: pictureEnded }
          : null
      }
      onRetry={() => void reload()}
      onReload={() => void reload()}
      apart={apart}
      head={head}
      shown={shown}
      onLogoSet={logoMaker ? saveSet : undefined}
    />
  );
}
