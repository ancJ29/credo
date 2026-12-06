import type { ConfigDoc, PictureKind, SettingsShown, TenantConfig } from '@credo/shared';
import { type ComponentProps, useEffect, useState } from 'react';
import { type Api, ApiError, type PictureResult, type SaveResult } from '../api';
import { type PageProps, refusal } from '../page';
import { type GroupId, SAVED_SHOWN_MS } from '../settingsGroups';
import { Settings } from './Settings';

/** The three calls a settings page is wired to: the stored settings read again, the settings saved over the version read, and a picture saved over its tag. */
export type SettingsCalls = {
  read: () => Promise<ConfigDoc>;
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
  read: () => api.getConfig(),
  save: (config, version) => api.saveConfig(config, version),
  savePicture: (kind, picture, version, small) => api.savePicture(kind, picture, version, small),
});

/** The operator's calls for one client: its routes, with the operator's session. A conflict comes without its settings, as the company's own save answers it; the reload reads them. */
export const clientCalls = (api: Api, code: string): SettingsCalls => ({
  read: () => api.getClientSettings(code),
  save: async (config, version) => {
    const result = await api.setClientSettings(code, { config, version });
    return result.kind === 'saved' ? result : { kind: 'conflict' };
  },
  savePicture: (kind, picture, version, small) =>
    api.setClientPicture(code, kind, picture, version, small),
});

type Props = {
  calls: SettingsCalls;
  /** The group the page shows, or none for the landing. */
  group: GroupId | null;
  doc: ConfigDoc;
  /** The settings now stored, after a save or a reload: the whole page draws from them. */
  onDoc: (doc: ConfigDoc) => void;
  onSignedOut: () => void;
  /** A 403 means what the person may do changed: the app reads who they are again. */
  onForbidden?: () => void;
  /** What a group that keeps its own record is drawn with. */
  apart?: PageProps;
  /** The page's own title and way back, in place of the root's. */
  head?: ComponentProps<typeof Settings>['head'];
  /** The groups the landing draws; none draws every group. */
  shown?: SettingsShown;
};

/** Settings wired to calls: a save sends the version it was read at, and an outcome that is
 * not "saved" keeps what was typed. The company's own page and the operator's page of a client
 * both draw it, each with its own calls. */
export function SavedSettings({
  calls,
  group,
  doc,
  onDoc,
  onSignedOut,
  onForbidden,
  apart,
  head,
  shown,
}: Props) {
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>('ready');
  /** How the last save ended, and for which group: another group shows none of it. */
  const [ended, setOutcome] = useState<{
    group: GroupId | null;
    kind: 'saved' | 'failed' | 'refused' | 'conflict';
  } | null>(null);
  /** The group whose save is under way: another group's bar shows nothing of it. */
  const [saving, setSaving] = useState<{ group: GroupId | null } | null>(null);
  // An outcome belongs to the visit: it goes when the person leaves the group, and is not there on coming back.
  const [visiting, setVisiting] = useState(group);
  if (visiting !== group) {
    setVisiting(group);
    setOutcome(null);
  }
  const [pictureOutcome, setPictureOutcome] =
    useState<ComponentProps<typeof Settings>['pictureOutcome']>(null);

  // The "Saved" mark goes after a few seconds.
  useEffect(() => {
    if (ended?.kind !== 'saved') return;
    const timer = setTimeout(() => setOutcome(null), SAVED_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [ended]);

  /** A 403 on a save can be a group credo hid meanwhile: the settings are read again, quietly, so
   * the page redraws without it (a read that fails leaves the page as it is, a 401 apart: it signs out). */
  async function readAfterForbidden() {
    try {
      onDoc(await calls.read());
    } catch (error) {
      refusal(error, { onSignedOut });
    }
  }

  /** One group's save: the stored settings with only that group's change. */
  async function save(config: TenantConfig) {
    const end = (kind: 'saved' | 'failed' | 'refused' | 'conflict') => setOutcome({ group, kind });
    setSaving({ group });
    setOutcome(null);
    try {
      const result = await calls.save(config, doc.version);
      if (result.kind === 'saved') onDoc(result.doc);
      end(result.kind === 'saved' ? 'saved' : 'conflict');
    } catch (error) {
      // A 401 signs out and a 403 reads who they are again, the redraw replacing this page if the
      // right is gone; the page itself only tells a 400 from the rest.
      if (refusal(error, { onSignedOut, onForbidden }) === 'forbidden') void readAfterForbidden();
      // A 400 is the BFF refusing these settings: trying again as they are can never succeed.
      end(error instanceof ApiError && error.status === 400 ? 'refused' : 'failed');
    } finally {
      setSaving(null);
    }
  }

  /** A picture saved at its choice, by its own call: the settings' version is not moved, so what is
   * typed and not yet saved stays. */
  async function savePicture(kind: PictureKind, picture: string | null, small?: string) {
    setPictureOutcome(null);
    try {
      // An icon none is stored for names the drawn one with the version '': nothing to save over.
      const read = doc.pictures[kind]?.version || null;
      const result = await calls.savePicture(kind, picture, read, small);
      if (result.doc) onDoc(result.doc);
      setPictureOutcome({ kind, outcome: result.kind === 'saved' ? 'saved' : 'conflict' });
    } catch (error) {
      if (refusal(error, { onSignedOut, onForbidden }) === 'forbidden') void readAfterForbidden();
      setPictureOutcome({
        kind,
        outcome: error instanceof ApiError && error.status === 400 ? 'refused' : 'failed',
      });
    }
  }

  /** The newer settings: read again. The open group takes them over what was typed in it, and the other groups keep their changes. */
  async function reload() {
    setStatus('loading');
    try {
      onDoc(await calls.read());
      setOutcome(null);
      setStatus('ready');
    } catch (error) {
      refusal(error, { onSignedOut });
      setStatus('failed');
    }
  }

  return (
    <Settings
      status={status}
      group={group}
      config={doc.config}
      outcome={ended?.group === group ? ended.kind : null}
      saving={saving !== null && saving.group === group}
      onSave={(config) => void save(config)}
      pictures={doc.pictures}
      onPicture={(kind, picture, small) => void savePicture(kind, picture, small)}
      pictureOutcome={pictureOutcome}
      onRetry={() => void reload()}
      onReload={() => void reload()}
      apart={apart}
      head={head}
      shown={shown}
    />
  );
}
