import {
  type EmployeeDoc,
  type SavedEmployee,
  type Employee,
  employeeCodeIsValid,
  normaliseEmployeeCode,
} from '@credo/shared';
import { Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DetailField } from '../components/molecules/DetailField';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import type { PageProps } from '../page';
import { personLine, spokenName } from '../staffNames';
import { useSave } from '../useSave';

/** A new code for a person, in a dialog: the root's alone. The person signs in with it from the next sign-in and nobody is signed out; the warning says so first, a code already taken is refused at its field by the name of its holder where the staff copy holds them, and the old code is free again. */
export function CodeDialog({
  page,
  person,
  version,
  holderOf,
  onClose,
  onChanged,
  onConflict,
}: {
  page: PageProps;
  person: Pick<Employee, 'id' | 'name' | 'code' | 'shortName'>;
  version: string;
  /** The name of whoever holds a code, from the staff copy, or null where it lacks them. */
  holderOf: (code: string) => string | null;
  onClose: () => void;
  onChanged: (doc: SavedEmployee) => void;
  onConflict: (theirs: EmployeeDoc) => void;
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const [field, setField] = useState<string | null>(null);
  const { busy, outcome, run, clear } = useSave<EmployeeDoc>(page);

  async function change() {
    clear();
    setField(null);
    if (!employeeCodeIsValid(typed)) return setField(t('person.codeInvalid'));
    const code = normaliseEmployeeCode(typed);
    const done = await run(
      () => page.api.changeCode(person.id, { version, code: typed }),
      (theirs) => onConflict(theirs!),
    );
    if (done?.kind === 'taken') {
      const holder = holderOf(code);
      setField(
        holder === null ? t('person.codeTaken') : t('person.codeTakenBy', { code, name: holder }),
      );
    } else if (done) {
      onChanged(done.doc);
      onClose();
    }
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('person.codeTitle')}
      subject={personLine(person)}
      problem={
        outcome
          ? t(outcome.kind === 'conflict' ? 'person.dialogConflict' : 'person.codeFailed')
          : undefined
      }
      acts={{
        main: { label: t('person.codeSet'), onClick: () => void change(), busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Stack>
        <FormMessage kind="warning" standing>
          <Text>{t('person.codeWarn', { name: spokenName(person) })}</Text>
        </FormMessage>
        <DetailField label={t('person.codeCurrent')} value={person.code} />
        <TextInput
          label={t('person.codeNew')}
          autoCapitalize="characters"
          autoComplete="off"
          error={field ?? undefined}
          value={typed}
          onChange={(event) => setTyped(event.currentTarget.value)}
        />
      </Stack>
    </Dialog>
  );
}
