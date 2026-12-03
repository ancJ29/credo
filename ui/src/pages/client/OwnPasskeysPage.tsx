import { type PasskeyItem, type SessionReply } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api';
import { IconPlus } from '@tabler/icons-react';
import { ICON_SIZES } from '../../design-system/tokens';
import { IconAction } from '../../components/atoms/IconAction';
import { PageState } from '../../components/organisms/PageState';
import { ActionButton } from '../../components/atoms/ActionButton';
import { FormMessage } from '../../components/molecules/FormMessage';
import { OwnHead } from '../../parts/OwnHead';
import { Loaded } from '../../frame/Loaded';
import { type PageProps, refusal, useLoad } from '../../page';
import { PasskeyList } from '../../parts/PasskeyList';

type Props = PageProps & {
  /** The session that replaces the one held: a removal signs the person's other devices out. */
  onSession: (session: SessionReply) => void;
};

/** The list read, or null where the company has passkeys switched off (a 404). */
type Read = PasskeyItem[] | null;

/** One's own passkeys, for anyone signed in: each one's name (the day it was added where it has
 * none), the tag on the one this session was signed in with, day added and day last used, a Rename
 * in a dialog and a Remove that asks first. A removal ends the person's other sessions and answers the one this
 * device keeps. With none held the page says so and leads to the add; where the company has
 * passkeys switched off it says that, with no list. */
export function OwnPasskeysPage(props: Props) {
  const { api, onSession } = props;
  const { t } = useTranslation();
  const columns = props.columnWidths?.('passkeys');
  const loaded = useLoad<Read>(
    ['own-passkeys'],
    async () => {
      try {
        return await api.ownPasskeys();
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    props,
  );
  const [left, setLeft] = useState<PasskeyItem[] | null>(null);
  const [outcome, setOutcome] = useState<'removed' | 'failed' | null>(null);
  const [busy, setBusy] = useState(false);
  const list = left ?? loaded.data ?? [];
  /** The add is offered once the list is read, where the company has passkeys on. */
  const add = loaded.status === 'ready' && loaded.data !== null;

  async function remove(id: string) {
    setBusy(true);
    setOutcome(null);
    try {
      const done = await api.ownPasskeyRemove(id);
      setLeft(done.passkeys);
      setOutcome('removed');
      onSession(done.session);
    } catch (error) {
      refusal(error, props);
      setOutcome('failed');
    }
    setBusy(false);
  }

  async function rename(passkey: PasskeyItem, name: string) {
    try {
      setLeft(await api.ownPasskeyRename(passkey.id, name));
    } catch (error) {
      refusal(error, props);
      throw error;
    }
  }

  return (
    <Stack gap="lg">
      <OwnHead
        title={t('ownPasskeys.title')}
        phoneAct={
          add && (
            <IconAction
              accent
              to="/passkey"
              label={t('ownPasskey.submit')}
              icon={<IconPlus size={ICON_SIZES.bar} aria-hidden />}
            />
          )
        }
        act={
          add && (
            <ActionButton meaning={list.length === 0 ? 'main' : 'other'} to="/passkey">
              {t('ownPasskey.submit')}
            </ActionButton>
          )
        }
      />
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        {loaded.data === null ? (
          <FormMessage kind="warning">{t('ownPasskey.off')}</FormMessage>
        ) : (
          <>
            <Text c="dimmed">{t('ownPasskeys.text')}</Text>
            {outcome === 'removed' && (
              <FormMessage kind="success">{t('ownPasskeys.removed')}</FormMessage>
            )}
            {outcome === 'failed' && (
              <FormMessage kind="error">{t('passkey.removeFailed')}</FormMessage>
            )}
            {list.length === 0 ? (
              <PageState state="empty">{t('ownPasskeys.none')}</PageState>
            ) : (
              <PasskeyList
                passkeys={list}
                busy={busy}
                widths={columns?.widths}
                onWidths={columns?.keep}
                onRename={rename}
                onRemove={(passkey) => remove(passkey.id)}
                removal={{
                  confirm: t('ownPasskeys.removeConfirm'),
                  lines: [t('ownPasskeys.removeAsk')],
                }}
              />
            )}
          </>
        )}
      </Loaded>
    </Stack>
  );
}
