import { isDeleted, staffConfig } from '@credo/shared';
import { Stack, Text } from '@mantine/core';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { FormMessage } from '../../components/molecules/FormMessage';
import { PageFoot } from '../../components/organisms/PageFoot';
import { planOf, startDraft } from '../../firstSetupDraft';
import { type PageProps } from '../../page';
import { FirstSetupForm, type Outcome } from '../../parts/FirstSetupForm';
import { PageShell } from '../../parts/PageShell';
import { mineOf, useStaff } from '../../sees';
import { useAskedHere, useFirstSetupHeld } from '../../useFirstSetup';
import { useSave } from '../../useSave';

/** What the page reads of the staff until she touches anything, and holds after: the press empties the staff copy, and the form must not go with it. */
type Held = {
  was: ReturnType<typeof staffConfig>['numbering'];
  owner: { name: string; code: string };
  /** The codes of everybody else there, not deleted: they stay as they are. */
  others: string[];
};

/** What the staff copy says now, for the page: the owner has her person in it, the root of a company so made has one. */
function readOf(data: NonNullable<ReturnType<typeof useStaff>['data']>, page: PageProps): Held {
  const mine = mineOf(data.people, page.user)!;
  return {
    was: staffConfig(data.setup).numbering,
    owner: { name: mine.employee.name, code: mine.employee.code },
    others: data.people
      .filter(({ employee }) => employee.id !== mine.employee.id && !isDeleted(employee))
      .map(({ employee }) => employee.code),
  };
}

/** The owner's first setup, at `/first-setup`: where the app opens once on a company as it was made, and where it goes again by its address while it can be used. A setup begun and not finished is finished by itself as the page opens. What she typed is the app's, so the way back finds it, and a press that fails keeps it. */
export function FirstSetupPage(page: PageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const held = useFirstSetupHeld();
  const toOrder = useAskedHere();
  const { view } = held;
  const loaded = useStaff(page);
  const [read, setRead] = useState<Held | null>(null);
  const write = useSave<null>(page);
  const outcome: Outcome = write.busy ? 'busy' : write.outcome ? 'failed' : 'idle';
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

  // Until she has touched anything the page follows the staff copy (a cold opening reads the device's old one first, a person added on another device comes a moment later); from her first touch, or the press, it is held as it was, so nothing moves under her hands and the press's emptied copy takes no form away.
  const live = loaded.data && view ? readOf(loaded.data, page) : null;
  if (read === null && live && (held.draft !== null || outcome !== 'idle')) setRead(live);
  const shown = read ?? live;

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
    const done = await write.run(async () => ({
      kind: 'made' as const,
      made: (await page.api.firstSetup(request)).made,
    }));
    if (done) land(done.made);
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
  const draft = shown
    ? (held.draft ??
      startDraft(
        [t('firstSetup.office'), t('firstSetup.warehouse'), t('firstSetup.delivery')],
        shown.was,
      ))
    : null;

  return (
    <PageShell
      title={t('firstSetup.title')}
      subtitle={t('firstSetup.hint')}
      status={shown ? 'ready' : loaded.status}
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
        shown &&
        draft && (
          <FirstSetupForm
            draft={draft}
            onDraft={held.keep}
            owner={shown.owner}
            was={shown.was}
            held={shown.others}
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
