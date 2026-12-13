import {
  codeFromName,
  clientCodeSchema,
  companyOwnAddress,
  PASSWORD_CHECKS,
  passwordIsValid,
  type SignUpRequest,
  signUpKeyFragment,
  signUpRequestSchema,
  phoneIsValid,
} from '@credo/shared';
import { Box, Button, Group, PasswordInput, Stack, Text, TextInput } from '@mantine/core';
import { IconLock, IconPhone } from '@tabler/icons-react';
import { type SubmitEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { type Api, ApiError } from '../api';
import { ActionButton } from '../components/atoms/ActionButton';
import { CheckList } from '../components/atoms/CheckList';
import { DoorHeading } from '../components/atoms/DoorHeading';
import { PhoneInput } from '../components/atoms/PhoneInput';
import { FormMessage } from '../components/molecules/FormMessage';
import { DoorCard } from '../components/organisms/DoorCard';
import { DoorPage } from '../components/organisms/DoorPage';
import { CREDO_BRAND } from '../brand';
import type { DeviceStore } from '../device';
import { leave } from '../leave';
import { BRAND_GRADIENT } from '../design-system/appTheme';
import { makeSignUpKey } from '../signUpKey';

/** What a failed try says: the address she chose taken, a field the rule refuses, the queue full, or
 * the service unavailable. */
type Problem =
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
} as const satisfies Record<Exclude<Problem, 'phoneInvalid'>, string>;

/**
 * A company asks to start with four boxes: its name, her own full name, the phone credo calls (which is also her
 * sign-in name) and a password, on credo's own card. Its address is made from the name and shown as
 * one grey line with "Change", which opens the box holding the proposal, no longer following the name.
 * Her phone makes a secret and sends only its hash; on the answer it goes to the company's own
 * address, the secret kept in this phone's storage where the address is of this same origin, and
 * carried in the part of the link after `#` (never sent to a server) where it is another's.
 */
export function SignUpPage({ api, device }: { api: Api; device: DeviceStore }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [typed, setTyped] = useState({ name: '', contactName: '', contactPhone: '', password: '' });
  /** The address she typed or opened the box on; none while the address follows the name. */
  const [chosen, setChosen] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  /** The key this form sends: made at the first press and kept while no box changes, so a press again of the same boxes sends the same hash; a change of any box drops it, so what she typed last is what is stored. */
  const key = useRef<Awaited<ReturnType<typeof makeSignUpKey>> | null>(null);
  const set = (field: keyof typeof typed) => (event: { currentTarget: { value: string } }) => {
    const { value } = event.currentTarget;
    key.current = null;
    setTyped((was) => ({ ...was, [field]: value }));
  };

  const proposal = codeFromName(typed.name);
  // A name with no Latin letter has no proposal, and the address box is open for her to fill.
  const open = chosen !== null || (typed.name.trim() !== '' && proposal === null);

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const own = chosen?.trim().toLowerCase() ?? '';
    const name = typed.name.trim();
    const fields = signUpRequestSchema.shape;
    if (!fields.name.safeParse(name).success) return setProblem('nameInvalid');
    const contactName = typed.contactName.trim();
    if (!fields.contactName.safeParse(contactName).success) {
      return setProblem('contactNameInvalid');
    }
    // Her own address is checked by a company code's rule; without one the name must make one.
    if (open ? !clientCodeSchema.safeParse(own).success : proposal === null) {
      return setProblem('codeInvalid');
    }
    if (!phoneIsValid(typed.contactPhone)) return setProblem('phoneInvalid');
    if (!passwordIsValid(typed.password)) return setProblem('passwordInvalid');
    setProblem(null);
    setBusy(true);
    key.current ??= await makeSignUpKey();
    const { secret, hash } = key.current;
    const request: SignUpRequest = {
      ...(open ? { code: own } : {}),
      name,
      contactName,
      contactPhone: typed.contactPhone.trim(),
      password: typed.password,
      keyHash: hash,
    };
    try {
      const result = await api.signUp(request);
      if (result.kind === 'taken') {
        // Every address the name makes is held: the address box opens, where the refusal is drawn.
        setChosen((was) => was ?? proposal);
        setProblem('taken');
      } else {
        // Her own address from this moment: the waiting page is her company's page.
        const address = new URL(companyOwnAddress(window.location.origin, result.code));
        if (address.origin === window.location.origin) {
          device.setSignUpKey(result.code, secret);
          void navigate(`${address.pathname}${address.search}`);
        } else leave(`${address.href}${signUpKeyFragment(secret)}`);
        return;
      }
    } catch (error) {
      const status = error instanceof ApiError ? error.status : null;
      setProblem(status === 503 ? 'full' : status === 400 ? 'refused' : 'unavailable');
    }
    setBusy(false);
  }

  const onCode = problem === 'taken' || problem === 'codeInvalid';
  return (
    <DoorPage>
      <DoorCard name={CREDO_BRAND.name}>
        <form onSubmit={(event) => void submit(event)}>
          <Stack gap="md">
            <DoorHeading title={t('signUp.title')} subtitle={t('signUp.intro')} />
            {(problem === 'full' || problem === 'refused' || problem === 'unavailable') && (
              <FormMessage kind="error">{t(PROBLEM_WORDS[problem])}</FormMessage>
            )}
            <Stack gap="xs">
              <TextInput
                label={t('signUp.name')}
                value={typed.name}
                onChange={set('name')}
                error={problem === 'nameInvalid' ? t(PROBLEM_WORDS.nameInvalid) : undefined}
                required
              />
              {open ? (
                <TextInput
                  label={t('signUp.code')}
                  description={t('signUp.codeHint')}
                  autoCapitalize="none"
                  autoComplete="off"
                  value={chosen ?? ''}
                  onChange={(event) => {
                    key.current = null;
                    setChosen(event.currentTarget.value);
                  }}
                  error={onCode && problem ? t(PROBLEM_WORDS[problem]) : undefined}
                  required
                />
              ) : (
                proposal !== null && (
                  <Group gap="xs" justify="space-between" wrap="nowrap" align="center">
                    <Text
                      size="sm"
                      c="dimmed"
                      data-proposal
                      miw={0}
                      style={{ overflowWrap: 'anywhere' }}
                    >
                      {t('signUp.address', {
                        address: companyOwnAddress(window.location.origin, proposal),
                      })}
                    </Text>
                    <Box data-change style={{ flexShrink: 0 }}>
                      <ActionButton
                        meaning="quiet"
                        onClick={() => {
                          key.current = null;
                          setChosen(proposal);
                        }}
                      >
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
              value={typed.contactName}
              onChange={set('contactName')}
              error={
                problem === 'contactNameInvalid' ? t(PROBLEM_WORDS.contactNameInvalid) : undefined
              }
              required
            />
            <PhoneInput
              label={t('signUp.contactPhone')}
              description={t('signUp.phoneHint')}
              leftSection={<IconPhone size={18} />}
              value={typed.contactPhone}
              onChange={(contactPhone) => {
                key.current = null;
                setTyped((was) => ({ ...was, contactPhone }));
              }}
              showError={problem === 'phoneInvalid'}
              required
            />
            <Stack gap="xs">
              <PasswordInput
                label={t('signUp.password')}
                description={typed.password === '' ? t('person.passwordHint') : undefined}
                leftSection={<IconLock size={18} />}
                autoComplete="new-password"
                value={typed.password}
                onChange={set('password')}
                error={problem === 'passwordInvalid' ? t(PROBLEM_WORDS.passwordInvalid) : undefined}
                required
              />
              {typed.password !== '' && (
                <CheckList
                  lines={PASSWORD_CHECKS.map(({ key: rule, met }) => ({
                    text: t(`person.passwordRules.${rule}`),
                    met: met(typed.password),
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
      </DoorCard>
    </DoorPage>
  );
}
