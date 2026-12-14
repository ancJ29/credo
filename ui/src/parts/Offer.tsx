import { NewVersion } from '../components/organisms/NewVersion';
import { useFormOpen } from '../newVersion';

/** The offer of a newer page, drawn while no form is open: it is watched as the page changes, so a form opened hides it and closed shows it again. The company's app and the console both offer it. */
export function Offer() {
  const open = useFormOpen();
  return open ? null : <NewVersion state="offer" onReload={() => window.location.reload()} />;
}
