import {
  type EmployeeDoc,
  type Employee,
  employeeCodeIsValid,
  normaliseEmployeeCode,
} from '@credo/shared';
import { Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { TOKENS } from '../design-system/tokens';
import { type PageProps, refusal } from '../page';
import { spokenName } from '../staffNames';

/** A new code for a person, in a dialog: the root's alone. The person signs in with it from then on and is signed out everywhere; the warning says so first, a code already taken is refused at its field by the name of its holder where the staff copy holds them, and the old code is free again. */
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
  onChanged: (doc: EmployeeDoc) => void;
  onConflict: () => void;
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const [field, setField] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function change() {
    setProblem(null);
    setField(null);
    if (!employeeCodeIsValid(typed)) return setField(t('person.codeInvalid'));
    const code = normaliseEmployeeCode(typed);
    setBusy(true);
    try {
      const result = await page.api.changeCode(person.id, { version, code: typed });
      if (result.kind === 'changed') {
        onChanged(result.doc);
        onClose();
        return;
      }
      if (result.kind === 'conflict') {
        setProblem(t('person.dialogConflict'));
        onConflict();
      } else {
        const holder = holderOf(code);
        setField(
          holder === null ? t('person.codeTaken') : t('person.codeTakenBy', { code, name: holder }),
        );
      }
    } catch (error) {
      refusal(error, page);
      setProblem(t('person.codeFailed'));
    }
    setBusy(false);
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('person.codeTitle')}
      subject={person.name}
      problem={problem ?? undefined}
      acts={{
        main: { label: t('person.codeSet'), onClick: () => void change(), busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <Stack>
        <FormMessage kind="warning" standing title={t('person.codeWarnTitle')}>
          <Text>{t('person.codeWarn', { name: spokenName(person) })}</Text>
        </FormMessage>
        <TextInput
          label={t('person.codeCurrent')}
          value={person.code}
          readOnly
          styles={{ input: TOKENS.codeFace }}
        />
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
