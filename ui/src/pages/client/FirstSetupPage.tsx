import { staffConfig } from '@credo/shared';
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
import { useStaff } from '../../sees';
import { useFirstSetupHeld } from '../../useFirstSetup';

/** What the page reads of the staff once, as it opens: the press empties the staff copy, and the form must not go with it. */
type Held = {
  was: ReturnType<typeof staffConfig>['numbering'];
  owner: { name: string; code: string };
};

/** The owner's first setup, at `/first-setup`: where the app opens once on a company as it was made, and where it goes again by its address while it can be used. A setup begun and not finished is finished by itself as the page opens. What she typed is the app's, so the way back finds it, and a press that fails keeps it. */
export function FirstSetupPage(page: PageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const held = useFirstSetupHeld();
  const { view } = held;
  const loaded = useStaff(page);
  const [read, setRead] = useState<Held | null>(null);
  const [outcome, setOutcome] = useState<Outcome>('idle');
  const finishing = useRef(false);
  const [landed, setLanded] = useState(false);
  const begun = view?.state === 'begun';

  if (read === null && loaded.data && view) {
    // The owner has her person in the staff copy: the root of a company so made has one.
    const mine = loaded.data.people.find(({ employee }) => employee.id === page.user.person)!;
    setRead({
      was: staffConfig(loaded.data.setup).numbering,
      owner: { name: mine.employee.name, code: mine.employee.code },
    });
  }

  /** Lands where the press ended: the list with what was made, or the orders where nothing was asked to make. */
  function land(made: { departments: number; people: number } | null) {
    setLanded(true);
    held.settle('done');
    held.keep(null);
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

  function later() {
    held.settle('open', true);
    void navigate('/');
    void page.api.quietFirstSetup().catch(() => undefined);
  }

  // Once finished, or for who is not asked, the address leads nowhere.
  if (landed) return null;
  if (view === null || view.state === 'done') return <Navigate to="/" replace />;

  const draft =
    held.draft ??
    startDraft([t('firstSetup.office'), t('firstSetup.warehouse'), t('firstSetup.delivery')]);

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
            <FormMessage kind="error" title={t('firstSetup.failed')}>
              {t('firstSetup.finishFailed')}
            </FormMessage>
          ) : (
            <Text>{t('firstSetup.creating')}</Text>
          )}
          <PageFoot
            main={
              <ActionButton
                meaning="main"
                wide
                busy={outcome === 'busy'}
                onClick={() => void send({})}
              >
                {t('common.retry')}
              </ActionButton>
            }
            quiet={
              <ActionButton meaning="quiet" wide onClick={later}>
                {t('firstSetup.later')}
              </ActionButton>
            }
          />
        </Stack>
      ) : (
        read && (
          <FirstSetupForm
            draft={draft}
            onDraft={held.keep}
            owner={read.owner}
            was={read.was}
            outcome={outcome}
            onPress={(next) => void send({ plan: planOf(next) })}
            onLater={later}
          />
        )
      )}
    </PageShell>
  );
}
