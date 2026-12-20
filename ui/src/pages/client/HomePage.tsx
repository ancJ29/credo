import { homeKindOf } from '../../home';
import type { PageProps } from '../../page';
import { DriverHome } from './DriverHome';
import { OwnerHome } from './OwnerHome';

/** The home page, where a person lands after signing in: the driver's home for a driver (`homeKindOf`), the owner's for everyone else. The two are separate pages, chosen here and nowhere else. */
export function HomePage(page: PageProps) {
  return homeKindOf(page.user) === 'driver' ? <DriverHome {...page} /> : <OwnerHome {...page} />;
}
