import { PASSWORD_CHECKS } from '@credo/shared';
import { Box, Button, Group, PasswordInput, Stack, Text, TextInput } from '@mantine/core';
import { IconLock, IconPhone } from '@tabler/icons-react';
import { type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckList } from '../components/atoms/CheckList';
import { ActionButton } from '../components/atoms/ActionButton';
import { DoorHeading } from '../components/atoms/DoorHeading';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { FormMessage } from '../components/molecules/FormMessage';
import { BRAND_GRADIENT } from '../design-system/appTheme';
import { useIconSizes } from '../iconSizes';
import { WebAddress } from '../webAddress';

/** What a failed try says: the address she chose taken, a field the rule refuses, the queue full, or
 * the service unavailable. */
export type SignUpProblem =
  | 'taken'
  | 'codeInvalid'
  | 'nameInvalid'
  | 'contactNameInvalid'
  | 'phoneInvalid'
  | 'passwordInvalid'
  | 'full'
  | 'refused'
  | 'unavailable';

const PROBLEM_WORDS = {
  taken: 'signUp.taken',
  codeInvalid: 'operator.codeInvalid',
  nameInvalid: 'operator.nameInvalid',
  contactNameInvalid: 'signUp.contactNameInvalid',
  passwordInvalid: 'person.passwordInvalid',
  full: 'signUp.full',
  refused: 'signUp.refused',
  unavailable: 'common.unavailable',
} as const satisfies Record<Exclude<SignUpProblem, 'phoneInvalid'>, string>;

/** The four boxes' text. */
export type SignUpValues = {
  name: string;
  contactName: string;
  contactPhone: string;
  password: string;
};

/**
 * A company's sign-up form, on credo's own card (`DoorCard`): the company's name, her own full name
 * with the address made from the name as one grey line and "Change" under it (an address she chose is
 * the box, `open`, here with its refusal), the phone with what it is for, the password with its rules
 * ticked as it is typed, and one press. `address` is the made address, none where the name makes none.
 * See its gallery entry.
 */
export function SignUpForm({
  values,
  onValue,
  address,
  open,
  code,
  onCode,
  onChangeAddress,
  problem,
  busy,
  onSubmit,
}: {
  values: SignUpValues;
  onValue: (field: keyof SignUpValues, value: string) => void;
  address: string | null;
  open: boolean;
  code: string;
  onCode: (value: string) => void;
  onChangeAddress: () => void;
  problem: SignUpProblem | null;
  busy: boolean;
  onSubmit: (event: SubmitEvent) => void;
}) {
  const { t } = useTranslation();
  const icons = useIconSizes();
  const typed = (field: keyof SignUpValues) => (event: { currentTarget: { value: string } }) =>
    onValue(field, event.currentTarget.value);
  const onCodeBox = problem === 'taken' || problem === 'codeInvalid';
  return (
    <form onSubmit={(event) => onSubmit(event)}>
      <Stack gap="md">
        <DoorHeading title={t('signUp.title')} subtitle={t('signUp.intro')} />
        {(problem === 'full' || problem === 'refused' || problem === 'unavailable') && (
          <FormMessage kind="error">{t(PROBLEM_WORDS[problem])}</FormMessage>
        )}
        <Stack gap="xs">
          <TextInput
            label={t('signUp.name')}
            value={values.name}
            onChange={typed('name')}
            error={problem === 'nameInvalid' ? t(PROBLEM_WORDS.nameInvalid) : undefined}
            required
          />
          {open ? (
            <TextInput
              label={t('signUp.code')}
              description={t('signUp.codeHint')}
              autoCapitalize="none"
              autoComplete="off"
              value={code}
              onChange={(event) => onCode(event.currentTarget.value)}
              error={onCodeBox && problem ? t(PROBLEM_WORDS[problem]) : undefined}
              required
            />
          ) : (
            address !== null && (
              <Group gap="xs" justify="space-between" wrap="nowrap" align="center">
                <Text size="sm" c="dimmed" data-proposal miw={0}>
                  <WebAddress address={address} lead={t('signUp.address', { address: '' })} />
                </Text>
                <Box data-change style={{ flexShrink: 0 }}>
                  <ActionButton meaning="quiet" onClick={onChangeAddress}>
                    {t('signUp.changeAddress')}
                  </ActionButton>
                </Box>
              </Group>
            )
          )}
        </Stack>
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
        <Stack gap="xs">
          <PasswordInput
            label={t('signUp.password')}
            description={values.password === '' ? t('person.passwordHint') : undefined}
            leftSection={<IconLock size={icons.button} />}
            autoComplete="new-password"
            value={values.password}
            onChange={typed('password')}
            error={problem === 'passwordInvalid' ? t(PROBLEM_WORDS.passwordInvalid) : undefined}
            required
          />
          {values.password !== '' && (
            <CheckList
              lines={PASSWORD_CHECKS.map(({ key: rule, met }) => ({
                text: t(`person.passwordRules.${rule}`),
                met: met(values.password),
              }))}
            />
          )}
        </Stack>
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
