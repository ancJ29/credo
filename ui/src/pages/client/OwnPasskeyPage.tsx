import { Box, Stack, Text } from '@mantine/core';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { OptionsReply } from '@credo/shared';
import { ApiError } from '../../api';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ActionRow } from '../../components/atoms/ActionRow';
import { SettingsSection } from '../../components/molecules/SettingsSection';
import { WIDTHS } from '../../design-system/tokens';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PasswordBox } from '../../components/atoms/PasswordBox';
import { Panel } from '../../components/organisms/Panel';
import { waitWords } from '../../waitWords';
import { OwnHead } from '../../parts/OwnHead';
import { Loaded } from '../../frame/Loaded';
import { type PageProps, useLoad } from '../../page';
import { PasskeyAlreadyHere, type Passkeys } from '../../passkeys';
import { usePhone } from '../../usePhone';
import { useSave } from '../../useSave';

/** How long the page keeps the options it asked: a challenge lives five minutes at the BFF, so
 * options older than four are asked again inside the press. */
const OPTIONS_LIFE = 4 * 60_000;

const FAILURE_WORDS = {
  notGiven: 'passkey.notGiven',
  alreadyHere: 'passkey.alreadyHere',
  tooOld: 'ownPasskey.tooOld',
  failed: 'passkey.addFailed',
} as const;

type Props = PageProps & {
  /** The device's passkeys: the browser's, or the fake that answers as one would. */
  passkeys: Passkeys;
};

/** The options a press asked, with the time they were asked. */
type Held = { reply: OptionsReply; at: number };

/** What the call's own answer says: added, already on this device, or why the password was not
 * taken (nothing typed, a wrong one, or the seconds to wait). */
type Said = 'added' | 'alreadyHere' | 'empty' | 'wrong' | number;

/** One's own passkey, for anyone signed in: whoever holds a password types it, and one button makes
 * the passkey on this device. The options are asked inside the press, the password with them, so the
 * device is asked nothing before the password is right; they are kept for the next press where the
 * device gave none. Where the company has passkeys switched off the page's own list is a 404, and it
 * says so, with no button. */
export function OwnPasskeyPage({ api, user, passkeys, onSignedOut }: Props) {
  const { t } = useTranslation();
  /** Whether a password is held; null where passkeys are off. */
  const loaded = useLoad<{ held: boolean } | null>(
    ['own-passkey-add'],
    async () => {
      try {
        const [, password] = await Promise.all([api.ownPasskeys(), api.ownPassword()]);
        return { held: password.held };
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    { onSignedOut },
    { fresh: true },
  );

  return (
    <Stack gap="md">
      <OwnHead title={t('ownPasskey.title')} parent="passkeys" />
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        {loaded.data ? (
          <Adder
            api={api}
            passkeys={passkeys}
            onSignedOut={onSignedOut}
            held={loaded.data.held}
            root={user.root}
          />
        ) : (
          <Box maw={WIDTHS.column}>
            <FormMessage kind="warning">{t('ownPasskey.off')}</FormMessage>
          </Box>
        )}
      </Loaded>
    </Stack>
  );
}

function Adder({
  api,
  passkeys,
  onSignedOut,
  held,
  root,
}: Pick<Props, 'api' | 'passkeys' | 'onSignedOut'> & { held: boolean; root: boolean }) {
  const { t } = useTranslation();
  // A phone's way back stands over the page, so no button repeats it.
  const phone = usePhone();
  const save = useSave<never>({ onSignedOut });
  const [password, setPassword] = useState('');
  const [said, setSaid] = useState<Said | null>(null);
  /** The options asked and not yet sent with an add: a next press goes straight to the device on them. */
  const asked = useRef<Held | null>(null);
  const failed = save.outcome;
  const outcome: 'added' | keyof typeof FAILURE_WORDS | null =
    failed === null
      ? said === 'added' || said === 'alreadyHere'
        ? said
        : null
      : failed.kind === 'forbidden'
        ? 'tooOld'
        : failed.kind === 'failed' && failed.why === 'notGiven'
          ? 'notGiven'
          : 'failed';
  /** What the password's box says under itself. */
  const under =
    typeof said === 'number'
      ? waitWords(t, said)
      : said === 'empty'
        ? t('ownPassword.currentEmpty')
        : said === 'wrong'
          ? t('ownPassword.wrong')
          : undefined;

  async function add() {
    save.clear();
    const kept =
      asked.current && Date.now() - asked.current.at <= OPTIONS_LIFE ? asked.current : null;
    if (!kept && held && password === '') return setSaid('empty');
    setSaid(null);
    const done = await save.run(async () => {
      let options = kept;
      if (!options) {
        const result = await api.ownPasskeyOptions(held ? password : undefined);
        if (result.kind !== 'options') return result;
        options = asked.current = { reply: result.reply, at: Date.now() };
      }
      // Options in hand, the password is taken: a page left open holds none to show or to send again,
      // one typed again before a press on the options kept included.
      setPassword('');
      let response;
      try {
        response = await passkeys.register(options.reply.options);
      } catch (error) {
        if (error instanceof PasskeyAlreadyHere) return { kind: 'alreadyHere' as const };
        throw error;
      }
      // Dropped as the add is sent: whatever becomes of it, the next one asks anew, the password typed again.
      asked.current = null;
      await api.ownPasskeyAdd({ token: options.reply.token, response });
      return { kind: 'added' as const };
    });
    if (done === null) return;
    if (done.kind === 'wait') return setSaid(done.seconds);
    setSaid(done.kind);
  }

  const problem = outcome !== null && outcome !== 'added' && (
    <FormMessage kind="error">{t(FAILURE_WORDS[outcome])}</FormMessage>
  );
  const acts = (
    <ActionRow>
      {!phone && (
        <ActionButton meaning="other" to="/passkeys">
          {t('parts.cancel')}
        </ActionButton>
      )}
      <ActionButton
        meaning="main"
        busy={save.busy}
        {...(held ? { submit: true } : { onClick: () => void add() })}
      >
        {t('ownPasskey.submit')}
      </ActionButton>
    </ActionRow>
  );

  return outcome === 'added' ? (
    <Stack gap="md" maw={WIDTHS.column}>
      <FormMessage kind="success">{t('ownPasskey.added')}</FormMessage>
      <Text>{t('ownPasskey.addedText')}</Text>
      {!phone && (
        <ActionRow>
          <ActionButton meaning="other" to="/passkeys">
            {t('ownPasskeys.title')}
          </ActionButton>
        </ActionRow>
      )}
    </Stack>
  ) : (
    <SettingsSection split wide>
      <Stack gap="md" maw={WIDTHS.column}>
        {problem}
        {held ? (
          <Panel>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void add();
              }}
              noValidate
            >
              <Stack gap="md">
                <PasswordBox
                  label={t('ownPassword.current')}
                  required
                  autoComplete="current-password"
                  // The owner has no one above to ask.
                  {...(root ? {} : { description: t('ownPasskey.forgot') })}
                  error={under}
                  value={password}
                  onChange={(event) => {
                    setSaid(null);
                    setPassword(event.currentTarget.value);
                  }}
                />
                {acts}
              </Stack>
            </form>
          </Panel>
        ) : (
          acts
        )}
      </Stack>
    </SettingsSection>
  );
}
