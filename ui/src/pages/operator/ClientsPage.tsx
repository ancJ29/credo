import { clientAddress, HOME_BOX, type Language, type WaitingSignUp } from '@credo/shared';
import { Stack, Title } from '@mantine/core';
import {
  IconArrowsExchange,
  IconCheck,
  IconCopy,
  IconKey,
  IconLock,
  IconTrash,
  IconUsers,
  IconX,
} from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { Api } from '../../api';
import { ActionButton } from '../../components/atoms/ActionButton';
import { FormMessage } from '../../components/molecules/FormMessage';
import { Dialog } from '../../components/organisms/Dialog';
import { PageHeader } from '../../components/organisms/PageHeader';
import { PageState } from '../../components/organisms/PageState';
import { RecordList, type RecordItem } from '../../components/organisms/RecordList';
import { dayOf } from '../../day';
import { ICON_SIZES } from '../../design-system/tokens';
import { Loaded } from '../../frame/Loaded';
import { refusal, useLoad } from '../../page';

type Props = { api: Api; onSignedOut: () => void };

/** The clients on this stack, newest first as the BFF answers, as the records of a list at every width: the name with its code, the box and the day, one press that copies the client's sign-in link and the client's other pages, the move and the delete (last, in the danger tone) in a menu. Above them, the sign-ups waiting for approval, drawn the same: "Approve" the main act and refusing in the menu, asked in a dialog. */
export function ClientsPage({ api, onSignedOut }: Props) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const navigate = useNavigate();
  const loaded = useLoad(['clients'], () => api.listClients(), { onSignedOut });
  const clients = loaded.data ?? [];
  const [boxes, setBoxes] = useState(0);
  const [waiting, setWaiting] = useState<WaitingSignUp[]>([]);
  /** The waiting company a refusal is asked of, whether it is under way, and what the last act said. */
  const [asking, setAsking] = useState<string | null>(null);
  const [refusing, setRefusing] = useState(false);
  const [said, setSaid] = useState<
    | { kind: 'approved' | 'copied'; name: string }
    | { kind: 'taken' | 'failed' | 'unavailable' | 'clipboard' }
    | null
  >(null);

  /** The companies waiting for approval, above the list. A list that does not come shows none, and
   * the companies still show. */
  useEffect(() => {
    void (async () => {
      try {
        setWaiting(await api.listSignUps());
      } catch {
        // no list, no block
      }
    })();
  }, [api]);

  async function approve(one: WaitingSignUp) {
    setSaid(null);
    setAsking(null);
    try {
      const result = await api.approveSignUp(one.code);
      if (result.kind === 'taken') return setSaid({ kind: 'taken' });
      setWaiting((was) => was.filter((other) => other.code !== one.code));
      setSaid({ kind: 'approved', name: one.name });
      loaded.reload();
    } catch (error) {
      refusal(error, { onSignedOut });
      setSaid({ kind: 'failed' });
    }
  }

  async function refuse(one: WaitingSignUp) {
    setSaid(null);
    setRefusing(true);
    try {
      await api.refuseSignUp(one.code);
      setWaiting((was) => was.filter((other) => other.code !== one.code));
    } catch (error) {
      refusal(error, { onSignedOut });
      setSaid({ kind: 'unavailable' });
    }
    setRefusing(false);
    setAsking(null);
  }

  async function copy(name: string, code: string) {
    setSaid(null);
    try {
      await navigator.clipboard.writeText(clientAddress(window.location.origin, code));
      setSaid({ kind: 'copied', name });
    } catch {
      // The browser refused the clipboard (an address without its rights): the service is up, so it is not said to be down.
      setSaid({ kind: 'clipboard' });
    }
  }

  /** A move is offered only where the back end holds more than one box. A list that does not come
   * offers none. */
  useEffect(() => {
    void (async () => {
      try {
        setBoxes((await api.operatorBoxes()).length);
      } catch {
        // no list, no move
      }
    })();
  }, [api]);

  const words = {
    person: t('operator.colName'),
    status: '',
    acts: t('operator.colActs'),
    menu: t('person.moreActs'),
    call: t('staff.call'),
  };
  const waitingItem = (one: WaitingSignUp): RecordItem => {
    const asked = dayOf(one.sentAt, language);
    return {
      key: one.code,
      title: one.name,
      subtitle: one.code,
      lines: [`${one.code} · ${one.contactName} · ${one.contactPhone}`, asked],
      cells: [[one.contactName, one.contactPhone], asked],
      quick: [
        {
          label: t('operator.approve'),
          icon: <IconCheck size={ICON_SIZES.button} />,
          onClick: () => void approve(one),
          main: true,
        },
      ],
      menu: [
        {
          label: t('operator.refuse'),
          icon: <IconX size={ICON_SIZES.field} />,
          onClick: () => setAsking(one.code),
          danger: true,
        },
      ],
    };
  };
  const clientItem = (client: (typeof clients)[number]): RecordItem => {
    const box = client.box ?? HOME_BOX;
    const made = dayOf(client.madeAt, language);
    const page = (path: string) => () => void navigate(`/operator/clients/${client.code}/${path}`);
    return {
      key: client.code,
      title: client.name,
      subtitle: client.code,
      lines: [`${client.code} · ${box} · ${made}`],
      cells: [box, made],
      quick: [
        {
          label: t('operator.copyLink'),
          icon: <IconCopy size={ICON_SIZES.button} />,
          onClick: () => void copy(client.name, client.code),
        },
      ],
      menu: [
        {
          label: t('operator.rootPassword'),
          icon: <IconKey size={ICON_SIZES.field} />,
          onClick: page('root-password'),
        },
        {
          label: t('operator.staffSwitches'),
          icon: <IconUsers size={ICON_SIZES.field} />,
          onClick: page('staff'),
        },
        {
          label: t('operator.methodsButton'),
          icon: <IconLock size={ICON_SIZES.field} />,
          onClick: page('sign-in-methods'),
        },
        ...(boxes > 1
          ? [
              {
                label: t('operator.moveClient'),
                icon: <IconArrowsExchange size={ICON_SIZES.field} />,
                onClick: page('move'),
              },
            ]
          : []),
        {
          label: t('operator.deleteClient'),
          icon: <IconTrash size={ICON_SIZES.field} />,
          onClick: page('delete'),
          danger: true,
        },
      ],
    };
  };
  const refused = waiting.find((one) => one.code === asking);

  return (
    <Stack gap="lg">
      <PageHeader
        title={t('nav.clients')}
        actions={
          <ActionButton meaning="main" to="/operator/clients/new">
            {t('operator.add')}
          </ActionButton>
        }
      />
      {said?.kind === 'approved' && (
        <FormMessage kind="success">{t('operator.approved', { name: said.name })}</FormMessage>
      )}
      {said?.kind === 'copied' && (
        <FormMessage kind="success">{t('operator.linkCopied', { name: said.name })}</FormMessage>
      )}
      {said?.kind === 'taken' && <FormMessage kind="error">{t('operator.taken')}</FormMessage>}
      {said?.kind === 'failed' && (
        <FormMessage kind="error">{t('operator.approveFailed')}</FormMessage>
      )}
      {said?.kind === 'clipboard' && (
        <FormMessage kind="error">{t('operator.copyRefused')}</FormMessage>
      )}
      {said?.kind === 'unavailable' && (
        <FormMessage kind="error">{t('common.unavailable')}</FormMessage>
      )}
      {loaded.status === 'ready' && waiting.length > 0 && (
        <Stack gap="sm">
          <Title order={3}>{t('operator.waitingTitle')}</Title>
          <RecordList
            words={words}
            columns={[
              { heading: t('operator.colContact') },
              { heading: t('operator.colAsked'), oneLine: true },
            ]}
            items={waiting.map(waitingItem)}
          />
        </Stack>
      )}
      {refused && (
        <Dialog
          opened
          onClose={() => setAsking(null)}
          title={t('operator.refuseTitle', { name: refused.name })}
          subject={refused.code}
          acts={{
            main: {
              label: t('operator.refuseConfirm'),
              onClick: () => void refuse(refused),
              busy: refusing,
            },
            others: [{ label: t('operator.refuseCancel'), onClick: () => setAsking(null) }],
            danger: true,
          }}
          confirm={{
            tone: 'danger',
            icon: <IconX size={ICON_SIZES.mark} />,
            lines: [t('operator.refuseAsk', { code: refused.code })],
          }}
        />
      )}
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        {clients.length === 0 ? (
          <PageState state="empty">{t('operator.empty')}</PageState>
        ) : (
          <Stack gap="sm">
            {waiting.length > 0 && <Title order={3}>{t('operator.activeTitle')}</Title>}
            <RecordList
              words={words}
              columns={[
                { heading: t('operator.colBox') },
                { heading: t('operator.colMade'), oneLine: true },
              ]}
              items={clients.map(clientItem)}
            />
          </Stack>
        )}
      </Loaded>
    </Stack>
  );
}
