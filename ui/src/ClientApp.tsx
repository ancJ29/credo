import { ErrorBoundary } from './frame/ErrorBoundary';
import { NewVersion } from './components/organisms/NewVersion';
import { useDialogOpen, useFormOpen } from './newVersion';
import {
  clientCodeSchema,
  companyOfAddress,
  companyOwnAddress,
  type ConfigDoc,
  type Language,
  normaliseClientCode,
  SIGN_UP_WAITING,
  type OptionsReply,
  manifestAddress,
  parseQr,
  parseSignUpKeyFragment,
  settingsShownOf,
  type SessionReply,
  type UserView,
} from '@credo/shared';
import { QueryClientProvider, replaceEqualDeep, useQueryClient } from '@tanstack/react-query';
import {
  Fragment,
  type ReactElement,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useRoutes,
} from 'react-router';
import { AddRecordPage } from './pages/client/AddRecordPage';
import { type Api, ApiError } from './api';
import { Boot } from './frame/Boot';
import { CompanyHead } from './frame/CompanyHead';
import { smallIcon } from './icons';
import { type Brand, BEFORE_CONFIG, CREDO_BRAND } from './brand';
import { drawnLogos } from './logoSet';
import { localToday } from './day';
import type { DeviceStore } from './device';
import { DeliveriesPage } from './pages/client/DeliveriesPage';
import { DriverDayPage } from './pages/client/DriverDayPage';
import { DeliveryPage } from './pages/client/DeliveryPage';
import { MyDeliveriesPage } from './pages/client/MyDeliveriesPage';
import { MyDeliveryPage } from './pages/client/MyDeliveryPage';
import { PCViewOnly } from './frame/PCViewOnly';
import { ImportPage } from './pages/client/ImportPage';
import { ListImportPage } from './pages/client/ListImportPage';
import { ListPage } from './pages/client/ListPage';
import { type PageProps } from './page';
import { makeQueryClient, withStaleMarks } from './queries';
import {
  clearCopies,
  copyPersisters,
  endCopies,
  type KeyValue,
  persistCopies,
  useCopiesAsk,
} from './copies';
import { shrinkToProof } from './photo';
import { PersonPage } from './pages/client/PersonPage';
import { RecordPage } from './pages/client/RecordPage';
import { type Look, Providers } from './frame/Providers';
import { LISTS, type ListKind } from './listSheet';
import { answers, KINDS, type Page, homeOf, pagesOf, CLIENT_ROUTES, type RouteId } from './nav';
import { MorePage } from './pages/MorePage';
import { Notice } from './pages/client/Notice';
import { NewOrderPage, OrderPage } from './pages/client/OrderPage';
import { OrdersPage } from './pages/client/OrdersPage';
import { OwnPasskeyPage } from './pages/client/OwnPasskeyPage';
import { OwnPasskeysPage } from './pages/client/OwnPasskeysPage';
import { OwnPasswordPage } from './pages/client/OwnPasswordPage';
import { QrLanding } from './pages/client/QrLanding';
import { RefusedSignUp } from './pages/client/RefusedSignUp';
import { SettingsPage } from './pages/client/SettingsPage';
import { Shell } from './frame/Shell';
import { StaffAddPage, StaffListPage } from './pages/client/StaffListPage';
import { SignIn } from './pages/SignIn';
import { PasskeyNotGiven, type Passkeys } from './passkeys';
import { UnknownClient } from './pages/client/UnknownClient';
import { WaitingClient } from './pages/client/WaitingClient';

type Props = {
  api: Api;
  device: DeviceStore;
  /** The device's passkeys: the browser's, or the fake that answers as one would. */
  passkeys: Passkeys;
  /** Tests switch Mantine's transitions off. */
  test?: boolean;
  /** The web address's name, when the page gives it: a company's address wins over a link and the device. */
  address?: string;
  /** Where the app is drawn inside another page's window: its colour scheme and root element. */
  look?: Look;
  /** The office's day now; the data set's on the fake, the browser's own otherwise. */
  today?: () => string;
  /** Makes a delivery's photo small enough to send; the browser's own by default. */
  shrink?: (file: File) => Promise<string>;
  /** Where the staff copy is kept between visits: the browser's IndexedDB in the real build. Given
   * none, as the fake, the walks page and every test draw the app, the copy stays in memory. */
  copyStore?: KeyValue;
  /** The commit the app's own files were built from: where the back end's build in the minute's answer is another, the page may be behind. */
  build?: string;
  /** Whether the site serves another page than this one open, given by the page that is the app's own; given none (the fake, the walks and tests), no offer is made. */
  pageIsOld?: () => Promise<boolean>;
};

/** The refusal of a save by a page that is behind: its bar, but not over a dialog, which says it in its own line. */
function Refusal() {
  const dialog = useDialogOpen();
  return dialog ? null : <NewVersion state="refused" onReload={() => window.location.reload()} />;
}

/** The offer of a newer page, drawn while no form is open: it is watched as the page changes, so a form opened hides it and closed shows it again. */
function Offer() {
  const open = useFormOpen();
  return open ? null : <NewVersion state="offer" onReload={() => window.location.reload()} />;
}

/** An import's place in the PC-only layout (the staff's, and a list kind's): below a PC's width its title, its note and the way back to its list. */
function ImportPcOnly({ kind }: { kind: ListKind | null }) {
  const { t } = useTranslation();
  return (
    <PCViewOnly
      title={kind ? t(`lists.${kind}.importTitle`) : t('import.title')}
      note={t('import.pcOnly')}
      back={{
        href: kind ? `/${kind}` : '/staff',
        children: kind ? t(`lists.${kind}.back`) : t('staff.back'),
      }}
    />
  );
}

/** The page of each of a kind's routes (`verb:kind`), made by `page`. */
const byKind = <Verb extends 'new' | 'record' | 'import'>(
  verb: Verb,
  page: (kind: ListKind) => ReactElement,
) =>
  Object.fromEntries(KINDS.map((kind) => [`${verb}:${kind}`, page(kind)])) as Record<
    `${Verb}:${ListKind}`,
    ReactElement
  >;

/** A page whose address names a record starts fresh when the address goes to another record of the same kind: the
 * route's element is the same one, so its typed form, outcome and dialogs would otherwise stand over the other record.
 * Keyed by the route's own required params (read from its pattern, never a second list); an optional param
 * (`/settings/:group?`), the query, the hash and a page's tabs are not in the key. */
function ByRecord({ pattern, children }: { pattern: string; children: ReactElement }) {
  const params = useParams();
  const named = [...pattern.matchAll(/:(\w+)(\?)?/g)].filter((one) => !one[2]).map((one) => one[1]);
  return <Fragment key={named.map((name) => params[name]).join('/')}>{children}</Fragment>;
}

/** The signed-in person's routes, drawn from the route table: a route opens its page only when its guard answers yes for
 * the person, else the 403 notice, drawn here and nowhere else. A person whose menu lists nothing has only their own pages. */
function ClientRoutes({
  user,
  first,
  elements,
}: {
  user: UserView;
  first: Page | undefined;
  elements: Record<RouteId, ReactElement>;
}) {
  const routes = (
    first ? CLIENT_ROUTES : CLIENT_ROUTES.filter((route) => route.guard.kind === 'own')
  ).map((route) => {
    const page = {
      path: route.path,
      element: answers(user, route.guard) ? (
        <ByRecord pattern={route.path}>{elements[route.id]}</ByRecord>
      ) : (
        <Notice kind="forbidden" />
      ),
    };
    if (!route.pcOnly) return page;
    const kind = KINDS.find((one) => route.id === `import:${one}`) ?? null;
    return { element: <ImportPcOnly kind={kind} />, children: [page] };
  });
  return useRoutes([
    ...routes,
    {
      path: '*',
      element: first ? <Navigate to={first.path} replace /> : <Notice kind="nothing" />,
    },
  ]);
}

/** The one ask that keeps the copies current, for as long as someone is signed in, whatever page is open. */
function CopiesAsk({
  page,
  onUser,
  onBuild,
}: {
  page: PageProps;
  onUser: (user: UserView) => void;
  onBuild: (build: string) => void;
}) {
  useCopiesAsk(page, onUser, onBuild);
  return null;
}

/** How long the door keeps the options it asked for a passkey sign-in: a challenge lives five
 * minutes at the BFF, so options older than four are asked again inside the press. */
const OPTIONS_LIFE = 4 * 60_000;

/** The options a passkey sign-in starts from, with the time they were asked; null where the company
 * has passkeys off (a 404) or the service did not answer, and the door keeps today's shape. */
type Asked = { reply: OptionsReply; at: number };
const askOptions = (api: Api): Promise<Asked | null> =>
  api.passkeyOptions().then(
    (reply) => (reply ? { reply, at: Date.now() } : null),
    () => null,
  );

/** The scan page and the QR reader it loads are fetched only when someone opens the page. */
const QrScanPage = lazy(() =>
  import('./pages/client/QrScanPage').then((m) => ({ default: m.QrScanPage })),
);

const SIGNED_OUT = 401;
/** How often a waiting company's page asks whether it has opened, while it is in view. */
const WAITING_ASK_MS = 20_000;
const NOT_FOUND = 404;

/** The language a device shows once the settings are known: its user's choice, while the company
 * still offers it, else the company's default. */
const languageShown = (config: ConfigDoc['config'], chosen: Language | null) =>
  chosen && config.languages.includes(chosen) ? chosen : config.defaultLanguage;

/** The code the address names, lowered and trimmed; null when the address names none. */
const linkedCode = (search: string) => {
  const raw = new URLSearchParams(search).get('client-code');
  return raw === null ? null : normaliseClientCode(raw);
};

/** The company's settings, then who is signed in. `unknown` when the address names no code, a
 * malformed one, or a client the BFF does not know; `unavailable` when the service cannot say. A
 * stored handle the BFF refuses is dropped, and the copies its session kept with it; any other failure is
 * not a sign-out. With no handle at all the session went with its tab (a sign-in not remembered), and the
 * copies it kept go too, before anything is asked. */
async function boot(
  api: Api,
  device: DeviceStore,
  linked: string | null,
  copyStore: KeyValue | undefined,
) {
  if (!device.authId()) void clearCopies(copyStore);
  const named = clientCodeSchema.safeParse(linked ?? device.clientCode());
  if (!named.success) return { kind: 'unknown' } as const;
  // The device belongs to the client its latest link named.
  if (linked !== null) device.setClientCode(named.data);
  try {
    const doc = await api.getConfig();
    let user: UserView | null = null;
    if (device.authId()) {
      try {
        user = (await api.me()).user;
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== SIGNED_OUT) throw error;
        device.clearAuthId();
        void clearCopies(copyStore);
      }
    }
    return { kind: 'ready', doc, user } as const;
  } catch (error) {
    if (error instanceof ApiError && error.status === NOT_FOUND) {
      return { kind: error.detail === SIGN_UP_WAITING ? 'waiting' : 'unknown' } as const;
    }
    return { kind: 'unavailable' } as const;
  }
}

type Found = Awaited<ReturnType<typeof boot>>;

/**
 * The client's app: the company's settings, then who is signed in, then the page. The settings come before
 * sign-in so the sign-in already wears the company's name and colour. Only the BFF's 401 signs
 * anyone out; any other failure says the service is unavailable and offers a retry. An address
 * that names no company we know shows one screen in credo's colour and nothing of any client's.
 */
export function ClientApp(props: Props) {
  const [client] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={client}>
      <ClientAppBody {...props} />
    </QueryClientProvider>
  );
}

function ClientAppBody({
  api,
  device,
  passkeys,
  test,
  address,
  look,
  today = localToday,
  shrink = shrinkToProof,
  copyStore,
  build,
  pageIsOld,
}: Props) {
  /** The site serves another page than this one: the offer waits for no form to be open. */
  const [offered, setOffered] = useState(false);
  /** A save was turned away because this page is behind the back end's forms. */
  const [behind, setBehind] = useState(false);
  const asking = useRef(false);
  /** The back end's build, as the minute's answer says it: where it is not the page's own, the site is asked once for its page, and again the next minute while it names the same one. */
  const noteBuild = (served: string) => {
    if (offered || asking.current || !pageIsOld || served === build) return;
    asking.current = true;
    void pageIsOld()
      .then((another) => {
        if (another) setOffered(true);
      })
      .finally(() => {
        asking.current = false;
      });
  };
  const [phase, setPhase] = useState<'loading' | 'unavailable' | 'unknown' | 'waiting' | 'refused'>(
    'loading',
  );
  const [doc, setDoc] = useState<ConfigDoc | null>(null);
  const [user, setUser] = useState<UserView | null>(null);
  const [chosen, setChosen] = useState<Language | null>(() => device.language());
  const [shown] = useState<Language | null>(() => device.shownLanguage());
  const [signIn, setSignIn] = useState<
    'idle' | 'busy' | 'refused' | 'wait' | 'passkeyBusy' | 'notGiven' | 'passkeyRefused'
  >('idle');
  /** What the door's passkey button signs in with: asked as the door opens, kept with its time. */
  const [asked, setAsked] = useState<Asked | null>(null);
  const [waitSeconds, setWaitSeconds] = useState(0);
  /** The four sign-in methods the operator has on, asked as the door opens; the door draws only
   * what they say. Null until answered or when the answer fails: the door as it was, the form, QR
   * off, the passkey by its options. */
  const [methods, setMethods] = useState<{
    code: boolean;
    email: boolean;
    qr: boolean;
    passkey: boolean;
    ownerPhone?: boolean;
  } | null>(null);
  /** What the address named when the app opened; the sign-in's own navigation does not change it. */
  const { search, hash, pathname } = useLocation();
  const [linked] = useState(
    () => (address === undefined ? null : companyOfAddress(address)) ?? linkedCode(search),
  );
  /** The key a sign-up carried here after `#`, from the page of another address: it is kept on this phone
   * for this company at once, and the address is then cleared of it, so it is never in a history or a
   * shared link. */
  const [carried] = useState(() => {
    const secret = parseSignUpKeyFragment(hash);
    const company = clientCodeSchema.safeParse(linked ?? device.clientCode());
    if (secret !== null && company.success) device.setSignUpKey(company.data, secret);
    return secret !== null && company.success;
  });
  /** The QR code the address carried when the app opened: it signs this device in once the
   * settings are known, and the address is then cleared of it. */
  const [qr] = useState(() => parseQr(new URLSearchParams(search).get('qr')));
  const [qrStatus, setQrStatus] = useState<'waiting' | 'refused' | 'done'>(qr ? 'waiting' : 'done');
  const qrAsked = useRef(false);
  /** The invitation the address carried when the app opened. Opening the page spends nothing (a chat app
   * fetches a link to draw its preview): only the press of its button signs in. A link that does not
   * read is a refused one. */
  const [invitation] = useState(() => {
    const raw = new URLSearchParams(search).get('invite');
    return raw === null ? null : { read: parseQr(raw) };
  });
  const [inviteStatus, setInviteStatus] = useState<'ask' | 'busy' | 'refused' | 'done'>(
    invitation === null ? 'done' : invitation.read === null ? 'refused' : 'ask',
  );
  /** The card's "Remember me" as it stood when "Use a QR code" was pressed. */
  const [scanRemember, setScanRemember] = useState(true);
  const navigate = useNavigate();
  useEffect(() => {
    if (carried) void navigate({ pathname, search }, { replace: true });
    // Once, as the app opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [attempt, setAttempt] = useState(0);
  /** The company the address or the device names, for the head's link to its phone-app description. */
  const named = clientCodeSchema.safeParse(linked ?? device.clientCode());
  const code = named.success ? named.data : null;
  const manifest = code === null ? null : manifestAddress(code);
  /** The session this device holds; two people of one name hold two. */
  const handle = device.authId();
  /** What the pages read is held in one cache for this company and this session, and is dropped when
   * either changes, at sign-out and at a 401: nothing one person read is drawn for another, a second
   * person of the same name included. */
  const owner = `${code}/${handle ?? ''}`;
  const queries = useQueryClient();
  const [held, setHeld] = useState(owner);
  if (held !== owner) {
    setHeld(owner);
    queries.clear();
  }
  // The staff query is kept in the browser for this company and this session; the client is the
  // one above every phase, so only its persister follows the person. Set while drawing, since the
  // page's own query starts before any effect of this component runs.
  const persister = useMemo(() => {
    void owner;
    return copyStore && handle ? copyPersisters(copyStore, String(code), handle) : null;
  }, [owner, copyStore, code, handle]);
  if (persister) persistCopies(queries, persister);
  const pageApi = useMemo(() => withStaleMarks(api, queries), [api, queries]);

  // Once at boot: a kept narrowing never read again would stay in the browser for good.
  useEffect(() => device.sweepLists(), [device]);

  /** What the settings read found, taken in: the company open, or the screen of the address. An address
   * that is unknown to the phone that made its sign-up is the refusal of it. */
  const settle = useCallback(
    (found: Found) => {
      if (found.kind !== 'ready') {
        const own = code !== null && device.signUpKey(code) !== null;
        return setPhase(found.kind === 'unknown' && own ? 'refused' : found.kind);
      }
      // Kept, so the next boot speaks this language while the settings load, or fail to.
      device.setShownLanguage(languageShown(found.doc.config, device.language()));
      setDoc(found.doc);
      setUser(found.user);
    },
    [device, code],
  );

  /** The settings read once more where it said the address is unknown: one such answer is not believed
   * (an approval between the server's two reads looks the same for a moment), two in a row are. */
  const confirmed = useCallback(
    async (found: Found) => {
      if (found.kind !== 'unknown') return found;
      const again = await boot(api, device, linked, copyStore);
      return again.kind === 'unknown' ? found : again;
    },
    [api, device, linked, copyStore],
  );

  useEffect(() => {
    void boot(api, device, linked, copyStore)
      // The phone that made the sign-up asks twice before it believes its company is unknown.
      .then((found) =>
        code !== null && device.signUpKey(code) !== null ? confirmed(found) : found,
      )
      .then(settle);
    // A retry runs the boot again; nothing else does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, device, linked, copyStore, attempt]);

  // A company that waits is asked again every 20 seconds while the page is in view, and at once when
  // she comes back to it; a failed ask changes nothing on the screen. Hidden, nothing is asked.
  useEffect(() => {
    if (phase !== 'waiting' || doc) return;
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      void boot(api, device, linked, copyStore)
        .then(confirmed)
        .then((found) => {
          if (found.kind !== 'waiting' && found.kind !== 'unavailable') settle(found);
        });
    };
    const timer = setInterval(ask, WAITING_ASK_MS);
    document.addEventListener('visibilitychange', ask);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', ask);
    };
  }, [phase, doc, api, device, linked, copyStore, confirmed, settle]);

  /** A session the service gave: kept on the device (for good where `remember`), the copies of the last person emptied, the person set. */
  const enter = useCallback(
    (session: SessionReply, remember: boolean) => {
      device.setAuthId(session.authId, remember);
      void clearCopies(copyStore);
      setUser(session.user);
    },
    [device, copyStore],
  );
  /** The service did not answer: the door says so, and a retry asks again. */
  const unavailable = useCallback(() => {
    setDoc(null);
    setPhase('unavailable');
  }, []);

  /** A session a QR code gave: the code is spent so the address is cleared of it, and the first
   * page opens. The camera link's boot keeps it on the device, as a phone's code is its own; the scan
   * page keeps it there only where the card's "Remember me" was ticked. */
  const enterByQr = useCallback(
    (session: SessionReply, remember = true) => {
      enter(session, remember);
      void navigate('/', { replace: true });
    },
    [enter, navigate],
  );

  useEffect(() => {
    if (!doc || !qr || qrAsked.current) return;
    qrAsked.current = true;
    void api.signInQr(qr.id, qr.secret).then(
      (session) => {
        setQrStatus('done');
        enterByQr(session);
      },
      (error: unknown) => {
        if (error instanceof ApiError && error.status === SIGNED_OUT) return setQrStatus('refused');
        // Not a refusal of the code: the service is unavailable, and a retry asks again.
        qrAsked.current = false;
        unavailable();
      },
    );
  }, [api, device, doc, qr, enterByQr, unavailable]);

  /** The press of an invitation's button: the person signs in, and the other sign-ins of theirs end. */
  const enterByInvite = () => {
    // The button is drawn only for a link that read.
    const read = invitation!.read!;
    setInviteStatus('busy');
    void api.signInQr(read.id, read.secret).then(
      (session) => {
        setInviteStatus('done');
        enterByQr(session);
      },
      (error: unknown) => {
        if (error instanceof ApiError && error.status === SIGNED_OUT) {
          return setInviteStatus('refused');
        }
        // Not a refusal of the link: the service is unavailable, and a retry shows the page again.
        setInviteStatus('ask');
        unavailable();
      },
    );
  };

  // A phone already signed in goes straight to the app and spends nothing: the same message keeps opening it.
  if (user && inviteStatus !== 'done') setInviteStatus('done');
  const addressHoldsInvite = useRef(invitation !== null);
  useEffect(() => {
    if (!user || !addressHoldsInvite.current) return;
    addressHoldsInvite.current = false;
    void navigate('/', { replace: true });
  }, [user, navigate]);

  /** The secret a sign-up left on this phone for this company, while there is no sign-in: once the
   * company is open it is traded, once, for the owner's sign-in, and the phone enters by itself. */
  const secret = code !== null && !user ? device.signUpKey(code) : null;
  const keyAsked = useRef(false);
  const [, spent] = useState(0);
  useEffect(() => {
    if (!doc || code === null || secret === null || keyAsked.current) return;
    keyAsked.current = true;
    void api.tradeSignUpKey(secret).then(
      (session) => {
        device.clearSignUpKey(code);
        enterByQr(session);
      },
      (error: unknown) => {
        if (error instanceof ApiError && error.status === SIGNED_OUT) {
          // Not good any more (spent, past its days, or the password changed): the ordinary door.
          device.clearSignUpKey(code);
          return spent((n) => n + 1);
        }
        // Not a refusal of the key: the service is unavailable, and a retry trades again.
        keyAsked.current = false;
        unavailable();
      },
    );
  }, [api, device, doc, code, secret, enterByQr, unavailable]);

  useEffect(() => {
    if (!doc || user) return;
    void askOptions(api).then(setAsked);
    void api.signInMethods().then(setMethods, () => setMethods(null));
  }, [api, doc, user]);

  const retry = () => {
    // A sign-in that failed on the service left its status busy: the form it returns to is idle.
    setSignIn('idle');
    setDoc(null);
    setPhase('loading');
    setAttempt((n) => n + 1);
  };

  if (!doc) {
    return (
      <Providers
        colour={BEFORE_CONFIG.colour}
        language={chosen ?? shown ?? BEFORE_CONFIG.language}
        test={test}
        {...look}
      >
        <CompanyHead manifest={phase === 'loading' ? manifest : null} />
        <title>{CREDO_BRAND.name}</title>
        {phase === 'unknown' ? (
          <UnknownClient />
        ) : phase === 'waiting' ? (
          <WaitingClient
            address={
              code !== null && secret !== null
                ? companyOwnAddress(window.location.origin, code)
                : undefined
            }
          />
        ) : phase === 'refused' ? (
          <RefusedSignUp
            onAgain={() => {
              device.clearSignUpKey(String(code));
              void navigate('/sign-up');
            }}
          />
        ) : (
          <Boot status={phase} onRetry={retry} />
        )}
      </Providers>
    );
  }

  const { config, pictures } = doc;
  const staffSetupShown = settingsShownOf(doc.shown).staff;
  /** What every screen draws of the company: the settings, with its pictures as addresses. */
  const brand: Brand = {
    ...config,
    logo: pictures.logo?.address ?? null,
    logoOnColour: pictures['logo-on-colour']?.address ?? null,
    tabIcon: pictures['tab-icon']?.address ?? null,
    appIcon: pictures['app-icon'] ? smallIcon(pictures['app-icon'].address) : null,
    drawn: drawnLogos(config.name, config.colour, code ?? ''),
  };
  // A language the company stopped offering gives way to its default.
  const language = languageShown(config, chosen);
  const signedOut = () => {
    // No copy of the staff stays in the browser past a sign-out, or comes before a sign-in.
    endCopies(queries);
    void clearCopies(copyStore);
    queries.clear();
    device.forgetLists(user?.name);
    device.clearAuthId();
    setUser(null);
  };

  async function submit(name: string, password: string, remember: boolean) {
    setSignIn('busy');
    try {
      const session = await api.signIn(name, password);
      setSignIn('idle');
      enter(session, remember);
    } catch (error) {
      if (error instanceof ApiError && error.status === SIGNED_OUT) setSignIn('refused');
      else if (error instanceof ApiError && error.waitSeconds !== null) {
        setWaitSeconds(error.waitSeconds);
        setSignIn('wait');
      } else unavailable();
    }
  }

  /** One ceremony a press, on the options the door holds; options past their life are asked again
   * inside the press. Only the device's "not given" and the BFF's 401 are told apart from the
   * service failing, which never reads as "no passkey". */
  async function pressPasskey(held: Asked, remember: boolean) {
    setSignIn('passkeyBusy');
    let current: Asked | null = held;
    if (Date.now() - held.at > OPTIONS_LIFE) {
      current = await askOptions(api);
      setAsked(current);
      if (!current) return setSignIn('idle');
    }
    try {
      const response = await passkeys.authenticate(current.reply.options);
      const session = await api.passkeySignIn({ token: current.reply.token, response });
      setSignIn('idle');
      enter(session, remember);
    } catch (error) {
      if (error instanceof PasskeyNotGiven) setSignIn('notGiven');
      else if (error instanceof ApiError && error.status === SIGNED_OUT) {
        // The challenge may be spent: the next press has fresh options.
        setSignIn('passkeyRefused');
        void askOptions(api).then(setAsked);
      } else unavailable();
    }
  }

  /** A 403 says what this person may do changed: who they are is read again, and the menu and
   * the page are drawn from it. */
  async function readAgain() {
    try {
      setUser((await api.me()).user);
    } catch (error) {
      if (error instanceof ApiError && error.status === SIGNED_OUT) signedOut();
    }
  }

  /** Who the copies' ask says this person is now: the menu and the page are drawn from it where it differs.
   * An answer that ends after the person signed out, or was read again, is left: it speaks of `asked`. */
  const told = (asked: UserView) => (now: UserView) =>
    setUser((held) => (held === asked ? replaceEqualDeep(held, now) : held));

  function signOut() {
    // The device is signed out whether or not the service hears, so it is signed out first and the call
    // goes after (it already holds the handle): a dead network never holds the person at the door.
    void api.signOut().catch(() => undefined);
    signedOut();
  }

  /** The session that replaces the one held, when one's own password changed: the copies the ended one kept go. */
  const replaced = (session: SessionReply) => {
    device.setAuthId(session.authId, device.remembered());
    void clearCopies(copyStore);
    setUser(session.user);
  };

  const first = user ? homeOf(user) : undefined;
  const pageFor = (who: UserView): PageProps => ({
    api: pageApi,
    user: who,
    onSignedOut: signedOut,
    onForbidden: () => void readAgain(),
    onBehind: () => setBehind(true),
    staffSetupShown,
    company: config.name,
    today,
    shrink,
    lists: device.listKeep(who.name),
    columnWidths: device.columnWidths,
  });

  /** Each route's page, bound by its id in one record tsc holds whole: a route without a page, or a page without a
   * route, does not compile. Who may open it is the route table's (`nav.ts`), asked once in `ClientRoutes`. */
  const elementsOf = (who: UserView): Record<RouteId, ReactElement> => {
    const props = pageFor(who);
    return {
      password: <OwnPasswordPage {...props} onSession={replaced} />,
      passkey: <OwnPasskeyPage {...props} passkeys={passkeys} />,
      passkeys: <OwnPasskeysPage {...props} onSession={replaced} />,
      more: <MorePage home={first?.path ?? '/'} />,
      'my-deliveries': <MyDeliveriesPage {...props} />,
      'my-delivery': <MyDeliveryPage {...props} />,
      orders: <OrdersPage {...props} />,
      'order-new': <NewOrderPage {...props} />,
      order: <OrderPage {...props} />,
      deliveries: <DeliveriesPage {...props} />,
      'driver-day': <DriverDayPage {...props} />,
      delivery: <DeliveryPage {...props} />,
      settings: (
        <SettingsPage
          api={api}
          doc={doc}
          onDoc={setDoc}
          onSignedOut={signedOut}
          onForbidden={() => void readAgain()}
          apart={props}
        />
      ),
      staff: <StaffListPage {...props} />,
      'staff-new': <StaffAddPage {...props} />,
      'staff-import': <ImportPage {...props} />,
      person: <PersonPage {...props} />,
      customers: <ListPage kind="customers" {...props} />,
      products: <ListPage kind="products" {...props} />,
      ...byKind('new', (kind) =>
        LISTS[kind].asStaff ? (
          <ListPage kind={kind} adding {...props} />
        ) : (
          <AddRecordPage {...props} />
        ),
      ),
      ...byKind('record', (kind) => <RecordPage kind={kind} {...props} />),
      ...byKind('import', (kind) => <ListImportPage kind={kind} {...props} />),
    };
  };

  const inviting = qr === null && invitation !== null && inviteStatus !== 'done';
  const landing =
    !user &&
    ((qr !== null && qrStatus !== 'done') ||
      (invitation !== null && inviteStatus !== 'done') ||
      secret !== null);
  const chooseLanguage = (next: Language) => {
    device.setLanguage(next);
    setChosen(next);
  };

  return (
    <Providers colour={config.colour} language={language} test={test} {...look}>
      <CompanyHead
        manifest={manifest}
        company={
          brand.tabIcon
            ? {
                tabIcon: brand.tabIcon,
                appIcon: brand.appIcon!,
                colour: config.colour,
                whiteHeader: config.whiteHeader,
              }
            : undefined
        }
      />
      <title>{config.name}</title>
      {landing ? (
        <QrLanding
          brand={brand}
          kind={inviting ? 'invite' : 'qr'}
          status={
            inviting
              ? // the page is drawn only while the invitation is not done
                inviteStatus
              : qr !== null && qrStatus === 'refused'
                ? 'refused'
                : 'busy'
          }
          languages={config.languages}
          onLanguage={chooseLanguage}
          onEnter={enterByInvite}
          onPassword={() => {
            setQrStatus('done');
            setInviteStatus('done');
            void navigate('/', { replace: true });
          }}
        />
      ) : user ? (
        <ErrorBoundary reloadOnly>
          {behind && <Refusal />}
          <CopiesAsk page={pageFor(user)} onUser={told(user)} onBuild={noteBuild} />
          <Shell
            brand={brand}
            look={config}
            user={user.name}
            pages={pagesOf(user)}
            passwordPath="/password"
            passkeyPath="/passkeys"
            shown={device.menuShown()}
            onShown={device.setMenuShown}
            languages={config.languages}
            onLanguage={chooseLanguage}
            onSignOut={signOut}
            build={build}
          >
            {offered && !behind && <Offer />}
            <ErrorBoundary>
              <ClientRoutes user={user} first={first} elements={elementsOf(user)} />
            </ErrorBoundary>
          </Shell>
        </ErrorBoundary>
      ) : (
        <ErrorBoundary>
          <Routes>
            <Route
              path="/login/qr"
              element={
                <Suspense fallback={null}>
                  <QrScanPage
                    brand={brand}
                    api={api}
                    onSession={(session) => enterByQr(session, scanRemember)}
                    languages={config.languages}
                    onLanguage={chooseLanguage}
                  />
                </Suspense>
              }
            />
            <Route
              path="*"
              element={
                <SignIn
                  brand={brand}
                  status={signIn}
                  waitSeconds={waitSeconds}
                  languages={config.languages}
                  onLanguage={chooseLanguage}
                  onSubmit={(n, p, r) => void submit(n, p, r)}
                  password={methods ? methods.code || methods.email : true}
                  ownerHint={methods?.ownerPhone ?? false}
                  onPasskey={
                    asked && (methods?.passkey ?? true)
                      ? (remember) => void pressPasskey(asked, remember)
                      : undefined
                  }
                  onQr={
                    methods?.qr
                      ? (remember) => {
                          setScanRemember(remember);
                          void navigate('/login/qr');
                        }
                      : undefined
                  }
                />
              }
            />
          </Routes>
        </ErrorBoundary>
      )}
    </Providers>
  );
}
