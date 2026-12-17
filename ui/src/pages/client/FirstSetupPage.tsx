import { isDeleted, staffConfig } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageFoot } from '../../components/organisms/PageFoot';
import { planOf, startDraft } from '../../firstSetupDraft';
import { type PageProps, refusal } from '../../page';
import { FirstSetupForm, type Outcome } from '../../parts/FirstSetupForm';
import { PageShell } from '../../parts/PageShell';
import { mineOf, useStaff } from '../../sees';
import { useAskedHere, useFirstSetupHeld } from '../../useFirstSetup';

/** What the page reads of the staff once, as it opens: the press empties the staff copy, and the form must not go with it. */
type Held = {
  was: ReturnType<typeof staffConfig>['numbering'];
  owner: { name: string; code: string };
  /** The codes of everybody else there, not deleted: they stay as they are. */
  others: string[];
};

/** The owner's first setup, at `/first-setup`: where the app opens once on a company as it was made, and where it goes again by its address while it can be used. A setup begun and not finished is finished by itself as the page opens. What she typed is the app's, so the way back finds it, and a press that fails keeps it. */
export function FirstSetupPage(page: PageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const held = useFirstSetupHeld();
  const toOrder = useAskedHere();
  const { view } = held;
  const loaded = useStaff(page);
  const [read, setRead] = useState<Held | null>(null);
  const [outcome, setOutcome] = useState<Outcome>('idle');
  const finishing = useRef(false);
  /** Whether the page is still the one on screen: an answer that lands after she left settles what the app holds and goes nowhere. */
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const [landed, setLanded] = useState(false);
  const begun = view?.state === 'begun';

  if (read === null && loaded.data && view) {
    // The owner has her person in the staff copy: the root of a company so made has one.
    const mine = mineOf(loaded.data.people, page.user)!;
    setRead({
      was: staffConfig(loaded.data.setup).numbering,
      owner: { name: mine.employee.name, code: mine.employee.code },
      others: loaded.data.people
        .filter(({ employee }) => employee.id !== mine.employee.id && !isDeleted(employee))
        .map(({ employee }) => employee.code),
    });
  }

  /** Lands where the press ended: the list with what was made, or the orders where nothing was asked to make. Where she has left the page by then, it only settles what the app holds. */
  function land(made: { departments: number; people: number } | null) {
    held.settle('done');
    held.keep(null);
    if (!here.current) return;
    setLanded(true);
    if (made === null) return void navigate('/staff', { state: { made: 'none' } });
    if (made.departments === 0 && made.people === 0) return void navigate('/');
    void navigate('/staff', { state: { made } });
  }

  async function send(request: Parameters<typeof page.api.firstSetup>[0]) {
    setOutcome('busy');
    try {
      land((await page.api.firstSetup(request)).made);
    } catch (error) {
      refusal(error, page);
      setOutcome('failed');
    }
  }

  // A setup begun is work she ordered: it is finished as the page opens, asking nothing.
  useEffect(() => {
    if (!begun || finishing.current) return;
    finishing.current = true;
    void send({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [begun]);

  /** The second way out: the app asks no more at its opening (the quiet word written behind, its failure swallowed), and she goes to `to`. */
  function leave(to: string) {
    held.settle(null, true);
    void navigate(to);
    void page.api.quietFirstSetup('ask').catch(() => undefined);
  }

  // Once finished, or for who is not asked, the address leads nowhere.
  if (landed) return null;
  if (view === null || view.state === 'done') return <Navigate to="/" replace />;

  // The code starts as the company has it now: credo's operator may have set another before she opened the app.
  const draft = read
    ? (held.draft ??
      startDraft(
        [t('firstSetup.office'), t('firstSetup.warehouse'), t('firstSetup.delivery')],
        read.was,
      ))
    : null;

  return (
    <PageShell
      title={t('firstSetup.title')}
      subtitle={t('firstSetup.hint')}
      status={read ? 'ready' : loaded.status}
      onRetry={loaded.reload}
    >
      {begun ? (
        <Stack gap="md">
          {outcome === 'failed' ? (
            <>
              <FormMessage kind="error" title={t('firstSetup.failed')}>
                {t('firstSetup.finishFailed')}
              </FormMessage>
              <PageFoot
                main={
                  <ActionButton meaning="main" onClick={() => void send({})}>
                    {t('common.retry')}
                  </ActionButton>
                }
                quiet={
                  <ActionButton meaning="quiet" onClick={() => leave('/')}>
                    {t('firstSetup.later')}
                  </ActionButton>
                }
              />
            </>
          ) : (
            <Text>{t('firstSetup.creating')}</Text>
          )}
        </Stack>
      ) : (
        read &&
        draft && (
          <FirstSetupForm
            draft={draft}
            onDraft={held.keep}
            owner={read.owner}
            was={read.was}
            held={read.others}
            outcome={outcome}
            onPress={(next) => void send({ plan: planOf(next) })}
            toOrder={toOrder}
            onLeave={() => leave(toOrder ? '/orders/new' : '/')}
          />
        )
      )}
    </PageShell>
  );
}
