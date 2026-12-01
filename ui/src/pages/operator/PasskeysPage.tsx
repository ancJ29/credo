import { type Language, type PasskeyItem } from '@credo/shared';
import { columnsKey } from '../../columnsKey';
import { IconFingerprint, IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Api } from '../../api';
import { dayOf } from '../../day';
import { PasskeyAlreadyHere, PasskeyNotGiven, type Passkeys } from '../../passkeys';
import { refusal, useLoad } from '../../page';
import { touch } from '../../touch';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ActionButton } from '../../components/atoms/ActionButton';
import { RecordList, type RecordItem } from '../../components/organisms/RecordList';
import { ICON_SIZES } from '../../design-system/tokens';
import { PageShell } from '../../parts/PageShell';
import { RemovePasskeyDialog } from '../../parts/RemovePasskeyDialog';

type Props = { api: Api; passkeys: Passkeys; onSignedOut: () => void };

type Notice = 'notGiven' | 'alreadyHere' | 'addFailed' | 'removeFailed' | 'lastOne' | null;

const NOTICE = {
  notGiven: 'passkey.notGiven',
  alreadyHere: 'passkey.alreadyHere',
  addFailed: 'passkey.addFailed',
  removeFailed: 'passkey.removeFailed',
  lastOne: 'passkey.lastOne',
} as const;

/** The signed-in operator's own passkeys, on `RecordList`: when each was added and last used, one
 * more made on this device, and each removable but the last, behind a dialog that names it and asks.
 * No secret is shown, and none is named: the days tell them apart. */
export function PasskeysPage({ api, passkeys, onSignedOut }: Props) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const loaded = useLoad(['operator-passkeys'], () => api.operatorPasskeys(), { onSignedOut });
  const [changed, setChanged] = useState<PasskeyItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const list = changed ?? loaded.data ?? [];
  /** The passkey whose removal the dialog asks about. */
  const [asking, setAsking] = useState<PasskeyItem | null>(null);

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

  async function confirmRemove(passkey: PasskeyItem) {
    await remove(passkey.id);
    setAsking(null);
  }

  const itemOf = (passkey: PasskeyItem): RecordItem => {
    const used =
      passkey.lastUsedAt === null
        ? t('passkey.never')
        : t('passkey.usedLine', { day: dayOf(passkey.lastUsedAt, language) });
    return {
      key: passkey.id,
      title: t('passkey.keyOf', { day: dayOf(passkey.addedAt, language) }),
      subtitle: used,
      lines: [used],
      cells: [
        passkey.lastUsedAt === null ? t('passkey.never') : dayOf(passkey.lastUsedAt, language),
      ],
      quick: [],
      menu: [
        {
          label: t('passkey.remove'),
          icon: <IconTrash size={ICON_SIZES.field} />,
          onClick: () => setAsking(passkey),
          danger: true,
        },
      ],
    };
  };

  return (
    <PageShell
      title={t('passkey.title')}
      subtitle={t('passkey.intro')}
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
      <RecordList
        storeAs={columnsKey('passkeys')}
        words={{
          person: t('passkey.colKey'),
          status: '',
          acts: t('staff.colActs'),
          menu: t('person.moreActs'),
          call: '',
        }}
        columns={[{ id: 'lastUsed', heading: t('passkey.colLastUsed') }]}
        items={list.map(itemOf)}
      />
      {asking && (
        <RemovePasskeyDialog
          day={dayOf(asking.addedAt, language)}
          busy={busy}
          onConfirm={() => void confirmRemove(asking)}
          onClose={() => setAsking(null)}
        />
      )}
    </PageShell>
  );
}
