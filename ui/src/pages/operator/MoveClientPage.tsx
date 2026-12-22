import {
  type BoxItem,
  HOME_BOX,
  type MoveClientReply,
  type MoveClientRequest,
} from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { ActionRow } from '../../components/atoms/ActionRow';
import { type SubmitEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { companyAddress } from '../../companyGroups';
import { type ClientFormProps, type OperatorPageProps } from '../../page';
import { type Passkeys } from '../../passkeys';
import { BoxChoice } from '../../parts/BoxChoice';
import { touch } from '../../touch';
import { useSave } from '../../useSave';
import { TYPE, WIDTHS } from '../../design-system/tokens';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Panel } from '../../components/organisms/Panel';
import { PageState } from '../../components/organisms/PageState';
import { ClientPage } from '../../parts/ClientPage';
import { PageShell } from '../../parts/PageShell';

type Props = OperatorPageProps & {
  passkeys: Passkeys;
  /** How the page waits the seconds an answer names; the clock unless a test hands another. */
  wait?: (ms: number) => Promise<void>;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type Problem = 'notGiven' | 'failed' | 'refused';

/** The move's form, for a client in the list: the boxes it may move to are the record read. */
function MoveForm({
  api,
  client,
  doc: allBoxes,
  passkeys,
  onSignedOut,
  wait,
}: ClientFormProps<BoxItem[]> & Required<Pick<Props, 'passkeys' | 'wait'>>) {
  const { t } = useTranslation();
  const { code } = client;
  const navigate = useNavigate();
  const here = client.box ?? HOME_BOX;
  const others = allBoxes.filter((item) => item.name !== here);
  const [picked, setPicked] = useState('');
  const { busy, outcome, run } = useSave<null>({ onSignedOut });
  /** Whether the first press is still unanswered: a beginning that failed has no move this page knows to go on with or to stop. */
  const [beginning, setBeginning] = useState(false);
  const problem: Problem | null =
    outcome === null
      ? null
      : outcome.kind === 'failed' && outcome.why === 'notGiven'
        ? 'notGiven'
        : beginning
          ? 'refused'
          : 'failed';
  /** What the last press answered, while the page presses on. */
  const [reply, setReply] = useState<Exclude<MoveClientReply, { phase: 'done' }> | null>(null);
  /** How the copy ended, by the answer that said so: from then on the page offers no stop. */
  const [ended, setEnded] = useState<'switched' | 'stopped' | null>(null);
  const sweepOn = client.move?.form === 'sweeping';
  const after = ended !== null || sweepOn;
  /** The box the copy goes to: the one picked, or the one a move found on the list carries. */
  const target = picked !== '' ? picked : client.move?.form === 'copying' ? client.move.box : '';
  /** The box the company works on and the box being cleared, from the list for a sweep it carries
   * (the line's box is where the company works, the mark's the box to clear), else from how this
   * page's copy ended: a switch works on the new box, a stop on the old one. */
  const boxes =
    client.move?.form === 'sweeping'
      ? { works: here, clearing: client.move.box }
      : ended === 'stopped'
        ? { works: here, clearing: target }
        : { works: target, clearing: here };

  /** Presses until the move is done: the first request is `first`, the next ones ask where the move is. */
  async function press(first: () => Promise<MoveClientRequest>, begins: boolean) {
    setBeginning(begins);
    const done = await run(async () => {
      for (let request = await first(); ; request = {}) {
        const answer = await api.moveClient(code, request);
        setBeginning(false);
        if (answer.phase === 'done') return { kind: 'done' as const };
        setReply(answer);
        if (answer.phase === 'switched' || answer.phase === 'stopped') setEnded(answer.phase);
        if ('seconds' in answer) await wait(answer.seconds * 1000);
      }
    });
    if (done) void navigate(companyAddress(code));
  }

  /** A press the operator asked for, after a failure or on a page opened mid-move. */
  function go(first: MoveClientRequest) {
    void press(() => Promise.resolve(first), false);
  }

  async function begin(to: string) {
    await press(
      async () => ({ to, confirm: await touch(api, passkeys, 'move-client', code) }),
      true,
    );
  }

  /** A sweep not finished is pressed on at once, when the list says so. */
  useEffect(() => {
    if (!sweepOn) return;
    // After the effect, so the page is drawn first and the press sets state from a promise.
    void Promise.resolve().then(() => go({}));
    // `press` is this render's, and only the list's word starts it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sweepOn]);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (picked !== '') void begin(picked);
  };

  /** No other server to move to, and no move under way or begun: the page has nothing to warn of. */
  const noServer =
    client.move === undefined && reply === null && ended === null && others.length === 0;

  const progress =
    reply === null
      ? null
      : reply.phase === 'waiting'
        ? t('operator.moveWait', { count: reply.seconds })
        : reply.phase === 'switched'
          ? t('operator.moveSwitched', { ...boxes, count: reply.seconds })
          : reply.phase === 'stopped'
            ? t('operator.moveStopped', { ...boxes, count: reply.seconds })
            : reply.phase === 'copying'
              ? t('operator.moveCopying')
              : t('operator.moveSweeping', { clearing: boxes.clearing, count: reply.left });

  return (
    <PageShell
      title={t('operator.box')}
      subtitle={noServer ? undefined : t('operator.moveHere', { name: client.name, box: here })}
      back={{ href: companyAddress(code), children: client.name }}
      status="ready"
    >
      {noServer ? (
        <PageState state="nothing" title={t('operator.moveNoBox')}>
          {t('operator.moveHere', { name: client.name, box: here })}
        </PageState>
      ) : (
        <Stack gap="lg" maw={WIDTHS.column}>
          <FormMessage kind="warning" standing title={client.code}>
            {t('operator.moveIntro')}
          </FormMessage>
          {problem !== null && (
            <FormMessage kind="error">
              {problem === 'notGiven'
                ? t('passkey.notGiven')
                : problem === 'refused'
                  ? t('operator.moveRefused')
                  : after
                    ? t('operator.moveFailedAfter', boxes)
                    : t('operator.moveFailed')}
            </FormMessage>
          )}
          {progress !== null && <FormMessage kind="info">{progress}</FormMessage>}
          {client.move?.form === 'copying' && reply === null ? (
            <Stack align="flex-start">
              <Text>{t('operator.moveUnder', { box: client.move.box })}</Text>
              <ActionRow>
                <ActionButton meaning="other" disabled={busy} onClick={() => go({ stop: true })}>
                  {t('operator.moveStop')}
                </ActionButton>
                <ActionButton meaning="main" busy={busy} onClick={() => go({})}>
                  {t('operator.moveGoOn')}
                </ActionButton>
              </ActionRow>
            </Stack>
          ) : reply !== null || sweepOn ? (
            problem === 'failed' && (
              <ActionRow>
                {!after && (
                  <ActionButton meaning="other" disabled={busy} onClick={() => go({ stop: true })}>
                    {t('operator.moveStop')}
                  </ActionButton>
                )}
                <ActionButton meaning="main" busy={busy} onClick={() => go({})}>
                  {t('operator.moveGoOn')}
                </ActionButton>
              </ActionRow>
            )
          ) : (
            <form onSubmit={submit}>
              <Panel>
                <Stack gap="lg">
                  <BoxChoice
                    label={t('operator.moveBox')}
                    boxes={others}
                    value={picked}
                    onChange={setPicked}
                  />
                  <Text {...TYPE.caption}>{t('passkey.willAsk')}</Text>
                  <ActionRow>
                    <ActionButton meaning="other" to={companyAddress(code)}>
                      {t('parts.cancel')}
                    </ActionButton>
                    <ActionButton meaning="main" submit busy={busy} disabled={picked === ''}>
                      {t('operator.moveMake')}
                    </ActionButton>
                  </ActionRow>
                </Stack>
              </Panel>
            </form>
          )}
        </Stack>
      )}
    </PageShell>
  );
}

/**
 * Moving a company to another box, at `/operator/clients/:code/move`: the page names the company
 * and its box and lists the other boxes with their free disk, then asks for a fresh touch of the
 * operator's passkey. The route does one step a press and says where the move is: the page waits
 * the seconds it names, presses on, and says what is left, until it is done and the list comes
 * back. A step that fails leaves the company whole on its old box, or working on its new one, and
 * the page offers to go on, or before the switch to stop. A page opened on a move begun offers
 * the same; one opened on a sweep not finished presses it on to its end.
 */
export function MoveClientPage({ api, passkeys, onSignedOut, wait = sleep }: Props) {
  return (
    <ClientPage
      api={api}
      onSignedOut={onSignedOut}
      readKey="move-client"
      read={() => api.operatorBoxes()}
      form={(props) => <MoveForm {...props} passkeys={passkeys} wait={wait} />}
    />
  );
}
