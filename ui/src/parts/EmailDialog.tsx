import { emailSchema, type Employee, type EmployeeDoc, type SavedEmployee } from '@credo/shared';
import { Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { personLine } from '../staffNames';
import { emailActKey } from '../emailAct';
import type { PageProps } from '../page';
import { useSave } from '../useSave';

/** A person’s login email, in a dialog: a second name to sign in with, the root’s alone to give or take back, no mail ever sent to it, so it is checked by its shape alone. The box holds the email the person has now; one that is not an email or is taken is said at its field, a failure or a newer record inside the dialog, and “Remove email” takes the held one back. */
export function EmailDialog({
  page,
  person,
  version,
  onClose,
  onChanged,
  onConflict,
}: {
  page: PageProps;
  person: Pick<Employee, 'id' | 'name' | 'code' | 'email'>;
  version: string;
  onClose: () => void;
  onChanged: (doc: SavedEmployee) => void;
  onConflict: (theirs: EmployeeDoc) => void;
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState(person.email ?? '');
  const [field, setField] = useState<string | null>(null);
  const { busy, outcome, run, clear } = useSave<EmployeeDoc>(page);

  async function change(next: string | null) {
    clear();
    setField(null);
    if (next !== null && !emailSchema.safeParse(next).success) {
      return setField(t('person.emailInvalid'));
    }
    const done = await run(
      () => page.api.setEmail(person.id, { version, email: next }),
      (theirs) => onConflict(theirs!),
    );
    if (done?.kind === 'taken') setField(t('person.emailTaken'));
    else if (done) {
      onChanged(done.doc);
      onClose();
    }
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t(emailActKey(person.email))}
      subject={personLine(person)}
      problem={
        outcome
          ? t(outcome.kind === 'conflict' ? 'person.dialogConflict' : 'person.emailFailed')
          : undefined
      }
      acts={{
        main: { label: t('parts.save'), onClick: () => void change(typed), busy },
        others: [
          ...(person.email
            ? [{ label: t('person.emailRemove'), onClick: () => void change(null), busy }]
            : []),
          { label: t('parts.cancel'), onClick: onClose },
        ],
      }}
    >
      <Stack>
        <Text>{t('person.emailText')}</Text>
        <TextInput
          label={t('person.emailNew')}
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          error={field ?? undefined}
          value={typed}
          onChange={(event) => setTyped(event.currentTarget.value)}
        />
      </Stack>
    </Dialog>
  );
}
