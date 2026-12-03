import { emailSchema, type Employee, type EmployeeDoc } from '@credo/shared';
import { Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../components/organisms/Dialog';
import { personLine } from '../staffNames';
import { emailActKey } from '../emailAct';
import { type PageProps, refusal } from '../page';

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
  onChanged: (doc: EmployeeDoc) => void;
  onConflict: () => void;
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState(person.email ?? '');
  const [field, setField] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function change(next: string | null) {
    setField(null);
    setProblem(null);
    if (next !== null && !emailSchema.safeParse(next).success) {
      return setField(t('person.emailInvalid'));
    }
    setBusy(true);
    try {
      const result = await page.api.setEmail(person.id, { version, email: next });
      if (result.kind === 'set') {
        onChanged(result.doc);
        onClose();
        return;
      }
      if (result.kind === 'conflict') {
        setProblem(t('person.dialogConflict'));
        onConflict();
      } else setField(t('person.emailTaken'));
    } catch (error) {
      refusal(error, page);
      setProblem(t('person.emailFailed'));
    }
    setBusy(false);
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t(emailActKey(person.email))}
      subject={personLine(person)}
      problem={problem ?? undefined}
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
