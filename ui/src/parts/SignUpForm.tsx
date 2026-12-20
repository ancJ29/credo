import { Button, Stack, TextInput } from '@mantine/core';
import { IconPhone } from '@tabler/icons-react';
import { type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { DoorHeading } from '../components/atoms/DoorHeading';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { FormMessage } from '../components/molecules/FormMessage';
import { BRAND_GRADIENT } from '../design-system/appTheme';
import { useIconSizes } from '../iconSizes';

/** What a failed try says: the name taken or making no address, a field the rule refuses, the queue
 * full, or the service unavailable. */
export type SignUpProblem =
  | 'taken'
  | 'nameNoLetter'
  | 'nameInvalid'
  | 'contactNameInvalid'
  | 'phoneInvalid'
  | 'full'
  | 'refused'
  | 'unavailable';

const PROBLEM_WORDS = {
  taken: 'signUp.taken',
  nameNoLetter: 'signUp.nameNoLetter',
  nameInvalid: 'operator.nameInvalid',
  contactNameInvalid: 'signUp.contactNameInvalid',
  full: 'signUp.full',
  refused: 'signUp.refused',
  unavailable: 'common.unavailable',
} as const satisfies Record<Exclude<SignUpProblem, 'phoneInvalid'>, string>;

/** The three boxes' text. */
export type SignUpValues = {
  name: string;
  contactName: string;
  contactPhone: string;
};

/**
 * A company's sign-up form, on credo's own card (`DoorCard`): the company's name (where a name already
 * taken, or with no letter to make an address from, is said), her own full name, the phone with what it
 * is for, and one press. No address and no password: the operator sends the sign-in details after the
 * approval. See its gallery entry.
 */
export function SignUpForm({
  values,
  onValue,
  problem,
  busy,
  onSubmit,
}: {
  values: SignUpValues;
  onValue: (field: keyof SignUpValues, value: string) => void;
  problem: SignUpProblem | null;
  busy: boolean;
  onSubmit: (event: SubmitEvent) => void;
}) {
  const { t } = useTranslation();
  const icons = useIconSizes();
  const typed = (field: keyof SignUpValues) => (event: { currentTarget: { value: string } }) =>
    onValue(field, event.currentTarget.value);
  const onName =
    problem === 'nameInvalid' || problem === 'nameNoLetter' || problem === 'taken';
  return (
    <form onSubmit={(event) => onSubmit(event)}>
      <Stack gap="md">
        <DoorHeading title={t('signUp.title')} subtitle={t('signUp.intro')} />
        {(problem === 'full' || problem === 'refused' || problem === 'unavailable') && (
          <FormMessage kind="error">{t(PROBLEM_WORDS[problem])}</FormMessage>
        )}
        <TextInput
          label={t('signUp.name')}
          value={values.name}
          onChange={typed('name')}
          error={onName && problem ? t(PROBLEM_WORDS[problem]) : undefined}
          required
        />
        <TextInput
          label={t('signUp.contactName')}
          autoComplete="name"
          value={values.contactName}
          onChange={typed('contactName')}
          error={problem === 'contactNameInvalid' ? t(PROBLEM_WORDS.contactNameInvalid) : undefined}
          required
        />
        <PhoneInput
          label={t('signUp.contactPhone')}
          description={t('signUp.phoneHint')}
          leftSection={<IconPhone size={icons.button} />}
          value={values.contactPhone}
          onChange={(contactPhone) => onValue('contactPhone', contactPhone)}
          showError={problem === 'phoneInvalid'}
          required
        />
        <Button
          type="submit"
          fullWidth
          size="md"
          loading={busy}
          style={{ background: BRAND_GRADIENT, color: 'var(--credo-on-header)' }}
        >
          {t('signUp.submit')}
        </Button>
      </Stack>
    </form>
  );
}
