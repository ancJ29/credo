import { can, type Employee, type StaffFields, type UserView } from '@credo/shared';

/** The acts on one person that the user may do, as the server lets them: edit the details (the right, a person working), set a password or change the code (the root, a person working), the QR code (the root, QR sign-in on, a person working), the login email (the root, email sign-in on, a person working) and switching off or back on (the right). The list and the quick view show an act only to whom may. */
export function actsOf(
  user: UserView,
  person: Pick<Employee, 'archived'>,
  fields: Required<StaffFields>,
) {
  const working = !person.archived;
  return {
    edit: can(user, 'staff.canEdit') && working,
    password: user.root && working,
    code: user.root && working,
    qr: user.root && working && fields.qr,
    email: user.root && working && fields.email,
    switch: can(user, 'staff.canDelete'),
  };
}
