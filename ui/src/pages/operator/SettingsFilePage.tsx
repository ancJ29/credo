import { type OperatorPageProps } from '../../page';
import { ClientPage } from '../../parts/ClientPage';
import { readDocs, SettingsFileForm } from '../../parts/SettingsFileForm';

/**
 * One client's configuration as a JSON file, at `/operator/clients/:code/settings-file`: the stored
 * settings, the groups shown, the sign-in methods, the staff record's items and the staff setup to download or to copy, so the same
 * configuration can be taken to another client. A code that is not in the list is said so, with the
 * way back.
 */
export function SettingsFilePage({ api, onSignedOut }: OperatorPageProps) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="settings-file"
      read={(code) => readDocs(api, code)}
      form={(props) => <SettingsFileForm {...props} />}
    />
  );
}
