import { type PasskeyItem, type SessionReply } from '@credo/shared';
import { Stack } from '@mantine/core';
import { IconFingerprint, IconPlus } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api';
import { AddAct } from '../../components/molecules/AddAct';
import { PageState } from '../../components/organisms/PageState';
import { ActionButton } from '../../components/atoms/ActionButton';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ICON_SIZES } from '../../design-system/tokens';
import { usePhone } from '../../usePhone';
import { OwnHead } from '../../parts/OwnHead';
import { Loaded } from '../../frame/Loaded';
import { type PageProps, useLoad } from '../../page';
import { PasskeyList } from '../../parts/PasskeyList';
import { useSave } from '../../useSave';

type Props = PageProps & {
  /** The session that replaces the one held: a removal signs the person's other devices out. */
  onSession: (session: SessionReply) => void;
};

/** The list read, or null where the company has passkeys switched off (a 404). */
type Read = PasskeyItem[] | null;

/** One's own passkeys, for anyone signed in: each one's name (the day it was added where it has
 * none), the tag on the one this session was signed in with, day added and day last used, a Rename
 * in a dialog and a Remove that asks first. A removal ends the person's other sessions and answers the one this
 * device keeps. With none held the page shows the nothing-yet state, which holds the add; where the company has
 * passkeys switched off it says that, with no list. */
export function OwnPasskeysPage(props: Props) {
  const { api, onSession } = props;
  const { t } = useTranslation();
  const phone = usePhone();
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
  const removal = useSave<null>(props);
  const renaming = useSave<null>(props);
  const [removed, setRemoved] = useState(false);
  const { busy } = removal;
  const list = left ?? loaded.data ?? [];
  /** The add is offered once the list is read, where the company has passkeys on. */
  const add = loaded.status === 'ready' && loaded.data !== null;

  async function remove(id: string) {
    setRemoved(false);
    const done = await removal.run(async () => ({
      kind: 'removed' as const,
      ...(await api.ownPasskeyRemove(id)),
    }));
    if (!done) return;
    setLeft(done.passkeys);
    setRemoved(true);
    onSession(done.session);
  }

  /** The dialog says the rename failed where this throws. */
  async function rename(passkey: PasskeyItem, name: string) {
    const done = await renaming.run(async () => ({
      kind: 'renamed' as const,
      passkeys: await api.ownPasskeyRename(passkey.id, name),
    }));
    if (!done) throw new Error('The passkey was not renamed.');
    setLeft(done.passkeys);
  }

  return (
    <Stack gap="lg">
      <OwnHead
        title={t('ownPasskeys.title')}
        parent="profile"
        phoneAct={add && <AddAct to="/passkey" label={t('ownPasskey.submit')} />}
        // With none held a PC's add is the state's own, below.
        act={
          add &&
          list.length > 0 && (
            <ActionButton meaning="other" to="/passkey">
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
            {removed && removal.outcome === null && (
              <FormMessage kind="success">{t('ownPasskeys.removed')}</FormMessage>
            )}
            {removal.outcome !== null && (
              <FormMessage kind="error">{t('passkey.removeFailed')}</FormMessage>
            )}
            {list.length === 0 ? (
              <PageState
                state="empty"
                title={t('ownPasskeys.none')}
                mark={<IconFingerprint size={ICON_SIZES.mark} />}
                add={
                  <ActionButton
                    meaning="main"
                    to="/passkey"
                    wide={phone}
                    icon={phone ? <IconPlus size={ICON_SIZES.button} /> : undefined}
                  >
                    {t('ownPasskey.submit')}
                  </ActionButton>
                }
              />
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
