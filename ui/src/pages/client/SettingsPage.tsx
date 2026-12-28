import { type ConfigDoc, settingsShownOf } from '@credo/shared';
import { Navigate, useLocation } from 'react-router';
import { type Api } from '../../api';
import { refusal, type PageProps } from '../../page';
import { companyCalls, SavedSettings } from '../../parts/SavedSettings';
import { OnlySection } from '../../parts/sectionBack';
import { settingsAddress } from '../../settingsAddress';
import { groupAt, openGroups } from '../../settingsGroups';

type Props = {
  api: Api;
  /** The company's code, from the address. */
  code?: string;
  doc: ConfigDoc;
  /** The settings now stored, after a save or a reload: the whole app draws from them. */
  onDoc: (doc: ConfigDoc) => void;
  onSignedOut: () => void;
  /** A 403 means what the person may do changed: the app reads who they are again. */
  onForbidden: () => void;
  /** What a group that keeps its own record is drawn with. */
  apart?: PageProps;
};

/** The company's own Settings at `/settings/:group?`, wired to its routes. */
export function SettingsPage({ api, code, doc, onDoc, onSignedOut, onForbidden, apart }: Props) {
  const { pathname } = useLocation();
  const group = groupAt(pathname)?.id ?? null;
  const shown = settingsShownOf(doc.shown);
  // An address that names no group of the settings, or a group credo does not show the company, goes to the list.
  if (
    (group === null && pathname.replace(/\/$/, '') !== settingsAddress()) ||
    (group !== null && shown[group] === false)
  )
    return <Navigate to={settingsAddress()} replace />;
  // One section open for this person: Settings is that section, so the landing is never drawn and the browser's back never returns to it.
  const open = openGroups(shown, apart?.user);
  if (group === null && open.length === 1)
    return <Navigate to={settingsAddress(open[0].id)} replace />;
  /** The settings read again and kept: what it read, or null where the read failed (a 401 signs out). */
  const check = async () => {
    try {
      const read = await api.getConfig();
      onDoc(read);
      return { data: read };
    } catch (error) {
      refusal(error, { onSignedOut });
      return null;
    }
  };
  // The Staff page keeps its own record: a 403 on its save reads the settings again too, so the page goes where the settings now say.
  const staffApart = apart && {
    ...apart,
    onForbidden: () => {
      apart.onForbidden();
      void check();
    },
  };
  return (
    <OnlySection value={open.length === 1}>
      <SavedSettings
        calls={companyCalls(api)}
        code={code}
        group={group}
        doc={doc}
        onDoc={onDoc}
        check={check}
        onSignedOut={onSignedOut}
        onForbidden={onForbidden}
        apart={staffApart}
        shown={shown}
      />
    </OnlySection>
  );
}
