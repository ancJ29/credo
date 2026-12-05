import type { ConfigDoc, PictureKind, TenantConfig } from '@credo/shared';
import { type ComponentProps, useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { type Api, ApiError } from '../../api';
import { type PageProps, refusal } from '../../page';
import { Settings } from '../../parts/Settings';
import { type GroupId, groupAt, SAVED_SHOWN_MS, settingsAddress } from '../../settingsGroups';

type Props = {
  api: Api;
  doc: ConfigDoc;
  /** The company's code: what a file of its settings is named for. */
  code: string;
  /** The settings now stored, after a save or a reload: the whole app draws from them. */
  onDoc: (doc: ConfigDoc) => void;
  onSignedOut: () => void;
  /** A 403 means what the person may do changed: the app reads who they are again. */
  onForbidden: () => void;
  /** What a group that keeps its own record is drawn with. */
  apart?: PageProps;
};

/** Settings wired to the BFF: a save sends the version it was read at, and an outcome that is
 * not "saved" keeps what was typed. */
export function SettingsPage({ api, doc, code, onDoc, onSignedOut, onForbidden, apart }: Props) {
  const [status, setStatus] = useState<'loading' | 'failed' | 'ready'>('ready');
  const { pathname } = useLocation();
  const group = groupAt(pathname)?.id ?? null;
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

  /** One group's save: the stored settings with only that group's change. */
  async function save(config: TenantConfig) {
    const end = (kind: 'saved' | 'failed' | 'refused' | 'conflict') => setOutcome({ group, kind });
    setSaving({ group });
    setOutcome(null);
    try {
      const result = await api.saveConfig(config, doc.version);
      if (result.kind === 'saved') onDoc(result.doc);
      end(result.kind === 'saved' ? 'saved' : 'conflict');
    } catch (error) {
      // A 401 signs out and a 403 reads who they are again, the redraw replacing this page if the
      // right is gone; the page itself only tells a 400 from the rest.
      refusal(error, { onSignedOut, onForbidden });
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
      const result = await api.savePicture(kind, picture, read, small);
      if (result.doc) onDoc(result.doc);
      setPictureOutcome({ kind, outcome: result.kind === 'saved' ? 'saved' : 'conflict' });
    } catch (error) {
      refusal(error, { onSignedOut, onForbidden });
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
      onDoc(await api.getConfig());
      setOutcome(null);
      setStatus('ready');
    } catch {
      setStatus('failed');
    }
  }

  // An address that names no group of the settings goes to the list.
  if (group === null && pathname.replace(/\/$/, '') !== settingsAddress())
    return <Navigate to={settingsAddress()} replace />;

  return (
    <Settings
      status={status}
      group={group}
      config={doc.config}
      code={code}
      outcome={ended?.group === group ? ended.kind : null}
      saving={saving !== null && saving.group === group}
      onSave={(config) => void save(config)}
      pictures={doc.pictures}
      onPicture={(kind, picture, small) => void savePicture(kind, picture, small)}
      pictureOutcome={pictureOutcome}
      onRetry={() => void reload()}
      onReload={() => void reload()}
      apart={apart}
    />
  );
}
