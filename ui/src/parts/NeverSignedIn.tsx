import { type Driver, staffConfig } from '@credo/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { FormMessage } from '../components/molecules/FormMessage';
import type { PageProps } from '../page';
import { actsOf } from '../staffActs';
import { useStaff } from '../sees';
import { InviteDialog } from './InviteDialog';

/**
 * The line on an order whose driver has never signed in, so cannot see it yet: drawn to everybody who reads the order, with
 * "Send sign-in details" for whoever may invite (the owner) where the company's invitations are on. A person of before holds no
 * mark and is read as signed in.
 */
export function NeverSignedIn({ page, driver }: { page: PageProps; driver: Driver }) {
  const { t } = useTranslation();
  const staff = useStaff(page);
  const [inviting, setInviting] = useState(false);
  const found = staff.data?.people.find(({ employee }) => employee.id === driver.id);
  if (!staff.data || !found || found.employee.signedIn !== false) return null;
  const mayInvite = actsOf(page.user, found.employee, staffConfig(staff.data.setup).fields).invite;
  return (
    <>
      <FormMessage
        kind="warning"
        standing
        act={
          mayInvite ? (
            <ActionButton meaning="other" onClick={() => setInviting(true)}>
              {t('invite.act')}
            </ActionButton>
          ) : undefined
        }
      >
        {t('orders.neverSignedIn', { name: found.employee.name })}
      </FormMessage>
      {inviting && (
        <InviteDialog page={page} person={found.employee} onClose={() => setInviting(false)} />
      )}
    </>
  );
}
