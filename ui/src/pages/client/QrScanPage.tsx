import { type SessionReply, parseQr } from '@credo/shared';
import type { Language } from '@credo/shared';
import { Box, Divider, FileButton, Stack, TextInput } from '@mantine/core';
import { IconCircleCheck, IconKeyboard, IconQrcode } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, type Api } from '../../api';
import type { Brand } from '../../brand';
import { ActionButton } from '../../components/atoms/ActionButton';
import { BackLink } from '../../components/atoms/BackLink';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ICON_SIZES, RADII, TONES } from '../../design-system/tokens';
import { type Pixels, readQr } from '../../qrRead';
import { useSave } from '../../useSave';
import { SignInFrame } from '../SignIn';

/** How often the camera's picture is read, and how long the green tick stays before the first page opens. */
const FRAME_MS = 250;
const TICK_MS = 700;
const SIGNED_OUT = 401;

type View = 'link' | 'camera' | 'paste';
type Told = 'noCode' | 'notACode' | 'refused' | 'failed' | 'noCamera' | null;

/** The code a pasted text carries: a whole sign-in link's `qr` part, or the code part alone. */
function codeIn(text: string) {
  let part = text.trim();
  try {
    part = new URL(part).searchParams.get('qr') ?? part;
  } catch {
    // Not a link: it may be the code part alone.
  }
  return parseQr(part);
}

/** A picture's or a camera frame's pixels, read off a canvas; null where the browser gives no canvas. */
function pixelsOf(source: CanvasImageSource, width: number, height: number): Pixels | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(source, 0, 0, width, height);
  return { data: context.getImageData(0, 0, width, height).data, width, height };
}

type Props = {
  brand: Brand;
  api: Api;
  /** A session read from a code: the app signs in with it, as the camera link's boot does. */
  onSession: (session: SessionReply) => void;
  languages?: readonly Language[];
  onLanguage?: (language: Language) => void;
};

/** The QR sign-in's own page: scan the root's code with the camera, read a picture of it, or paste its link;
 * a code read signs in as the camera link does, with a green tick before the first page. */
export function QrScanPage({ brand, api, onSession, languages, onLanguage }: Props) {
  const { t } = useTranslation();
  const [view, setView] = useState<View>('link');
  const [told, setTold] = useState<Told>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [pasted, setPasted] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const busy = useRef(false);
  // The press to sign in waits on it; a code's 401 is the code's, not a session's, so it signs nobody out.
  const signing = useSave<never>({ onSignedOut: () => undefined });
  /** The text the camera last read that was refused or failed: not asked again while it stays in view. */
  const turnedAway = useRef<string | null>(null);
  /** The page's own end. The service has signed the device in by the time the tick shows, so a page
   * let go hands its session on at once, with no timer left behind to fire into an app that is gone. */
  const left = useRef(false);
  const handOn = useRef<() => void>(undefined);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      handOn.current?.();
    };
  }, []);

  /** Signs in by the text a code or a link carried; the camera stops and the tick shows. */
  async function enter(text: string) {
    const qr = codeIn(text);
    if (!qr) {
      turnedAway.current = text;
      return setTold('notACode');
    }
    if (busy.current) return;
    busy.current = true;
    setTold(null);
    let refused = false;
    const done = await signing.run(async () => {
      try {
        return { kind: 'in' as const, session: await api.signInQr(qr.id, qr.secret) };
      } catch (error) {
        refused = error instanceof ApiError && error.status === SIGNED_OUT;
        throw error;
      }
    });
    if (!done) {
      busy.current = false;
      turnedAway.current = text;
      return setTold(refused ? 'refused' : 'failed');
    }
    const { session } = done;
    if (left.current) return onSession(session);
    setSignedIn(true);
    const tick = setTimeout(() => handOn.current!(), TICK_MS);
    handOn.current = () => {
      clearTimeout(tick);
      handOn.current = undefined;
      onSession(session);
    };
  }

  async function readPicture(file: File) {
    let text: string | null = null;
    try {
      const bitmap = await createImageBitmap(file);
      const pixels = pixelsOf(bitmap, bitmap.width, bitmap.height);
      bitmap.close();
      text = pixels ? await readQr(pixels) : null;
    } catch {
      // a picture the browser cannot open holds no code to read
    }
    if (text === null) return setTold('noCode');
    await enter(text);
  }

  useEffect(() => {
    if (view !== 'camera' || signedIn) return;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    let left = false;
    void (async () => {
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        stream = opened;
        if (left) return opened.getTracks().forEach((track) => track.stop());
        video.current!.srcObject = opened;
        void video.current!.play();
        timer = setInterval(() => {
          const frame = video.current!;
          if (frame.videoWidth === 0) return;
          const pixels = pixelsOf(frame, frame.videoWidth, frame.videoHeight);
          if (!pixels) return;
          void readQr(pixels).then((text) => {
            // A code turned away is asked again only after another is read, or none is in view.
            if (text === null || text !== turnedAway.current) turnedAway.current = null;
            if (text !== null && text !== turnedAway.current) void enter(text);
          });
        }, FRAME_MS);
      } catch {
        setTold('noCamera');
        setView('paste');
      }
    })();
    return () => {
      left = true;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    // `enter` reads only state it sets itself; the camera starts once a view is chosen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, signedIn]);

  const picture = (
    <FileButton accept="image/*" onChange={(file) => file && void readPicture(file)}>
      {(props) => (
        <ActionButton meaning="other" onClick={props.onClick}>
          {t('qrScan.choose')}
        </ActionButton>
      )}
    </FileButton>
  );

  return (
    <SignInFrame
      brand={brand}
      title={t('qrScan.title')}
      languages={languages}
      onLanguage={onLanguage}
    >
      <Stack gap="md" align="center">
        {signedIn ? (
          <Stack gap="sm" align="center">
            <Box c={TONES.success}>
              <IconCircleCheck size={ICON_SIZES.mark} aria-hidden />
            </Box>
            <FormMessage kind="success">{t('qrScan.signedIn')}</FormMessage>
          </Stack>
        ) : (
          <>
            {told === 'refused' && (
              <Stack gap="sm" w="100%">
                <FormMessage kind="error">{t('qrSignIn.refusedText')}</FormMessage>
              </Stack>
            )}
            {told === 'failed' && <FormMessage kind="error">{t('common.unavailable')}</FormMessage>}
            {told === 'noCamera' && <FormMessage kind="error">{t('qrScan.noCamera')}</FormMessage>}
            {told === 'noCode' && <FormMessage kind="error">{t('qrScan.noCode')}</FormMessage>}
            {told === 'notACode' && <FormMessage kind="error">{t('qrScan.notACode')}</FormMessage>}
            {view === 'link' && (
              <>
                <ActionButton
                  meaning="main"
                  icon={<IconQrcode size={ICON_SIZES.button} />}
                  onClick={() => {
                    setTold(null);
                    setView('camera');
                  }}
                >
                  {t('qrScan.scan')}
                </ActionButton>
                <Divider label={t('auth.or')} w="100%" />
                <ActionButton
                  meaning="other"
                  icon={<IconKeyboard size={ICON_SIZES.button} />}
                  onClick={() => setView('paste')}
                >
                  {t('qrScan.byHand')}
                </ActionButton>
              </>
            )}
            {view === 'camera' && (
              <Box
                w="100%"
                h={220}
                style={{ borderRadius: RADII.md, overflow: 'hidden', background: 'black' }}
              >
                <video
                  ref={video}
                  muted
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </Box>
            )}
            {(view === 'camera' || view === 'paste') && picture}
            {view === 'paste' && (
              <Stack gap="sm" w="100%">
                <TextInput
                  label={t('qrScan.paste')}
                  value={pasted}
                  onChange={(event) => setPasted(event.currentTarget.value)}
                />
                {/* nothing typed is no code: the press waits, rather than refuse what nobody gave */}
                <ActionButton
                  meaning="main"
                  wide
                  disabled={pasted.trim() === ''}
                  busy={signing.busy}
                  onClick={() => void enter(pasted)}
                >
                  {t('auth.submit')}
                </ActionButton>
              </Stack>
            )}
            <BackLink href="/">{t('qrSignIn.password')}</BackLink>
          </>
        )}
      </Stack>
    </SignInFrame>
  );
}
