import { type Employee, PASSWORD_CHECKS, passwordIsValid } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { PasswordBox } from '../components/atoms/PasswordBox';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckList } from '../components/atoms/CheckList';
import { SideSwitch } from '../components/atoms/SideSwitch';
import { CopyText } from '../components/molecules/CopyText';
import { Dialog } from '../components/organisms/Dialog';
import type { PageProps } from '../page';
import { personLine, spokenName } from '../staffNames';
import { useSave } from '../useSave';

/** The password the root gives, in a dialog: made by the app (the default) or typed, its five rules ticked as it is typed; once set it is shown once, with a copy button, and the person is signed out everywhere. It is drawn only while open, so a reopened one shows no old password. */
export function PasswordDialog({
  page,
  person,
  onClose,
  onGiven,
}: {
  page: PageProps;
  person: Pick<Employee, 'id' | 'name' | 'code' | 'shortName'>;
  onClose: () => void;
  onGiven: () => void;
}) {
  const { t } = useTranslation();
  const name = spokenName(person);
  const [mode, setMode] = useState('auto');
  const [typed, setTyped] = useState({ first: '', again: '' });
  const { busy, outcome, run } = useSave<null>(page);
  /** Held in this state alone: the password is shown once and kept nowhere else. */
  const [shown, setShown] = useState<string | null>(null);
  const mismatch = typed.again !== '' && typed.first !== typed.again;
  const ready = mode === 'auto' || (passwordIsValid(typed.first) && typed.first === typed.again);

  async function give() {
    const done = await run(async () => {
      const given = mode === 'auto' ? null : typed.first;
      return { kind: 'set' as const, reply: await page.api.setPassword(person.id, given) };
    });
    if (!done) return;
    setTyped({ first: '', again: '' });
    setShown(done.reply.password);
    onGiven();
  }

  return (
    <Dialog
      opened
      onClose={onClose}
      // Neither the automatic side nor the shown password has a box to type in, so on a phone they are a sheet as tall as they are; the typed side keeps the screen.
      sheet={shown !== null || mode === 'auto'}
      // The shown password is closed only by Done: closed before it is copied it is gone, and the root must set another.
      hold={shown !== null}
      title={t('person.passwordSet')}
      subject={personLine(person)}
      problem={outcome ? t('person.passwordFailed') : undefined}
      acts={
        shown === null
          ? {
              main: {
                label: t('person.passwordSet'),
                onClick: () => void give(),
                busy,
                disabled: !ready,
              },
              others: [{ label: t('parts.cancel'), onClick: onClose }],
            }
          : { main: { label: t('parts.done'), onClick: onClose } }
      }
    >
      {shown === null ? (
        <Stack>
          <SideSwitch
            label={t('person.passwordModes')}
            value={mode}
            sides={[
              { value: 'auto', label: t('person.passwordAuto') },
              { value: 'typed', label: t('person.passwordTyped') },
            ]}
            onChange={setMode}
          />
          {mode === 'typed' && (
            <>
              <PasswordBox
                label={t('person.passwordNew')}
                rules={t('person.passwordHint')}
                required
                autoComplete="new-password"
                value={typed.first}
                onChange={(event) => setTyped({ ...typed, first: event.currentTarget.value })}
              />
              <PasswordBox
                label={t('person.passwordAgain')}
                required
                autoComplete="new-password"
                error={mismatch ? t('person.passwordMismatch') : undefined}
                value={typed.again}
                onChange={(event) => setTyped({ ...typed, again: event.currentTarget.value })}
              />
              <CheckList
                lines={PASSWORD_CHECKS.map(({ key, met }) => ({
                  text: t(`person.passwordRules.${key}`),
                  met: met(typed.first),
                }))}
              />
            </>
          )}
          <Text>{t('person.passwordSignedOut', { name })}</Text>
        </Stack>
      ) : (
        <Stack>
          <CopyText
            value={shown}
            label={t('operator.copy')}
            about={t('person.password')}
            field={t('person.passwordShown')}
          />
          <Text>{t('person.passwordOnce')}</Text>
        </Stack>
      )}
    </Dialog>
  );
}
