import { can, type Employee, type StaffFields, type UserView } from '@credo/shared';
import {
  IconFingerprint,
  IconId,
  IconKey,
  IconLock,
  IconLockOpen,
  IconMail,
  IconPencil,
  IconPhone,
  IconQrcode,
  IconSend,
  IconTrash,
} from '@tabler/icons-react';
import type { ParseKeys } from 'i18next';
import { emailActKey } from './emailAct';
import { callHref, phoneOf } from './staffNames';

/** The acts on one person that the user may do, as the server lets them: edit the details (the right, a person working), set a password or change the code (the root, a person working), the QR code and the invitation, which carries one (the root, QR sign-in on, a person working), none of the password, the QR code, the passkeys, the lock or the delete on the company's owner, the login email (the root, email sign-in on, a person working), taking every passkey away (the root, passkeys on, a person working), switching off or back on (the right) and the delete (the root). Every screen shows an act only to whom may. */
export function actsOf(
  user: UserView,
  person: Pick<Employee, 'archived' | 'owner'>,
  fields: Required<StaffFields>,
) {
  const working = !person.archived;
  // The owner's sign-in is her company's, never a colleague's to take over, and her lock is never drawn.
  const owner = person.owner === true;
  const signsIn = user.root && working && !owner;
  return {
    edit: can(user, 'staff.canEdit') && working,
    password: signsIn,
    code: user.root && working,
    qr: signsIn && fields.qr,
    invite: signsIn && fields.qr,
    email: user.root && working && fields.email,
    passkeys: signsIn && fields.passkey,
    switch: can(user, 'staff.canDelete') && !(owner && working),
    delete: user.root && !owner,
  };
}

/** Every act a screen offers on a person: those the server guards, and the call, which is for whoever sees a number. */
export type ActKey = keyof ReturnType<typeof actsOf> | 'call';

type Drawn = {
  label: ParseKeys;
  /** The words in a menu, where an act is a line of its own and may say more. */
  inMenu?: ParseKeys;
  /** The words under an icon, where the label is too long. */
  short?: ParseKeys;
  icon: typeof IconKey;
  danger?: boolean;
  /** The address it leads to outside the app (a call's `tel:`). */
  href?: string;
};

/** The words and the icon of each act, the one home of both; a few follow the person as they stand. */
const DRAWN: Record<ActKey, (person: Pick<Employee, 'archived' | 'email' | 'extra'>) => Drawn> = {
  edit: () => ({ label: 'person.edit', inMenu: 'staff.editInfo', icon: IconPencil }),
  invite: () => ({ label: 'invite.act', icon: IconSend }),
  qr: () => ({ label: 'person.openQr', icon: IconQrcode }),
  password: () => ({ label: 'person.openPassword', short: 'staff.password', icon: IconKey }),
  code: () => ({ label: 'person.openCode', icon: IconId }),
  email: ({ email }) => ({ label: emailActKey(email), icon: IconMail }),
  call: (person) => ({ label: 'staff.call', icon: IconPhone, href: callHref(phoneOf(person)) }),
  passkeys: () => ({ label: 'person.passkeysRemoveAll', icon: IconFingerprint }),
  switch: ({ archived }) =>
    archived
      ? { label: 'person.switchOn', icon: IconLockOpen }
      : { label: 'person.switchOff', icon: IconLock, danger: true },
  delete: () => ({ label: 'person.delete', icon: IconTrash }),
};

/** Of the acts a screen picks (`keys`, in its own order), those the user may do on this person, each with its words and its icon. */
export function personActs<Key extends ActKey>(
  user: UserView,
  person: Pick<Employee, 'archived' | 'owner' | 'email' | 'extra'>,
  fields: Required<StaffFields>,
  keys: readonly Key[],
): (Drawn & { key: Key })[] {
  const may: Record<ActKey, boolean> = {
    ...actsOf(user, person, fields),
    call: callHref(phoneOf(person)) !== undefined,
  };
  return keys.filter((key) => may[key]).map((key) => ({ key, ...DRAWN[key](person) }));
}

/** The acts on a person that open a dialog over a page, the one list of them: the staff list and the person's page both draw their dialog from it. */
const PERSON_ACTS = ['password', 'qr', 'invite', 'code', 'email', 'switch'] as const;
export type PersonAct = (typeof PERSON_ACTS)[number];

/** Whether an act the person's page holds is one of those that `PersonActDialog` draws. */
export const isPersonAct = (act: string | null): act is PersonAct =>
  (PERSON_ACTS as readonly (string | null)[]).includes(act);
