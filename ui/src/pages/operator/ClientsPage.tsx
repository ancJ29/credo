import {
  clientAddress,
  HOME_BOX,
  type Language,
  type WaitingSignUp,
  normalisePhone,
  phoneShown,
  phoneOfName,
  ROOT_NAME,
  signUpAddress,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { IconCheck, IconCopy, IconSettings, IconTrash, IconX } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { ApiError } from '../../api';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ActionRow } from '../../components/atoms/ActionRow';
import { FormMessage } from '../../components/molecules/FormMessage';
import { Dialog } from '../../components/organisms/Dialog';
import { PageHeader } from '../../components/organisms/PageHeader';
import { PageState } from '../../components/organisms/PageState';
import { RecordList, type RecordItem } from '../../components/organisms/RecordList';
import { companyAddress } from '../../companyGroups';
import { dayOf } from '../../day';
import { ICON_SIZES } from '../../design-system/tokens';
import { Loaded } from '../../frame/Loaded';
import { CompanySheet } from '../../parts/CompanySheet';
import { OwnerMessageSheet } from '../../parts/OwnerMessageSheet';
import { useQuick } from '../../quick';
import { useLoad, type OperatorPageProps } from '../../page';
import { GroupHeading } from '../../parts/SettingsLanding';
import { ListTitleRow } from '../../components/organisms/ListTitleRow';
import { usePhone } from '../../usePhone';
import { useSave } from '../../useSave';

/** The clients on this stack, newest first as the BFF answers, as the records of a list at every width: the name with its code, the box and the day, one press that copies the client's sign-in link and the company's page (its name opens a quick view of it from 768, a phone's press the page) and the delete (last, in the danger tone) in a menu. Above them, the sign-ups waiting for approval, drawn the same: "Approve" the main act and refusing the other, asked in a dialog. */
export function ClientsPage({ api, onSignedOut, columnWidths }: OperatorPageProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const navigate = useNavigate();
  const onPhone = usePhone();
  const waitingColumns = columnWidths?.('clients');
  const clientColumns = columnWidths?.('clientsOther');
  const loaded = useLoad(['clients'], () => api.listClients(), { onSignedOut });
  const clients = loaded.data ?? [];
  // The company whose quick view is open, found among all the clients read; it and the approval window below never stand open together.
  const quick = useQuick(clients, ({ code }) => code);
  /** The companies waiting for approval, above the list, read again each time the operator comes
   * back to the window and never on a timer (every call lengthens an operator's session). A list
   * that does not come says so, with a press to try again, and the companies still show. */
  const signUps = useLoad(['signUps'], () => api.listSignUps(), { onSignedOut }, { again: true });
  const waiting = signUps.data ?? [];
  /** The waiting company an approval or a refusal is asked of, by its code (the list may move under the window, the code does not), whether it is under way, and what the last act said. */
  const [asking, setAskingNow] = useState<{ act: 'approve' | 'refuse'; code: string } | null>(null);
  const setAsking = (next: typeof asking) => {
    if (next) quick.close();
    setAskingNow(next);
  };
  /** The waiting list as it is now, for an answer that comes after the list was read again. */
  const latest = useRef(waiting);
  useEffect(() => {
    latest.current = waiting;
  });
  /** An approval is on its way: a second press sends nothing, whatever the window shows. */
  const sending = useRef(false);
  const approving = useSave<null>({ onSignedOut });
  const refusing = useSave<null>({ onSignedOut });
  /** The company an approval just made, with the first password the server made for its owner: the sheet of what to send her, kept in this page's state alone, so closed it is gone. */
  const [made, setMade] = useState<{ company: WaitingSignUp; password: string | null } | null>(
    null,
  );
  const [said, setSaid] = useState<
    | { kind: 'copied'; name: string }
    | { kind: 'taken' | 'unavailable' | 'signUpCopied' }
    | { kind: 'failed' | 'unsure' | 'gone'; name: string }
    | { kind: 'clipboard'; address: string }
    | null
  >(null);

  async function approve(one: WaitingSignUp) {
    if (sending.current) return;
    sending.current = true;
    setSaid(null);
    let kind: 'failed' | 'unsure' | 'gone' = 'failed';
    const result = await approving.run(async () => {
      try {
        return await api.approveSignUp(one.code);
      } catch (error) {
        const status = error instanceof ApiError ? error.status : null;
        // No answer, or the server's own failure: the company may have been made. A 404: the request is not waiting.
        if (status === null || status >= 500) kind = 'unsure';
        else if (status === 404) kind = 'gone';
        throw error;
      }
    });
    sending.current = false;
    setAsking(null);
    if (result === null) {
      if (kind !== 'failed') {
        signUps.reload();
        loaded.reload();
      }
      return setSaid({ kind, name: one.name });
    }
    if (result.kind === 'taken') return setSaid({ kind: 'taken' });
    signUps.put(latest.current.filter((other) => other.code !== one.code));
    setMade({ company: one, password: result.password });
    loaded.reload();
  }

  async function refuse(one: WaitingSignUp) {
    setSaid(null);
    const done = await refusing.run(async () => {
      await api.refuseSignUp(one.code);
      return { kind: 'refused' } as const;
    });
    if (done) signUps.put(latest.current.filter((other) => other.code !== one.code));
    else setSaid({ kind: 'unavailable' });
    setAsking(null);
  }

  async function copyAddress(address: string, copied: NonNullable<typeof said>) {
    setSaid(null);
    try {
      await navigator.clipboard.writeText(address);
      setSaid(copied);
    } catch {
      // The browser refused the clipboard (an address without its rights): the service is up, so it is not said to be down.
      setSaid({ kind: 'clipboard', address });
    }
  }
  const copy = (name: string, code: string) =>
    copyAddress(clientAddress(window.location.origin, code), { kind: 'copied', name });
  /** The page a company signs itself up at, to send to one that asks. */
  const signUpCopy = (
    <ActionButton
      meaning="other"
      wide={onPhone}
      onClick={() =>
        void copyAddress(signUpAddress(window.location.origin), { kind: 'signUpCopied' })
      }
    >
      {t('operator.copySignUpLink')}
    </ActionButton>
  );

  const words = {
    name: t('operator.colName'),
    status: '',
    acts: t('operator.colActs'),
    menu: t('person.moreActs'),
    call: t('staff.call'),
  };
  const waitingItem = (one: WaitingSignUp): RecordItem => {
    const asked = dayOf(one.sentAt, language);
    // The number in the line never breaks at its dashes: a word joiner (no width) follows each, so it wraps before the number or not at all.
    const whole = phoneShown(one.contactPhone).replaceAll('-', '-\u2060');
    return {
      key: one.code,
      title: one.name,
      subtitle: one.code,
      line: [one.code, one.contactName, whole, asked].join(' · '),
      cells: [[one.contactName, phoneShown(one.contactPhone)], asked],
      call: `tel:${normalisePhone(one.contactPhone)}`,
      quick: [
        {
          label: t('operator.approve'),
          icon: <IconCheck size={ICON_SIZES.button} />,
          onClick: () => setAsking({ act: 'approve', code: one.code }),
          main: true,
        },
      ],
      menu: [
        {
          label: t('operator.refuse'),
          icon: <IconX size={ICON_SIZES.field} />,
          onClick: () => setAsking({ act: 'refuse', code: one.code }),
          danger: true,
        },
      ],
    };
  };
  const clientItem = (client: (typeof clients)[number]): RecordItem => {
    const box = client.box ?? HOME_BOX;
    const made = dayOf(client.madeAt, language);
    return {
      key: client.code,
      title: client.name,
      onOpen: () => {
        setAskingNow(null);
        quick.open(client.code);
      },
      subtitle: client.code,
      line: `${client.code} · ${box} · ${made}`,
      cells: [box, made],
      quick: [
        {
          label: t('operator.copyLink'),
          icon: <IconCopy size={ICON_SIZES.button} />,
          onClick: () => void copy(client.name, client.code),
        },
      ],
      // A phone has no panel: its press is the company's page, and the swipe copies as it did.
      row: {
        line: `${client.code} · ${box} · ${made}`,
        acts: [
          {
            label: t('operator.copyLink'),
            icon: <IconCopy size={ICON_SIZES.button} />,
            onClick: () => void copy(client.name, client.code),
          },
        ],
        onOpen: () => void navigate(companyAddress(client.code)),
      },
      menu: [
        {
          label: t('operator.companySettings'),
          icon: <IconSettings size={ICON_SIZES.field} />,
          onClick: () => void navigate(companyAddress(client.code)),
        },
        {
          label: t('operator.deleteClient'),
          icon: <IconTrash size={ICON_SIZES.field} />,
          onClick: () => void navigate(companyAddress(client.code, 'delete')),
          danger: true,
        },
      ],
    };
  };
  const pressed = waiting.find((one) => one.code === asking?.code);
  const approved = asking?.act === 'approve' ? pressed : undefined;
  const refused = asking?.act === 'refuse' ? pressed : undefined;

  return (
    <Stack gap="lg">
      {onPhone ? (
        <ListTitleRow
          title={t('nav.clients')}
          add={{
            label: t('operator.add'),
            short: t('common.addShort'),
            to: '/operator/clients/new',
          }}
        />
      ) : (
        <PageHeader
          title={t('nav.clients')}
          actions={
            <ActionRow>
              {signUpCopy}
              <ActionButton meaning="main" to="/operator/clients/new">
                {t('operator.add')}
              </ActionButton>
            </ActionRow>
          }
        />
      )}
      {said?.kind === 'copied' && (
        <FormMessage kind="success">{t('operator.linkCopied', { name: said.name })}</FormMessage>
      )}
      {said?.kind === 'signUpCopied' && (
        <FormMessage reveal kind="success">
          {t('operator.signUpCopied')}
        </FormMessage>
      )}
      {said?.kind === 'taken' && <FormMessage kind="error">{t('operator.taken')}</FormMessage>}
      {said?.kind === 'failed' && (
        <FormMessage kind="error">{t('operator.approveFailed', { name: said.name })}</FormMessage>
      )}
      {said?.kind === 'unsure' && (
        <FormMessage kind="error">{t('operator.approveUnsure', { name: said.name })}</FormMessage>
      )}
      {said?.kind === 'gone' && (
        <FormMessage kind="error">{t('operator.approveGone', { name: said.name })}</FormMessage>
      )}
      {said?.kind === 'clipboard' && (
        <FormMessage
          reveal
          kind="error"
          // the address to copy by hand, taken whole by one press
          act={<Text style={{ userSelect: 'all', overflowWrap: 'anywhere' }}>{said.address}</Text>}
        >
          {t('operator.copyRefused')}
        </FormMessage>
      )}
      {said?.kind === 'unavailable' && (
        <FormMessage kind="error">{t('common.unavailable')}</FormMessage>
      )}
      {(signUps.status === 'failed' || signUps.checkFailed) && (
        <FormMessage
          kind="error"
          act={
            <ActionButton meaning="other" onClick={signUps.reload}>
              {t('common.retry')}
            </ActionButton>
          }
        >
          {t('operator.waitingFailed')}
        </FormMessage>
      )}
      {loaded.status === 'ready' && waiting.length > 0 && (
        <Stack gap="sm">
          <GroupHeading>{t('operator.waitingTitle')}</GroupHeading>
          <RecordList
            widths={waitingColumns?.widths}
            onWidths={waitingColumns?.keep}
            words={words}
            columns={[
              { id: 'contact', heading: t('operator.colContact') },
              { id: 'asked', heading: t('operator.colAsked'), oneLine: true },
            ]}
            items={waiting.map(waitingItem)}
          />
        </Stack>
      )}
      {approved && (
        <Dialog
          opened
          sheet
          onClose={() => setAsking(null)}
          title={t('operator.approveTitle', { name: approved.name })}
          subject={approved.code}
          acts={{
            main: {
              label: t('operator.approve'),
              onClick: () => void approve(approved),
              busy: approving.busy,
            },
            others: [{ label: t('operator.approveCancel'), onClick: () => setAsking(null) }],
          }}
          confirm={{
            tone: 'info',
            icon: <IconCheck size={ICON_SIZES.mark} />,
            lines: [
              [approved.contactName, phoneShown(approved.contactPhone)].join(' · '),
              t('operator.approveAsk'),
            ],
          }}
        />
      )}
      {made && (
        <OwnerMessageSheet
          message={{
            kind: 'approved',
            company: made.company.name,
            code: made.company.code,
            ownerName: made.company.contactName,
            link: clientAddress(window.location.origin, made.company.code),
            // an older request whose number is no real phone signs in by "root"
            phone: phoneOfName(made.company.contactPhone),
            rootName: ROOT_NAME,
            password: made.password,
          }}
          onDone={() => setMade(null)}
        />
      )}
      {refused && (
        <Dialog
          opened
          sheet
          onClose={() => setAsking(null)}
          title={t('operator.refuseTitle', { name: refused.name })}
          subject={refused.code}
          acts={{
            main: {
              label: t('operator.refuseConfirm'),
              onClick: () => void refuse(refused),
              busy: refusing.busy,
            },
            others: [{ label: t('operator.refuseCancel'), onClick: () => setAsking(null) }],
            danger: true,
          }}
          confirm={{
            tone: 'danger',
            icon: <IconX size={ICON_SIZES.mark} />,
            lines: [t('operator.refuseAsk')],
          }}
        />
      )}
      {quick.shown && (
        <CompanySheet
          client={quick.shown}
          onClose={quick.close}
          onAct={(act) => {
            const { code, name } = quick.shown!;
            quick.close();
            if (act === 'copy') void copy(name, code);
            else void navigate(companyAddress(code));
          }}
        />
      )}
      <Loaded status={loaded.status} onRetry={loaded.reload}>
        {clients.length === 0 ? (
          <PageState state="empty">{t('operator.empty')}</PageState>
        ) : (
          <Stack gap="sm">
            {waiting.length > 0 && <GroupHeading>{t('operator.activeTitle')}</GroupHeading>}
            <RecordList
              widths={clientColumns?.widths}
              onWidths={clientColumns?.keep}
              words={words}
              columns={[
                { id: 'box', heading: t('operator.colBox') },
                { id: 'made', heading: t('operator.colMade'), oneLine: true },
              ]}
              items={clients.map(clientItem)}
            />
          </Stack>
        )}
      </Loaded>
      {onPhone && signUpCopy}
    </Stack>
  );
}
