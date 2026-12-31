import { type PasskeyItem } from '@credo/shared';
import { IconFingerprint } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PasskeyAlreadyHere, type Passkeys } from '../../passkeys';
import { useSave } from '../../useSave';
import { useLoad, type OperatorPageProps } from '../../page';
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
  const save = useSave<never>({ onSignedOut });
  const renaming = useSave<never>({ onSignedOut });
  const { busy } = save;
  /** The act last pressed, and the call's own answer; a call that failed is the save's outcome. */
  const [act, setAct] = useState<'add' | 'remove'>('add');
  const [said, setSaid] = useState<'alreadyHere' | 'lastOne' | null>(null);
  const notice: Notice =
    save.outcome === null
      ? said
      : save.outcome.kind === 'failed' && save.outcome.why === 'notGiven'
        ? 'notGiven'
        : act === 'add'
          ? 'addFailed'
          : 'removeFailed';
  const list = changed ?? loaded.data ?? [];
  /** The dialog says the rename failed where this throws. */
  async function rename(passkey: PasskeyItem, name: string) {
    const done = await renaming.run(async () => ({
      kind: 'renamed' as const,
      passkeys: await api.operatorPasskeyRename(passkey.id, name),
    }));
    if (!done) throw new Error('The passkey was not renamed.');
    setChanged(done.passkeys);
  }

  async function add() {
    setAct('add');
    setSaid(null);
    const done = await save.run(async () => {
      const confirm = await touch(api, passkeys, 'add');
      const { options, token } = await api.operatorPasskeyAddOptions();
      let response;
      try {
        response = await passkeys.register(options);
      } catch (error) {
        if (error instanceof PasskeyAlreadyHere) return { kind: 'alreadyHere' as const };
        throw error;
      }
      return {
        kind: 'added' as const,
        passkeys: await api.operatorPasskeyAdd({ token, response, confirm }),
      };
    });
    if (done?.kind === 'added') setChanged(done.passkeys);
    else if (done) setSaid(done.kind);
  }

  async function remove(id: string) {
    setAct('remove');
    setSaid(null);
    const done = await save.run(async () =>
      api.operatorPasskeyRemove(id, await touch(api, passkeys, 'remove')),
    );
    if (done?.kind === 'removed') setChanged(done.passkeys);
    else if (done) setSaid('lastOne');
  }

  return (
    <PageShell
      title={t('passkey.title')}
      head={
        onPhone ? (
          <ListTitleRow
            title={t('passkey.title')}
            back={more}
            add={{
              label: t('passkey.add'),
              short: t('common.addShort'),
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
