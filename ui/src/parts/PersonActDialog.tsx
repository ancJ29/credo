import type { EmployeeDoc, SavedEmployee } from '@credo/shared';
import type { PageProps } from '../page';
import type { PersonAct } from '../staffActs';
import { CodeDialog } from './CodeDialog';
import { EmailDialog } from './EmailDialog';
import { PasswordDialog } from './PasswordDialog';
import { InviteDialog } from './InviteDialog';
import { QrDialog } from './QrDialog';
import { SwitchOffDialog } from './SwitchOffDialog';

/** The dialog of one act on one person, drawn over the staff list and over the person's page alike: the act, the record as it is now and the three ways back (closed, changed with the doc the service answered, a newer record met). `onGiven` says a password was given; `holderOf` names who holds a code. */
export function PersonActDialog({
  act,
  doc,
  page,
  holderOf,
  onClose,
  onChanged,
  onConflict,
  onGiven,
}: {
  act: PersonAct;
  doc: EmployeeDoc;
  page: PageProps;
  holderOf: (code: string) => string | null;
  onClose: () => void;
  /** An email, a code or a switch saved: the act and the doc the service answered with. */
  onChanged: (act: 'code' | 'email' | 'switch', doc: SavedEmployee) => void;
  onConflict: (theirs: EmployeeDoc) => void;
  onGiven: () => void;
}) {
  const { employee, version } = doc;
  switch (act) {
    case 'password':
      return <PasswordDialog page={page} person={employee} onClose={onClose} onGiven={onGiven} />;
    case 'qr':
      return <QrDialog page={page} person={employee} onClose={onClose} />;
    case 'invite':
      return <InviteDialog page={page} person={employee} onClose={onClose} />;
    case 'code':
      return (
        <CodeDialog
          page={page}
          person={employee}
          version={version}
          holderOf={holderOf}
          onClose={onClose}
          onChanged={(next) => onChanged('code', next)}
          onConflict={onConflict}
        />
      );
    case 'email':
      return (
        <EmailDialog
          page={page}
          person={employee}
          version={version}
          onClose={onClose}
          onChanged={(next) => onChanged('email', next)}
          onConflict={onConflict}
        />
      );
    case 'switch':
      return (
        <SwitchOffDialog
          page={page}
          person={employee}
          version={version}
          back={employee.archived}
          onClose={onClose}
          onDone={(next) => onChanged('switch', next)}
          onConflict={onConflict}
        />
      );
  }
}
