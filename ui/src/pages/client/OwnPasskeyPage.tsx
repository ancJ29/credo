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
import { OwnHead } from '../../parts/OwnHead';
import { Loaded } from '../../frame/Loaded';
import { type PageProps, useLoad } from '../../page';
import { PasskeyAlreadyHere, type Passkeys } from '../../passkeys';
import { useSave } from '../../useSave';

/** How long the page keeps the options it asked on opening: a challenge lives five minutes at the
 * BFF, so options older than four are asked again inside the press. */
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

/** The options the page asked as it opened, with the time they were asked. */
type Held = { reply: OptionsReply; at: number };

/** One's own passkey, for anyone signed in: what a passkey is and that the password stays, and one
 * button that makes it on this device. The options are asked as the page opens and one ceremony
 * runs a press, so the touch still counts as the press's own. Where the company has passkeys
 * switched off the options come as a 404, and the page says so, with no button. */
export function OwnPasskeyPage({ api, passkeys, onSignedOut }: Props) {
  const { t } = useTranslation();
  const loaded = useLoad<Held | null>(
    ['own-passkey-options'],
    async () => {
      try {
        return { reply: await api.ownPasskeyOptions(), at: Date.now() };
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
          <Adder api={api} passkeys={passkeys} onSignedOut={onSignedOut} first={loaded.data} />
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
  first,
}: Pick<Props, 'api' | 'passkeys' | 'onSignedOut'> & { first: Held }) {
  const { t } = useTranslation();
  const save = useSave<never>({ onSignedOut });
  /** The call's own answer; a call that failed is the save's outcome. */
  const [said, setSaid] = useState<'added' | 'alreadyHere' | null>(null);
  /** Set when the options may be spent (a try that reached the BFF failed): the next press asks again. */
  const spent = useRef(false);
  const failed = save.outcome;
  const outcome: 'added' | keyof typeof FAILURE_WORDS | null =
    failed === null
      ? said
      : failed.kind === 'forbidden'
        ? 'tooOld'
        : failed.kind === 'failed' && failed.why === 'notGiven'
          ? 'notGiven'
          : 'failed';

  async function add() {
    setSaid(null);
    const done = await save.run(async () => {
      let { reply, at } = first;
      if (spent.current || Date.now() - at > OPTIONS_LIFE) {
        reply = await api.ownPasskeyOptions();
        at = Date.now();
        spent.current = false;
      }
      let response;
      try {
        response = await passkeys.register(reply.options);
      } catch (error) {
        if (error instanceof PasskeyAlreadyHere) return { kind: 'alreadyHere' as const };
        throw error;
      }
      spent.current = true;
      await api.ownPasskeyAdd({ token: reply.token, response });
      return { kind: 'added' as const };
    });
    if (done) setSaid(done.kind);
  }

  return outcome === 'added' ? (
    <Stack gap="md" maw={WIDTHS.column}>
      <FormMessage kind="success">{t('ownPasskey.added')}</FormMessage>
      <Text>{t('ownPasskey.addedText')}</Text>
      <ActionRow>
        <ActionButton meaning="other" to="/passkeys">
          {t('ownPasskeys.title')}
        </ActionButton>
      </ActionRow>
    </Stack>
  ) : (
    <SettingsSection split wide>
      <Stack gap="md" maw={WIDTHS.column}>
        {outcome !== null && <FormMessage kind="error">{t(FAILURE_WORDS[outcome])}</FormMessage>}
        <ActionRow>
          <ActionButton meaning="main" busy={save.busy} onClick={() => void add()}>
            {t('ownPasskey.submit')}
          </ActionButton>
          <ActionButton meaning="other" to="/passkeys">
            {t('ownPasskeys.title')}
          </ActionButton>
        </ActionRow>
      </Stack>
    </SettingsSection>
  );
}
