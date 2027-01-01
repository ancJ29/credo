import { ErrorBoundary } from './frame/ErrorBoundary';
import { NewVersion } from './components/organisms/NewVersion';
import { useDialogOpen } from './newVersion';
import { Offer } from './parts/Offer';
import {
  can,
  type Language,
  pointOf,
  pricesOn,
  quantityPicksOf,
  reconcileOn,
  speaksToType,
  speaksMessage,
  changesDriver,
  marksChanged,
  owesLate,
  saysGoods,
  repacksOnCorrect,
  keepsUsualPlaces,
  deliversTomorrow,
  keepsMemos,
  ordersByMessage,
  stockOn,
  settingsShownOf,
  slipOn,
  trackingOn,
  walksInUnnamed,
  type SessionReply,
  type UserView,
} from '@credo/shared';
import { QueryClientProvider, replaceEqualDeep } from '@tanstack/react-query';
import { Fragment, type ReactElement, Suspense, lazy, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes, useNavigate, useParams, useRoutes } from 'react-router';
import { type Api, ApiError } from './api';
import { Boot } from './frame/Boot';
import { PageState } from './components/organisms/PageState';
import { CompanyHead } from './frame/CompanyHead';
import { smallIcon } from './icons';
import { type Brand, BEFORE_CONFIG, CREDO_BRAND } from './brand';
import { drawnLogos } from './logoSet';
import { localToday } from './day';
import type { DeviceStore } from './device';
import { DeliveriesPage } from './pages/client/DeliveriesPage';
import { DeliverySortPage } from './pages/client/DeliverySortPage';
import { DriverDayPage, ReconcileOffLine } from './pages/client/DriverDayPage';
import { DeliveryPage } from './pages/client/DeliveryPage';
import { MyDeliveriesPage } from './pages/client/MyDeliveriesPage';
import { MyDeliveryPage } from './pages/client/MyDeliveryPage';
import { ImportPcOnly } from './frame/ImportPcOnly';
import { PhoneViewOnly } from './frame/ViewOnly';
import { SIGNED_OUT } from './boot';
import { FirstSetupHold } from './useFirstSetup';
import { FirstSetupPage } from './pages/client/FirstSetupPage';
import { StaffNamesPage } from './pages/client/StaffNamesPage';
import { ListPage } from './pages/client/ListPage';
import { lazyPage } from './lazyPage';
import { type PageProps, refusal, type Maps } from './page';
import { makeQueryClient } from './queries';
import { heldPhotos, memoryKeyValue, orderPhotos, sweepHeld } from './heldPhotos';
import { sweepTyped, typedOrders } from './typedOrders';
import { seenChanges, sweepSeen } from './seenChanges';
import { clearCopies, endCopies, type KeyValue, useCopiesAsk } from './copies';
import { openCamera, readPlace, shrinkToOrderPhoto, shrinkToProof } from './photo';
import { lookUpPlace } from './placeWords';
import { deviceMaps } from './maps';
import type { Camera, Picture, PlaceReader, PlaceWords, Stamp } from './photoTypes';
import { PersonPage } from './pages/client/PersonPage';
import { ProfilePage } from './pages/client/ProfilePage';
import { RecordPage } from './pages/client/RecordPage';
import { type Look, Providers } from './frame/Providers';
import type { ListKind } from './listSheet';
import {
  answers,
  KINDS,
  type Page,
  homeOf,
  HOME_PATH,
  pagesOf,
  CLIENT_ROUTES,
  type RouteId,
} from './nav';
import { RecordRouteContext } from './recordPage';
import { MorePage } from './pages/MorePage';
import { HomePage } from './pages/client/HomePage';
import { Notice } from './pages/client/Notice';
import { NewOrderPage, OrderPage } from './pages/client/OrderPage';
import { OrdersPage } from './pages/client/OrdersPage';
import { OwnPasskeyPage } from './pages/client/OwnPasskeyPage';
import { OwnPasskeysPage } from './pages/client/OwnPasskeysPage';
import { OwnPasswordPage } from './pages/client/OwnPasswordPage';
import { QrLanding } from './pages/client/QrLanding';
import { OwnShell } from './frame/OwnShell';
import { StaffAddPage, StaffListPage } from './pages/client/StaffListPage';
import { SignIn } from './pages/SignIn';
import { PasskeyNotGiven, type Passkeys } from './passkeys';
import { UnknownClient } from './pages/client/UnknownClient';
import { WaitingClient } from './pages/client/WaitingClient';
import { askOptions, type Asked, languageShown, useClientBoot } from './useClientBoot';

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
  /** The clock a photo's stamp is written from; the browser's own by default. */
  now?: () => number;
  /** Makes a delivery's photo small enough to send; the browser's own by default. */
  shrink?: (picture: Picture, stamp?: Promise<Stamp>) => Promise<string>;
  /** Makes a picture of what a customer sent small; a test hands a stand-in. */
  shrinkOrderPhoto?: (file: File) => Promise<string>;
  /** The way to the device's camera for a delivery's photo; the browser's own when none is given. */
  camera?: Camera;
  /** The way to the device's place at the shutter; the browser's own when none is given. */
  place?: PlaceReader;
  /** The way to the words of a place for a delivery's photo; OpenStreetMap's own lookup when none is given. */
  placeWords?: PlaceWords;
  /** This device's map; OpenStreetMap's lookup and the map drawn over it when none is given. */
  maps?: Maps;
  /** Where the staff copy is kept between visits: the browser's IndexedDB in the real build. Given
   * none, as the fake, the walks page and every test draw the app, the copy stays in memory. */
  copyStore?: KeyValue;
  /** Where a driver's photos not sent yet are kept: the browser's IndexedDB in the real build. Given none, they last as long as the page. */
  heldStore?: KeyValue;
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
function ByRecord({
  pattern,
  record,
  children,
}: {
  pattern: string;
  record: boolean;
  children: ReactElement;
}) {
  const params = useParams();
  const named = [...pattern.matchAll(/:(\w+)(\?)?/g)].filter((one) => !one[2]).map((one) => one[1]);
  return (
    <RecordRouteContext.Provider value={record}>
      <Fragment key={named.map((name) => params[name]).join('/')}>{children}</Fragment>
    </RecordRouteContext.Provider>
  );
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
  const { t } = useTranslation();
  const routes = (
    first ? CLIENT_ROUTES : CLIENT_ROUTES.filter((route) => route.guard.kind === 'own')
  ).map((route) => {
    const page = {
      path: route.path,
      element: answers(user, route.guard) ? (
        <ByRecord pattern={route.path} record={route.record === true}>
          {elements[route.id]}
        </ByRecord>
      ) : (
        <Notice kind="forbidden" />
      ),
    };
    if (route.phoneOnly && answers(user, route.guard)) {
      return {
        element: (
          <PhoneViewOnly
            title={t('nav.myDeliveries')}
            back={{ href: '/my-deliveries', children: t('myDeliveries.toList') }}
          />
        ),
        children: [page],
      };
    }
    // Who may not open the import is told so at every width, never that it wants a computer.
    if (!route.pcOnly || !answers(user, route.guard)) return page;
    const kind = KINDS.find((one) => route.id === `import:${one}`) ?? null;
    return { element: <ImportPcOnly kind={kind} />, children: [page] };
  });
  return useRoutes([
    ...routes,
    {
      path: '*',
      element: first ? <Navigate to={HOME_PATH} replace /> : <Notice kind="nothing" />,
    },
  ]);
}

/** The one ask that keeps the copies current, for as long as someone is signed in, whatever page is open. Its answer
 * says who the person is, handed on with the session that asked. */
function CopiesAsk({
  page,
  session,
  onUser,
  onBuild,
}: {
  page: PageProps;
  session: () => string | null;
  onUser: (user: UserView, asked: string | null) => void;
  onBuild: (build: string) => void;
}) {
  const sent = useRef<string | null>(null);
  const checkCopies: Api['checkCopies'] = (held) => {
    sent.current = session();
    return page.api.checkCopies(held);
  };
  useCopiesAsk(
    { ...page, api: { ...page.api, checkCopies } },
    (user) => onUser(user, sent.current),
    onBuild,
  );
  return null;
}

/** What a person's kept lists are held by: their id, which a rename leaves and no other person shares; the
 * root of a company with no person of hers has none, and is kept by her name. */
const keptBy = (who: UserView) => who.person ?? who.name;

/** How long the door keeps the options it asked for a passkey sign-in: a challenge lives five
 * minutes at the BFF, so options older than four are asked again inside the press. */
const OPTIONS_LIFE = 4 * 60_000;

/** Cài đặt and the imports are fetched only when someone opens them: they are not a person's first press. */
const SettingsPage = lazyPage(() => import('./pages/client/SettingsPage'), 'SettingsPage');
const ImportPage = lazyPage(() => import('./pages/client/ImportPage'), 'ImportPage');
const ListImportPage = lazyPage(() => import('./pages/client/ListImportPage'), 'ListImportPage');

/** The scan page and the QR reader it loads are fetched only when someone opens the page. */
const QrScanPage = lazy(() =>
  import('./pages/client/QrScanPage').then((m) => ({ default: m.QrScanPage })),
);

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
  now,
  shrink = shrinkToProof,
  shrinkOrderPhoto = shrinkToOrderPhoto,
  camera = openCamera,
  place = readPlace,
  placeWords = lookUpPlace,
  maps = deviceMaps,
  copyStore,
  heldStore,
  build,
  pageIsOld,
}: Props) {
  const {
    asked,
    behind,
    chosen,
    code,
    doc,
    enter,
    enterByInvite,
    enterByQr,
    invitation,
    inviteStatus,
    manifest,
    methods,
    noteBuild,
    offered,
    pageApi,
    phase,
    qr,
    qrStatus,
    queries,
    readSettings,
    retry,
    scanRemember,
    setAsked,
    setBehind,
    setChosen,
    setDoc,
    setInviteStatus,
    setQrStatus,
    setScanRemember,
    setSignIn,
    setUser,
    setWaitSeconds,
    setup,
    shown,
    signIn,
    unavailable,
    user,
    waitSeconds,
  } = useClientBoot({ api, device, address, copyStore, build, pageIsOld });
  const navigate = useNavigate();
  // Once, as the app opens: the photos too old to be sent, the typed orders and the seen changes too old leave the device.
  useState(
    () =>
      heldStore &&
      void Promise.all([
        sweepHeld(heldStore, Date.now()),
        sweepTyped(heldStore, Date.now()),
        sweepSeen(heldStore, Date.now()),
      ]),
  );
  /** By person, the session this view last knew them signed in with. Their stores on the device are made for it:
   * another tab may sign them out, or another person in, while this one still draws them. */
  const [sessions] = useState(() => new Map<string, string | null>());
  const drawn = user && keptBy(user);
  const [known, setKnown] = useState<string | null>(null);
  if (known !== drawn) {
    setKnown(drawn);
    if (drawn !== null) sessions.set(drawn, device.authId());
  }
  const aliveFor = (who: UserView) => () => device.authId() === sessions.get(keptBy(who));
  /** One person's photos not sent yet, in this company alone. */
  const heldBy = (who: UserView) =>
    heldStore &&
    heldPhotos(heldStore, { company: String(code), person: keptBy(who) }, Date.now, aliveFor(who));
  /** Where no store is kept on the device, the pictures of an order last as long as the page. */
  const [inPage] = useState(memoryKeyValue);
  /** One person's photos of orders not sent yet, in this company alone. */
  const orderPhotosOf = (who: UserView) =>
    orderPhotos(
      heldStore ?? inPage,
      { company: String(code), person: keptBy(who) },
      Date.now,
      aliveFor(who),
    );
  /** Which changes of their notes one person has opened, in this company alone. */
  const seenBy = (who: UserView) =>
    seenChanges(
      heldStore ?? inPage,
      { company: String(code), person: keptBy(who) },
      Date.now,
      aliveFor(who),
    );
  /** What one person typed on orders and has not saved, in this company alone. */
  const typedBy = (who: UserView) =>
    heldStore &&
    typedOrders(
      heldStore,
      { company: String(code), person: keptBy(who) },
      { alive: aliveFor(who) },
    );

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
          <WaitingClient onOpen={retry} />
        ) : (
          <Boot status={phase} onRetry={retry} />
        )}
      </Providers>
    );
  }

  const { config, pictures } = doc;
  const staffSetupShown = settingsShownOf(doc.shown).staff;
  const pricesShown = settingsShownOf(doc.shown).prices;
  const stepsShown = settingsShownOf(doc.shown).flow;
  /** What every screen draws of the company: the settings, with its pictures as addresses. */
  const brand: Brand = {
    ...config,
    logo: pictures.logo?.address ?? null,
    logoOnColour: pictures['logo-on-colour']?.address ?? null,
    tabIcon: pictures['tab-icon']?.address ?? null,
    appIcon: pictures['app-icon'] ? smallIcon(pictures['app-icon'].address) : null,
    drawn: drawnLogos(config.name, config.colour, String(code), config.markLetters),
  };
  // A language the company stopped offering gives way to its default.
  const language = languageShown(config, chosen);
  /** What this view holds of a person goes with them: their lists are forgotten with the copies. */
  const letGo = (who: UserView) => {
    // No copy of the staff stays in the browser past a sign-out, or comes before a sign-in.
    endCopies(queries);
    void clearCopies(copyStore);
    queries.clear();
    device.forgetLists(keptBy(who));
    setup.take();
  };
  /** Every sign-out is of a person drawn in the signed-in view. */
  const signedOut = (who: UserView) => {
    letGo(who);
    device.clearAuthId();
    setUser(null);
  };

  /** What an answer says of who is signed in with `session`: another person than the one drawn (another tab signed
   * them in) signs this view out of the first, the session held left to the second; the same person under a new
   * session (signed in again in another tab) has their stores made for it. */
  const answered = (asked: UserView, now: UserView, session: string | null) => {
    if (keptBy(now) !== keptBy(asked)) letGo(asked);
    else sessions.set(keptBy(now), session);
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
  async function readAgain(who: UserView) {
    const session = device.authId();
    try {
      const { user: now } = await api.me();
      answered(who, now, session);
      setUser(now);
    } catch (error) {
      if (error instanceof ApiError && error.status === SIGNED_OUT) signedOut(who);
    }
  }

  /** Who the copies' ask says this person is now: the menu and the page are drawn from it where it differs.
   * An answer that ends after the person signed out, or was read again, is left: it speaks of `asked`. */
  const told = (asked: UserView) => (now: UserView, session: string | null) => {
    answered(asked, now, session);
    setUser((held) => (held === asked ? replaceEqualDeep(held, now) : held));
  };

  function signOut(who: UserView) {
    // The device is signed out whether or not the service hears, so it is signed out first and the call
    // goes after (it already holds the handle): a dead network never holds the person at the door.
    void api.signOut().catch(() => undefined);
    // A session that only ran out keeps them: its person signs in again and sends them.
    void heldBy(who)?.forget();
    void typedBy(who)?.forget();
    void orderPhotosOf(who).forget();
    void seenBy(who).forget();
    signedOut(who);
  }

  /** The session that replaces the one held, when one's own password changed: the copies the ended one kept go. */
  const replaced = (session: SessionReply) => {
    device.setAuthId(session.authId, device.remembered());
    void clearCopies(copyStore);
    sessions.set(keptBy(session.user), session.authId);
    setUser(session.user);
  };

  /** The company's answer to whether it manages selling prices, saved over the settings held and taken in at once; true when it was kept. */
  const choosePrices = async (who: UserView, on: boolean) => {
    try {
      const result = await pageApi.saveConfig({ ...config, prices: on }, doc.version);
      if (result.kind === 'saved') setDoc(result.doc);
      return result.kind === 'saved';
    } catch (error) {
      refusal(error, { onSignedOut: () => signedOut(who), onForbidden: () => void readAgain(who) });
      return false;
    }
  };

  const first = user ? homeOf(user) : undefined;
  const pageFor = (who: UserView): PageProps => ({
    api: pageApi,
    user: who,
    onSignedOut: () => signedOut(who),
    onForbidden: () => void readAgain(who),
    onBehind: () => setBehind(true),
    readSettings,
    staffSetupShown,
    stepsShown,
    languages: config.languages,
    pricesRequired: pricesOn(config),
    stockKept: stockOn(config),
    reconciles: reconcileOn(config),
    failReasons: config.failReasons,
    cancelReasons: config.cancelReasons,
    quantityPicks: quantityPicksOf(config),
    shop: config.shopPlace && pointOf(config.shopPlace),
    slip: slipOn(config)
      ? {
          name: config.name,
          logo: brand.logo,
          address: config.shopPlace?.address,
          phone: config.deliverySlip?.phone,
          language: config.defaultLanguage,
        }
      : undefined,
    speaks: speaksToType(config),
    changesDriver: changesDriver(config),
    owedLate: owesLate(config),
    repackOnCorrect: repacksOnCorrect(config),
    usualPlaces: keepsUsualPlaces(config),
    memos: keepsMemos(config),
    deliverTomorrow: deliversTomorrow(config),
    walkInNoName: walksInUnnamed(config),
    companyLanguage: config.defaultLanguage,
    byMessage: ordersByMessage(config),
    speaksMessage: speaksMessage(config),
    rowGoods: saysGoods(config),
    tracks: trackingOn(config),
    seen: marksChanged(config) ? seenBy(who) : undefined,
    told: seenBy(who),
    // The prices' question saves the prices' switch, Selling prices' section: asked only where credo opens it.
    ...(config.prices === undefined && pricesShown && can(who, 'settings.canEdit')
      ? { choosePrices: (on: boolean) => choosePrices(who, on) }
      : {}),
    company: config.name,
    today,
    now,
    shrink,
    shrinkOrderPhoto,
    orderPhotos: orderPhotosOf(who),
    camera,
    place,
    placeWords,
    maps,
    held: heldBy(who),
    typed: typedBy(who),
    lists: device.listKeep(keptBy(who)),
    columnWidths: device.columnWidths,
    shownColumns: (table) => device.shownColumns(table, keptBy(who)),
  });

  /** Each route's page, bound by its id in one record tsc holds whole: a route without a page, or a page without a
   * route, does not compile. Who may open it is the route table's (`nav.ts`), asked once in `ClientRoutes`. */
  const elementsOf = (who: UserView): Record<RouteId, ReactElement> => {
    const props = pageFor(who);
    return {
      profile: <ProfilePage {...props} methods={methods ?? null} />,
      password: <OwnPasswordPage {...props} onSession={replaced} />,
      passkey: <OwnPasskeyPage {...props} passkeys={passkeys} />,
      passkeys: <OwnPasskeysPage {...props} onSession={replaced} />,
      home: <HomePage {...props} />,
      more: <MorePage home={HOME_PATH} />,
      'my-deliveries': <MyDeliveriesPage {...props} />,
      'my-delivery': <MyDeliveryPage {...props} />,
      'my-delivery-before': <MyDeliveryPage {...props} />,
      orders: <OrdersPage {...props} />,
      'order-new': <NewOrderPage {...props} />,
      order: <OrderPage {...props} />,
      deliveries: (
        <>
          <ReconcileOffLine reconciles={props.reconciles} />
          <DeliveriesPage {...props} />
        </>
      ),
      'delivery-sort': <DeliverySortPage {...props} />,
      'driver-day': <DriverDayPage {...props} />,
      delivery: <DeliveryPage {...props} />,
      'delivery-before': <DeliveryPage {...props} />,
      settings: (
        <SettingsPage
          api={api}
          code={String(code)}
          doc={doc}
          onDoc={setDoc}
          onSignedOut={props.onSignedOut}
          onForbidden={props.onForbidden}
          apart={props}
        />
      ),
      staff: <StaffListPage {...props} />,
      'staff-new': <StaffAddPage {...props} />,
      'staff-import': <ImportPage {...props} />,
      'staff-names': <StaffNamesPage {...props} />,
      'first-setup': <FirstSetupPage {...props} />,
      person: <PersonPage {...props} methods={methods ?? null} />,
      customers: <ListPage kind="customers" {...props} />,
      products: <ListPage kind="products" {...props} />,
      ...byKind('new', (kind) => <ListPage kind={kind} adding {...props} />),
      ...byKind('record', (kind) => <RecordPage kind={kind} {...props} />),
      ...byKind('import', (kind) => <ListImportPage kind={kind} {...props} />),
    };
  };

  const inviting = qr === null && invitation !== null && inviteStatus !== 'done';
  const landing =
    !user &&
    ((qr !== null && qrStatus !== 'done') || (invitation !== null && inviteStatus !== 'done'));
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
        // keyed by the person: nothing one person typed or opened is drawn for the next
        <ErrorBoundary key={keptBy(user)} reloadOnly>
          {behind && <Refusal />}
          <CopiesAsk
            page={pageFor(user)}
            session={device.authId}
            onUser={told(user)}
            onBuild={noteBuild}
          />
          <OwnShell
            page={pageFor(user)}
            brand={brand}
            look={config}
            user={user.name}
            pages={pagesOf(user)}
            profilePath="/me"
            passwordPath="/password"
            passkeyPath={methods?.passkey === false ? undefined : '/passkeys'}
            shown={device.menuShown()}
            onShown={device.setMenuShown}
            languages={config.languages}
            onLanguage={chooseLanguage}
            onSignOut={() => signOut(user)}
            build={build}
          >
            {offered && !behind && <Offer />}
            <FirstSetupHold held={setup}>
              <ErrorBoundary>
                <Suspense fallback={<PageState state="loading" />}>
                  <ClientRoutes user={user} first={first} elements={elementsOf(user)} />
                </Suspense>
              </ErrorBoundary>
            </FirstSetupHold>
          </OwnShell>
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
