import { can, type Employee, type StaffFields, type UserView } from '@credo/shared';

/** The acts on one person that the user may do, as the server lets them: edit the details (the right, a person working), set a password or change the code (the root, a person working), the QR code (the root, QR sign-in on, a person working), none of the password, the QR code or the lock on the company's owner, the login email (the root, email sign-in on, a person working) and switching off or back on (the right). The list and the quick view show an act only to whom may. */
export function actsOf(
  user: UserView,
  person: Pick<Employee, 'archived' | 'owner'>,
  fields: Required<StaffFields>,
) {
  const working = !person.archived;
  // The owner's sign-in is her company's, never a colleague's to take over, and her lock is never drawn.
  const owner = person.owner === true;
  return {
    edit: can(user, 'staff.canEdit') && working,
    password: user.root && working && !owner,
    code: user.root && working,
    qr: user.root && working && fields.qr && !owner,
    email: user.root && working && fields.email,
    switch: can(user, 'staff.canDelete') && !(owner && working),
  };
}

/** The acts on a person that open a dialog over a page, the one list of them: the staff list and the person's page both draw their dialog from it. */
const PERSON_ACTS = ['password', 'qr', 'invite', 'code', 'email', 'switch'] as const;
export type PersonAct = (typeof PERSON_ACTS)[number];

/** Whether an act the person's page holds is one of those that `PersonActDialog` draws. */
export const isPersonAct = (act: string | null): act is PersonAct =>
  (PERSON_ACTS as readonly (string | null)[]).includes(act);
