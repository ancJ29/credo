import { type Language, type PasskeyItem } from '@credo/shared';
import { columnsKey } from '../../columnsKey';
import { IconFingerprint, IconPencil, IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Api } from '../../api';
import { dayOf } from '../../day';
import { PasskeyAlreadyHere, PasskeyNotGiven, type Passkeys } from '../../passkeys';
import { refusal, useLoad } from '../../page';
import { touch } from '../../touch';
import { usePhone } from '../../usePhone';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Tag } from '../../components/atoms/Tag';
import { RecordList, type RecordItem } from '../../components/organisms/RecordList';
import { ICON_SIZES } from '../../design-system/tokens';
import { ListTitleRow } from '../../parts/ListTitleRow';
import { PageShell } from '../../parts/PageShell';
import { RemovePasskeyDialog } from '../../parts/RemovePasskeyDialog';
import { RenamePasskeyDialog } from '../../parts/RenamePasskeyDialog';

type Props = { api: Api; passkeys: Passkeys; onSignedOut: () => void };

type Notice = 'notGiven' | 'alreadyHere' | 'addFailed' | 'removeFailed' | 'lastOne' | null;

const NOTICE = {
  notGiven: 'passkey.notGiven',
  alreadyHere: 'passkey.alreadyHere',
  addFailed: 'passkey.addFailed',
  removeFailed: 'passkey.removeFailed',
  lastOne: 'passkey.lastOne',
} as const;

/** The signed-in operator's own passkeys, on `RecordList`: each by its name (the day it was added
 * where it has none), the tag on the one this session was signed in with, when it was added and last
 * used, one more made on this device, each renamable from its menu and removable but the last, behind
 * a dialog that names it and asks. No secret is shown. */
export function PasskeysPage({ api, passkeys, onSignedOut }: Props) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const onPhone = usePhone();
  const loaded = useLoad(['operator-passkeys'], () => api.operatorPasskeys(), { onSignedOut });
  const [changed, setChanged] = useState<PasskeyItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const list = changed ?? loaded.data ?? [];
  /** The passkey whose removal the dialog asks about. */
  const [asking, setAsking] = useState<PasskeyItem | null>(null);
  /** The passkey whose name the dialog changes. */
  const [renaming, setRenaming] = useState<PasskeyItem | null>(null);

  /** The name a passkey reads by: its own, else the day it was added. */
  const nameOf = (passkey: PasskeyItem) => passkey.name ?? t('passkey.keyOf');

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
      title: nameOf(passkey),
      tags: passkey.current ? <Tag>{t('passkey.inUse')}</Tag> : undefined,
      subtitle: used,
      lines: [used, t('passkey.addedLine', { day: dayOf(passkey.addedAt, language) })],
      cells: [
        dayOf(passkey.addedAt, language),
        passkey.lastUsedAt === null ? t('passkey.never') : dayOf(passkey.lastUsedAt, language),
      ],
      quick: [],
      menu: [
        {
          label: t('passkey.rename'),
          icon: <IconPencil size={ICON_SIZES.field} />,
          onClick: () => setRenaming(passkey),
        },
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
      head={
        onPhone ? (
          <ListTitleRow
            title={t('passkey.title')}
            add={{ label: t('passkey.add'), onClick: () => void add() }}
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
      <RecordList
        storeAs={columnsKey('passkeys')}
        words={{
          person: t('passkey.colKey'),
          status: '',
          acts: t('staff.colActs'),
          menu: t('person.moreActs'),
          call: '',
        }}
        columns={[
          { id: 'added', heading: t('passkey.colAdded') },
          { id: 'lastUsed', heading: t('passkey.colLastUsed') },
        ]}
        items={list.map(itemOf)}
      />
      {asking && (
        <RemovePasskeyDialog
          name={asking.name}
          day={dayOf(asking.addedAt, language)}
          busy={busy}
          onConfirm={() => void confirmRemove(asking)}
          onClose={() => setAsking(null)}
        />
      )}
      {renaming && (
        <RenamePasskeyDialog
          name={renaming.name}
          subject={nameOf(renaming)}
          save={(name) => rename(renaming, name)}
          onClose={() => setRenaming(null)}
        />
      )}
    </PageShell>
  );
}
