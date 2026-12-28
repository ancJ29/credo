import { ErrorBoundary } from './frame/ErrorBoundary';
import { JOIN_PATH, type Language, LANGUAGES } from '@credo/shared';
import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { AddClientPage } from './pages/operator/AddClientPage';
import { type Api, ApiError, type Hop, hopOf } from './api';
import { Boot } from './frame/Boot';
import { BEFORE_CONFIG } from './brand';
import { ClientsPage } from './pages/operator/ClientsPage';
import type { CompanyGroupId } from './companyGroups';
import { COMPANY_PAGES } from './companySections';
import { CompanyPage } from './pages/operator/CompanyPage';
import { DeleteClientPage } from './pages/operator/DeleteClientPage';
import { MoveClientPage } from './pages/operator/MoveClientPage';
import type { DeviceStore } from './device';
import { JoinPage } from './pages/operator/JoinPage';
import { MorePage } from './pages/MorePage';
import { OperatorPage } from './frame/OperatorPage';
import { OPERATOR_PAGES, SOON_PAGES } from './operatorNav';
import { AddOperatorPage } from './pages/operator/AddOperatorPage';
import { OperatorSignIn } from './pages/operator/OperatorSignIn';
import type { Passkeys } from './passkeys';
import { OperatorsPage } from './pages/operator/OperatorsPage';
import { PasskeysPage } from './pages/operator/PasskeysPage';
import { Providers } from './frame/Providers';
import { makeQueryClient, withStaleMarks } from './queries';
import { RootPasswordPage } from './pages/operator/RootPasswordPage';
import { SettingsShownPage } from './pages/operator/SettingsShownPage';
import { SignInMethodsPage } from './pages/operator/SignInMethodsPage';
import { ClientSettingsPage } from './pages/operator/ClientSettingsPage';
import { ClientDocumentSetupPage } from './pages/operator/ClientDocumentSetupPage';
import { ClientListSetupPage } from './pages/operator/ClientListSetupPage';
import { ClientStaffSetupPage } from './pages/operator/ClientStaffSetupPage';
import { SettingsFilePage } from './pages/operator/SettingsFilePage';
import { ClientFlowPage } from './pages/operator/ClientFlowPage';
import { StaffSwitchesPage } from './pages/operator/StaffSwitchesPage';
import { Offer } from './parts/Offer';
import type { OutsideAddresses } from './outsideLinks';
import { useServedAnother } from './newVersion';
import { ServicesPage } from './pages/operator/ServicesPage';
import { SessionEnded } from './parts/SessionEnded';
import { signInWithPasskey } from './signInWithPasskey';
import { deviceMaps } from './maps';
import type { Maps } from './page';
import { SoonPage } from './pages/operator/SoonPage';

type Props = {
  api: Api;
  device: DeviceStore;
  passkeys: Passkeys;
  /** The commit the app's own files were built from: the Services page compares it with the others. */
  build: string;
  /** This device's map; the browser's own by default. */
  maps?: Maps;
  /** Tests switch Mantine's transitions off. */
  test?: boolean;
  /** Whether the site serves another page than this one open (`siteServesAnother`), given by the page that is the app's own; given none (the fake, tests), no offer is made. */
  pageIsOld?: () => Promise<boolean>;
  /** The addresses of the walks page and the docs site, linked in the user's menu and in More. */
  outside?: OutsideAddresses;
};

const SIGNED_OUT = 401;

/**
 * The operator's app: a join link's page, or its own sign-in by passkey, then the dashboard (a menu
 * of five sections, the clients listed, a client added, one's own passkeys). It wears credo's name
 * and colour, asks no company's settings, and sends no client code. When the BFF's 401 says the
 * sign-in ended, the page stays and a prompt over it asks for the passkey again.
 */
export function OperatorApp(props: Props) {
  const { pathname } = useLocation();
  return pathname === JOIN_PATH ? <Joining {...props} /> : <Console {...props} />;
}

/** The join page, in credo's look and the device's language, outside the console's sign-in. */
function Joining({ api, device, passkeys, test }: Props) {
  const [chosen, setChosen] = useState<Language>(() => device.language() ?? BEFORE_CONFIG.language);
  const chooseLanguage = (next: Language) => {
    device.setLanguage(next);
    setChosen(next);
  };
  return (
    <Providers colour={BEFORE_CONFIG.colour} language={chosen} test={test}>
      <JoinPage
        api={api}
        device={device}
        passkeys={passkeys}
        languages={LANGUAGES}
        onLanguage={chooseLanguage}
      />
    </Providers>
  );
}

function Console(props: Props) {
  const [client] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={client}>
      <ConsoleBody {...props} />
    </QueryClientProvider>
  );
}

function ConsoleBody({
  api,
  device,
  passkeys,
  build,
  test,
  pageIsOld,
  outside,
  maps = deviceMaps,
}: Props) {
  const [phase, setPhase] = useState<'loading' | 'unavailable' | 'signedOut' | 'signedIn'>(() =>
    device.operatorAuthId() ? 'loading' : 'signedOut',
  );
  const [signIn, setSignIn] = useState<'idle' | 'busy' | 'notGiven' | 'refused'>('idle');
  /** Who is signed in, from the sign-in's answer or from `me`. */
  const [who, setWho] = useState({ id: '', name: '' });
  /** The sign-in ended under an open page: null, or how the last try to go on ended. */
  const [ended, setEnded] = useState<
    null | 'idle' | 'busy' | 'notGiven' | 'refused' | 'unavailable'
  >(null);
  /** Bumped when another operator signs in over the page: the console starts over, empty. */
  const [round, setRound] = useState(0);
  const [chosen, setChosen] = useState<Language>(() => device.language() ?? BEFORE_CONFIG.language);
  const [attempt, setAttempt] = useState(0);
  /** Which part of the service failed, when the console says it is unavailable. */
  const [hop, setHop] = useState<Hop | undefined>();
  /** The site serves another page than this one: offered only to a signed-in operator, asked when the page is shown again and every `ASK_EVERY_MS`. */
  const offered = useServedAnother(phase === 'signedIn' ? pageIsOld : undefined);
  /** What the pages read is held in one cache for the operator signed in and the console's round,
   * dropped when either changes, at sign-out and at a 401. */
  const owner = `${round}/${phase === 'signedIn' ? who.id : ''}`;
  const queries = useQueryClient();
  const [held, setHeld] = useState(owner);
  if (held !== owner) {
    setHeld(owner);
    queries.clear();
  }
  const pageApi = useMemo(() => withStaleMarks(api, queries), [api, queries]);

  useEffect(() => {
    if (!device.operatorAuthId()) return;
    api.operatorMe().then(
      (me) => {
        setWho(me.operator);
        setPhase('signedIn');
      },
      (error: unknown) => {
        if (error instanceof ApiError && error.status === SIGNED_OUT) {
          device.clearOperatorAuthId();
          setPhase('signedOut');
        } else {
          setHop(hopOf(error));
          setPhase('unavailable');
        }
      },
    );
  }, [api, device, attempt]);

  // The page stays under the prompt, so what it holds stays; another operator's sign-in changes the owner.
  const refused = () => setEnded('idle');

  const leave = () => {
    device.clearOperatorAuthId();
    setEnded(null);
    setPhase('signedOut');
  };

  async function submitSignIn() {
    setSignIn('busy');
    const result = await signInWithPasskey(api, passkeys);
    if (result.kind === 'in') {
      device.setOperatorAuthId(result.session.authId);
      setSignIn('idle');
      setWho(result.session.operator);
      setPhase('signedIn');
    } else if (result.kind === 'unavailable') {
      // The form comes back idle after "Try again", not still waiting on the touch.
      setSignIn('idle');
      setHop(result.hop);
      setPhase('unavailable');
    } else setSignIn(result.kind);
  }

  async function goOn() {
    setEnded('busy');
    const result = await signInWithPasskey(api, passkeys);
    if (result.kind !== 'in') return setEnded(result.kind);
    device.setOperatorAuthId(result.session.authId);
    // The same operator picks the task up where it was; another starts the console over.
    if (result.session.operator.id !== who.id) {
      setWho(result.session.operator);
      setRound((n) => n + 1);
    }
    setEnded(null);
  }

  function signOut() {
    // The device is signed out whether or not the service hears, so it is signed out first and the call
    // goes after (it already holds the handle): a dead network never holds the person at the door.
    void api.operatorSignOut().catch(() => undefined);
    leave();
  }

  const retry = () => {
    // Without a handle there is nothing to ask the service: a failed sign-in goes back to the form.
    setPhase(device.operatorAuthId() ? 'loading' : 'signedOut');
    setAttempt((n) => n + 1);
  };

  const chooseLanguage = (next: Language) => {
    device.setLanguage(next);
    setChosen(next);
  };

  /** The page of each group of a company's settings: a group with no page is a type error. */
  const groupPages: Record<CompanyGroupId, ReactNode> = {
    'settings-shown': <SettingsShownPage api={pageApi} onSignedOut={refused} />,
    branding: <ClientSettingsPage group="branding" api={pageApi} onSignedOut={refused} />,
    languages: <ClientSettingsPage group="languages" api={pageApi} onSignedOut={refused} />,
    'settings-file': <SettingsFilePage api={pageApi} onSignedOut={refused} />,
    flow: <ClientFlowPage api={pageApi} onSignedOut={refused} />,
    'order-setup': <ClientDocumentSetupPage kind="orders" api={pageApi} onSignedOut={refused} />,
    'delivery-setup': (
      <ClientDocumentSetupPage kind="deliveries" maps={maps} api={pageApi} onSignedOut={refused} />
    ),
    'sign-in-methods': <SignInMethodsPage api={pageApi} onSignedOut={refused} />,
    'root-password': <RootPasswordPage api={pageApi} passkeys={passkeys} onSignedOut={refused} />,
    'staff-setup': <ClientStaffSetupPage api={pageApi} onSignedOut={refused} />,
    staff: <StaffSwitchesPage api={pageApi} onSignedOut={refused} />,
    'customer-setup': <ClientListSetupPage list="customers" api={pageApi} onSignedOut={refused} />,
    'product-setup': <ClientListSetupPage list="products" api={pageApi} onSignedOut={refused} />,
    prices: <ClientSettingsPage group="prices" api={pageApi} onSignedOut={refused} />,
    stock: <ClientSettingsPage group="stock" api={pageApi} onSignedOut={refused} />,
    reconcile: <ClientSettingsPage group="reconcile" api={pageApi} onSignedOut={refused} />,
    move: <MoveClientPage api={pageApi} passkeys={passkeys} onSignedOut={refused} />,
    delete: <DeleteClientPage api={pageApi} passkeys={passkeys} onSignedOut={refused} />,
  };

  return (
    <Providers colour={BEFORE_CONFIG.colour} language={chosen} test={test}>
      {phase === 'loading' || phase === 'unavailable' ? (
        <Boot status={phase} hop={hop} onRetry={retry} />
      ) : phase === 'signedOut' ? (
        <OperatorSignIn
          status={signIn}
          languages={LANGUAGES}
          onLanguage={chooseLanguage}
          onSubmit={() => void submitSignIn()}
        />
      ) : (
        <ErrorBoundary reloadOnly>
          <OperatorPage
            name={who.name}
            shown={device.menuShown()}
            onShown={device.setMenuShown}
            onLanguage={chooseLanguage}
            onSignOut={() => void signOut()}
            build={build}
            outside={outside}
          >
            {offered && <Offer />}
            <ErrorBoundary>
              <Routes key={round}>
                <Route
                  path="/operator/clients"
                  element={
                    <ClientsPage
                      api={pageApi}
                      columnWidths={device.columnWidths}
                      onSignedOut={refused}
                    />
                  }
                />
                <Route
                  path="/operator/clients/new"
                  element={<AddClientPage api={pageApi} onSignedOut={refused} />}
                />
                <Route
                  path="/operator/clients/:code"
                  element={<CompanyPage api={pageApi} onSignedOut={refused} />}
                />
                {COMPANY_PAGES.map((id) => (
                  <Route key={id} path={`/operator/clients/:code/${id}`} element={groupPages[id]} />
                ))}
                <Route
                  path="/operator/operators"
                  element={
                    <OperatorsPage
                      api={pageApi}
                      columnWidths={device.columnWidths}
                      passkeys={passkeys}
                      onSignedOut={refused}
                    />
                  }
                />
                <Route
                  path="/operator/operators/new"
                  element={
                    <AddOperatorPage api={pageApi} passkeys={passkeys} onSignedOut={refused} />
                  }
                />
                <Route
                  path="/operator/passkeys"
                  element={
                    <PasskeysPage
                      api={pageApi}
                      columnWidths={device.columnWidths}
                      passkeys={passkeys}
                      onSignedOut={refused}
                    />
                  }
                />
                <Route
                  path="/operator/services"
                  element={<ServicesPage api={pageApi} build={build} onSignedOut={refused} />}
                />
                <Route path="/operator/more" element={<MorePage home={OPERATOR_PAGES[0].path} />} />
                {SOON_PAGES.map((page) => (
                  <Route key={page.id} path={page.path} element={<SoonPage label={page.label} />} />
                ))}
                <Route path="*" element={<Navigate to={OPERATOR_PAGES[0].path} replace />} />
              </Routes>
            </ErrorBoundary>
            {ended !== null && (
              <SessionEnded
                status={ended}
                onContinue={() => void goOn()}
                onSignOut={() => void signOut()}
              />
            )}
          </OperatorPage>
        </ErrorBoundary>
      )}
    </Providers>
  );
}
