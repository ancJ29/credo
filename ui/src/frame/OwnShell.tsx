import { type ComponentProps, useState } from 'react';
import { type PageProps, useLoad } from '../page';
import { Shell } from './Shell';

/** The frame of a signed-in person: the user's menu lists the password's page only where the person holds a password, since that
 * page asks for the current one. The own password is read (as the profile's) only while the menu is open, and the row is not
 * offered until the answer is in; a read that failed offers it, and the page says what the server does. */
export function OwnShell({
  page,
  passwordPath,
  ...rest
}: ComponentProps<typeof Shell> & { page: PageProps; passwordPath: string }) {
  const [open, setOpen] = useState(false);
  const password = useLoad(['own-password'], () => page.api.ownPassword(), page, { enabled: open });
  return (
    <Shell
      {...rest}
      onUserMenu={setOpen}
      passwordPath={
        password.status === 'loading' || password.data?.held === false ? undefined : passwordPath
      }
    />
  );
}
