import { type PasskeyItem } from '@credo/shared';
import { IconFingerprint } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PasskeyAlreadyHere, PasskeyNotGiven, type Passkeys } from '../../passkeys';
import { refusal, useLoad, type OperatorPageProps } from '../../page';
import { touch } from '../../touch';
import { usePhone } from '../../usePhone';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ICON_SIZES } from '../../design-system/tokens';
import { useMoreWay } from '../../frame/moreWay';
import { ListTitleRow } from '../../components/organisms/ListTitleRow';
import { PageShell } from '../../parts/PageShell';
import { PasskeyList } from '../../parts/PasskeyList';

type Notice = 'notGiven' | 'alreadyHere' | 'addFailed' | 'removeFailed' | 'lastOne' | null;

const NOTICE = {
  notGiven: 'passkey.notGiven',
  alreadyHere: 'passkey.alreadyHere',
  addFailed: 'passkey.addFailed',
  removeFailed: 'passkey.removeFailed',
  lastOne: 'passkey.lastOne',
} as const;

/** The signed-in operator's own passkeys, as `PasskeyList` draws them, and one more made on this device; each renamable and removable but the last, the touch asked before an add and a removal. No secret is shown. */
export function PasskeysPage({
  api,
  passkeys,
  onSignedOut,
  columnWidths,
}: OperatorPageProps & { passkeys: Passkeys }) {
  const { t } = useTranslation();
  const onPhone = usePhone();
  // Opened from More's list, a phone's title row starts with the way back to it, as the activity page's does.
  const more = useMoreWay();
  const columns = columnWidths?.('passkeys');
  const loaded = useLoad(['operator-passkeys'], () => api.operatorPasskeys(), { onSignedOut });
  const [changed, setChanged] = useState<PasskeyItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const list = changed ?? loaded.data ?? [];
  async function rename(passkey: PasskeyItem, name: string) {
    try {
      setChanged(await api.operatorPasskeyRename(passkey.id, name));
    } catch (error) {
      refusal(error, { onSignedOut });
      throw error;
    }
  }

  async function add() {
    setBusy(true);
    setNotice(null);
    try {
      const confirm = await touch(api, passkeys, 'add');
      const { options, token } = await api.operatorPasskeyAddOptions();
      const response = await passkeys.register(options);
      setChanged(await api.operatorPasskeyAdd({ token, response, confirm }));
    } catch (error) {
      refusal(error, { onSignedOut });
      if (error instanceof PasskeyNotGiven) setNotice('notGiven');
      else if (error instanceof PasskeyAlreadyHere) setNotice('alreadyHere');
      else setNotice('addFailed');
    }
    setBusy(false);
  }

  async function remove(id: string) {
    setBusy(true);
    setNotice(null);
    try {
      const result = await api.operatorPasskeyRemove(id, await touch(api, passkeys, 'remove'));
      if (result.kind === 'removed') setChanged(result.passkeys);
      else setNotice('lastOne');
    } catch (error) {
      refusal(error, { onSignedOut });
      setNotice(error instanceof PasskeyNotGiven ? 'notGiven' : 'removeFailed');
    }
    setBusy(false);
  }

  return (
    <PageShell
      title={t('passkey.title')}
      subtitle={t('passkey.intro')}
      head={
        onPhone ? (
          <ListTitleRow
            title={t('passkey.title')}
            back={more}
            add={{
              label: t('passkey.add'),
              // the filled button is busy while a touch runs; the icon has no such state, so it does nothing then
              onClick: () => {
                if (!busy) void add();
              },
            }}
          />
        ) : undefined
      }
      actions={
        <ActionButton
          meaning="main"
          busy={busy}
          icon={<IconFingerprint size={ICON_SIZES.button} />}
          onClick={() => void add()}
        >
          {t('passkey.add')}
        </ActionButton>
      }
      status={loaded.status}
      onRetry={loaded.reload}
    >
      {notice && <FormMessage kind="error">{t(NOTICE[notice])}</FormMessage>}
      <PasskeyList
        passkeys={list}
        busy={busy}
        widths={columns?.widths}
        onWidths={columns?.keep}
        onRename={rename}
        onRemove={(passkey) => remove(passkey.id)}
        removal={{
          confirm: t('passkey.removeConfirm'),
          lines: [t('passkey.removeGone'), t('team.undoneTitle')],
        }}
      />
    </PageShell>
  );
}
