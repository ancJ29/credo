import {
  clientCodeSchema,
  companyOfAddress,
  noPasskeysAt,
  type ConfigDoc,
  type Language,
  normaliseClientCode,
  type OptionsReply,
  manifestAddress,
  parseQr,
  type SessionReply,
  type UserView,
} from '@credo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { type Api, ApiError } from './api';
import type { DeviceStore } from './device';
import { boot, SIGNED_OUT } from './boot';
import { useFirstSetup } from './useFirstSetup';
import { withStaleMarks } from './queries';
import {
  clearCopies,
  copyPersisters,
  type KeyValue,
  persistCopies,
  usePersonalKept,
} from './copies';

/** The language a device shows once the settings are known: its user's choice, while the company
 * still offers it, else the company's default. */
export const languageShown = (config: ConfigDoc['config'], chosen: Language | null) =>
  chosen && config.languages.includes(chosen) ? chosen : config.defaultLanguage;

/** The code the address names, lowered and trimmed; null when the address names none. */
const linkedCode = (search: string) => {
  const raw = new URLSearchParams(search).get('client-code');
  return raw === null ? null : normaliseClientCode(raw);
};

type Found = Awaited<ReturnType<typeof boot>>;

/** What a person's kept lists are held by: their id, which a rename leaves and no other person shares; the
 * root of a company with no person of hers has none, and is kept by her name. */
export const keptBy = (who: UserView) => who.person ?? who.name;

/** The options a passkey sign-in starts from, with the time they were asked; null where the company
 * has passkeys off (a 404) or the service did not answer, and the door keeps today's shape. */
export type Asked = { reply: OptionsReply; at: number };
export const askOptions = (api: Api): Promise<Asked | null> =>
  api.passkeyOptions().then(
    (reply) => (reply ? { reply, at: Date.now() } : null),
    () => null,
  );

/**
 * What the client app is before it draws a page: the settings read and read again, who is signed in, the sign-in's door
 * (its methods, its passkey options, a QR code, an invitation), the one cache of
 * the company and the session, and the offer of a new version. It holds every state of that machine; the app only draws it.
 */
export function useClientBoot({
  api,
  device,
  address,
  copyStore,
  build,
  pageIsOld,
}: {
  api: Api;
  device: DeviceStore;
  /** The web address's name, when the page gives it. */
  address?: string | undefined;
  copyStore?: KeyValue | undefined;
  build?: string | undefined;
  pageIsOld?: (() => Promise<boolean>) | undefined;
}) {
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
  const [phase, setPhase] = useState<'loading' | 'unavailable' | 'unknown' | 'waiting'>('loading');
  const [doc, setDoc] = useState<ConfigDoc | null>(null);
  const [user, setUser] = useState<UserView | null>(null);
  /** By person, the session this view last knew them signed in with. Their stores on the device are made for it:
   * another tab may sign them out, or another person in, while this one still draws them. */
  const [sessions] = useState(() => new Map<string, string | null>());
  const setup = useFirstSetup();
  const { take } = setup;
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
  const { search } = useLocation();
  const [linked] = useState(
    () => (address === undefined ? null : companyOfAddress(address)) ?? linkedCode(search),
  );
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
  usePersonalKept(persister, user, pageApi);

  // Once at boot: a kept narrowing never read again would stay in the browser for good.
  useEffect(() => device.sweepLists(), [device]);

  /** The settings read again, where a refusal says they moved under the open app; a read that fails leaves what is held. */
  const readSettings = useCallback(
    () => pageApi.getConfig().then(setDoc, () => undefined),
    [pageApi],
  );

  /** What the settings read found, taken in: the company open, or the screen of the address. */
  const settle = useCallback(
    (found: Found) => {
      if (found.kind !== 'ready') return setPhase(found.kind);
      // Kept, so the next boot speaks this language while the settings load, or fail to.
      device.setShownLanguage(languageShown(found.doc.config, device.language()));
      setDoc(found.doc);
      setUser(found.user);
      take(found.firstSetup);
    },
    [device, take],
  );

  useEffect(() => {
    void boot(api, device, linked, copyStore).then(settle);
    // A retry runs the boot again; nothing else does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, device, linked, copyStore, attempt]);

  /** A session the service gave: kept on the device (for good where `remember`), the copies of the last person emptied, the person set. */
  const enter = useCallback(
    (session: SessionReply, remember: boolean) => {
      device.setAuthId(session.authId, remember);
      // At once: the person entering may be the one already drawn, under a new session.
      sessions.set(keptBy(session.user), session.authId);
      void clearCopies(copyStore);
      setUser(session.user);
      take(session.firstSetup);
    },
    [device, copyStore, take, sessions],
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

  useEffect(() => {
    if (!doc) return;
    // The methods are read signed in too: the frame lists the own passkey page only where the company has it on.
    // At a name where no passkey can work the company's passkeys read as off, and no options are asked.
    const none = address !== undefined && noPasskeysAt(address);
    void api.signInMethods().then(
      (read) => setMethods(none ? { ...read, passkey: false } : read),
      () => setMethods(null),
    );
    if (!user && !none) void askOptions(api).then(setAsked);
  }, [api, doc, user, address]);

  const retry = () => {
    // A sign-in that failed on the service left its status busy: the form it returns to is idle.
    setSignIn('idle');
    setDoc(null);
    setPhase('loading');
    setAttempt((n) => n + 1);
  };

  return {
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
    sessions,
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
  };
}
