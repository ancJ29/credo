import { type Language } from '@credo/shared';
import { Badge, Group, Stack, Text } from '@mantine/core';
import { IconRefresh } from '@tabler/icons-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, hopOf, type ServicesCheck } from '../../api';
import { timeOf } from '../../day';
import { refusal, type OperatorPageProps } from '../../page';
import { ICON_SIZES, TONES, TYPE } from '../../design-system/tokens';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ActionButton } from '../../components/atoms/ActionButton';
import { Panel } from '../../components/organisms/Panel';
import { PageShell } from '../../parts/PageShell';
import { PullMark } from '../../components/atoms/PullMark';
import { usePhone } from '../../usePhone';
import { usePull } from '../../usePull';

type Props = OperatorPageProps & {
  /** The commit this page's own files were built from. */
  build: string;
};

/** What the last check found: all three answered; the BFF answered and c-storage did not; or the
 * BFF did not answer, so c-storage cannot be seen. Null before the first check ends. */
type Found = { kind: 'ok'; check: ServicesCheck } | { kind: 'storage' } | { kind: 'bff' } | null;

const MINUTE = 60_000;

/** What a card says of a service that is not normal; one that answers says nothing, the banner above says all is well. */
const STATE = {
  silent: 'services.silent',
  unseen: 'services.unseen',
} as const;

const TONE = {
  silent: TONES.danger,
  unseen: TONES.info,
} as const;

const NAME = {
  app: 'services.app',
  bff: 'services.bff',
  storage: 'services.storage',
} as const;

/** For each build, whether it is the odd one out: with two against one, the one; with three
 * different, none can be called odd. */
function outOfStep(builds: string[]) {
  const count = (build: string) => builds.filter((other) => other === build).length;
  const most = Math.max(...builds.map(count));
  return builds.map((build) => count(build) < most);
}

/** The services status: whether the app's page, the BFF and c-storage answer, the build each runs
 * and whether it is one build. It asks on opening, each minute while the page is in view, at once
 * when it is shown again, and on "Check now" (a pull from the top on a phone); hidden, it asks nothing. */
export function ServicesPage({ api, build, onSignedOut }: Props) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const [found, setFound] = useState<Found>(null);
  const [busy, setBusy] = useState(false);
  const asking = useRef(false);
  const signedOut = useRef(onSignedOut);
  useEffect(() => {
    signedOut.current = onSignedOut;
  });

  /** One check, unless one is still out. */
  const check = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    setBusy(true);
    try {
      setFound({ kind: 'ok', check: await api.operatorServices() });
    } catch (error) {
      refusal(error, { onSignedOut: () => signedOut.current() });
      // A sign-in that ended is the prompt's to answer; the page keeps what it found.
      if (!(error instanceof ApiError && error.status === 401)) setFound({ kind: hopOf(error) });
    }
    asking.current = false;
    setBusy(false);
  }, [api]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = () => clearInterval(timer);
    const start = () => {
      stop();
      void check();
      timer = setInterval(() => void check(), MINUTE);
    };
    const onVisibility = () => (document.visibilityState === 'visible' ? start() : stop());
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [check]);

  // On a phone a pull from the top checks, and its mark stays until the check ends; from 768 the button does. A check that is not a pull (the page's own) draws no mark.
  const onPhone = usePhone();
  const [pulled, setPulled] = useState(false);
  const pulling = usePull(() => {
    setPulled(true);
    void check().finally(() => setPulled(false));
  }, onPhone);

  return (
    <PageShell
      title={t('nav.services')}
      level="list"
      actions={
        onPhone ? undefined : (
          <ActionButton
            meaning="other"
            busy={busy}
            icon={<IconRefresh size={ICON_SIZES.button} />}
            onClick={() => void check()}
          >
            {t('services.checkNow')}
          </ActionButton>
        )
      }
      status={found === null ? 'loading' : 'ready'}
    >
      <PullMark offset={pulling} checking={pulled} label={t('services.checkNow')} />
      {found !== null && <Report found={found} build={build} language={language} />}
    </PageShell>
  );
}

/** A build as the screens show it: a commit's first seven characters. The comparison reads the full values. */
const shortBuild = (build: string) => build.slice(0, 7);

/** What a check found, said: the verdict, each service with its state, build and time, and when. */
function Report({
  found,
  build,
  language,
}: {
  found: NonNullable<Found>;
  build: string;
  language: Language;
}) {
  const { t } = useTranslation();
  const ok = found.kind === 'ok' ? found.check : null;
  const builds = ok ? [build, ok.build, ok.storage.build] : [];
  const odd = ok ? outOfStep(builds) : [false, false, false];
  const oneBuild = new Set(builds).size === 1;
  const rows = [
    { id: 'app', state: 'answers', build, ms: null, odd: odd[0] },
    {
      id: 'bff',
      state: found.kind === 'bff' ? 'silent' : 'answers',
      build: ok?.build ?? '—',
      ms: ok?.bffMs ?? null,
      odd: odd[1],
    },
    {
      id: 'storage',
      state: found.kind === 'ok' ? 'answers' : found.kind === 'storage' ? 'silent' : 'unseen',
      build: ok?.storage.build ?? '—',
      ms: ok?.storage.ms ?? null,
      odd: odd[2],
    },
  ] as const;
  return (
    <>
      {ok ? (
        <FormMessage kind={oneBuild ? 'success' : 'warning'}>
          {t(oneBuild ? 'services.oneBuild' : 'services.twoBuilds')}
        </FormMessage>
      ) : (
        <FormMessage kind="error">
          {t(found.kind === 'storage' ? 'services.storageDown' : 'services.bffDown')}
        </FormMessage>
      )}
      <Stack gap="sm">
        {rows.map((row) => (
          <Panel key={row.id} label={t(NAME[row.id])}>
            <Group justify="space-between" align="flex-start" wrap="nowrap">
              <Text {...TYPE.bodyStrong}>{t(NAME[row.id])}</Text>
              {row.state !== 'answers' && (
                <Badge color={TONE[row.state]} variant="light">
                  {t(STATE[row.state])}
                </Badge>
              )}
            </Group>
            <Group gap="md">
              <Text size="sm">
                {t('services.build')}: <code>{shortBuild(row.build)}</code>
              </Text>
              {row.odd && (
                <Badge color={TONES.warning} variant="light">
                  {t('services.differs')}
                </Badge>
              )}
              {row.ms !== null && <Text size="sm">{t('services.time', { ms: row.ms })}</Text>}
            </Group>
          </Panel>
        ))}
      </Stack>
      {ok && (
        <Text {...TYPE.caption}>
          {t('services.checkedAt', { time: timeOf(ok.checkedAt, language) })}
        </Text>
      )}
    </>
  );
}
