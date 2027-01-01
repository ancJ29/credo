import { FocusTrap, Text, VisuallyHidden } from '@mantine/core';
import { IconX } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES } from '../../design-system/tokens';
import { holdSecondTap } from '../../holdSecondTap';
import { useSizedIcon } from '../../iconSizes';
import type { Camera, CameraFeed } from '../../photoTypes';
import { ActionButton } from '../atoms/ActionButton';
import classes from './CameraView.module.css';

/** What the camera is doing: opening, showing its picture, refused by the person or the browser, or none to use. */
type CameraState = 'opening' | 'live' | 'refused' | 'none';

/** The picture the shutter took, held up to be used or taken again; `picture` is null while it is being made. */
type Taken = { picture: string | null; onUse: () => void; onRetake: () => void };

/** What a camera's error means for the person: the camera was refused (the driver said no, or the page may not ask), or there is none to use (no device, in use, or none known to the browser). */
const stateOfError = (error: unknown): 'refused' | 'none' =>
  error instanceof Error &&
  ['NotAllowedError', 'SecurityError', 'PermissionDeniedError'].includes(error.name)
    ? 'refused'
    : 'none';

/** See its gallery entry. */
export function CameraView({
  camera,
  onShot,
  onClose,
  onFile,
  taken,
  contained,
  cancelled,
}: {
  camera: Camera | undefined;
  onShot: (frame: HTMLVideoElement) => void;
  onClose: () => void;
  onFile: () => void;
  taken?: Taken | undefined;
  contained?: boolean;
  cancelled?: boolean | undefined;
}) {
  const { t } = useTranslation();
  const sized = useSizedIcon();
  const video = useRef<HTMLVideoElement>(null);
  /** The camera asked for as the view opened: a page that passes another function later does not open a second one. */
  const asked = useRef(camera);
  const [feed, setFeed] = useState<CameraFeed | null>(null);
  const [failed, setFailed] = useState<'refused' | 'none' | null>(null);
  const [loaded, setLoaded] = useState(false);
  /** Whether a camera is wanted: not while a taken picture is shown, and anew after it. */
  const wanted = taken === undefined;
  const picture = taken?.picture ?? null;
  const presses = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  /** "Take it again" was pressed, and the focus is still to be given a place. */
  const retaken = useRef(false);

  useEffect(() => {
    if (!wanted) return;
    let gone = false;
    let held: CameraFeed | null = null;
    void (asked.current ? asked.current() : Promise.reject(new Error('no camera'))).then(
      (opened) => {
        if (gone) {
          opened.stop();
          return;
        }
        held = opened;
        opened.show(video.current!);
        setFeed(opened);
      },
      (error: unknown) => {
        if (!gone) setFailed(stateOfError(error));
      },
    );
    return () => {
      gone = true;
      held?.stop();
    };
  }, [wanted]);

  useEffect(() => {
    if (picture !== null) presses.current?.querySelector<HTMLElement>('button:last-child')?.focus();
  }, [picture]);

  const state: CameraState =
    failed ?? (feed !== null && (feed.still !== undefined || loaded) ? 'live' : 'opening');
  // The pressed "take it again" is gone: the focus goes to the shutter, or the press that stands in its place, once it can be pressed.
  useEffect(() => {
    if (!retaken.current || !wanted || state === 'opening') return;
    retaken.current = false;
    foot.current!.querySelector('button')!.focus();
  }, [wanted, state]);
  const shoot = () => {
    onShot(video.current!);
    // the frame stays on the screen while the stream is stopped
    video.current!.pause();
    feed?.stop();
  };
  const retake = () => {
    retaken.current = true;
    video.current!.srcObject = null;
    setFeed(null);
    setFailed(null);
    setLoaded(false);
    taken!.onRetake();
  };
  /** The line of what the camera is doing; a cancelled delivery's goods were not delivered. */
  const said = (of: CameraState | 'making' | 'photo') =>
    t(of === 'live' && cancelled ? 'camera.liveAny' : `camera.${of}`);
  const leave = () => {
    feed?.stop();
    onClose();
  };

  return (
    // Whole over the screen it is a modal window and keeps the focus; kept inside a box it takes none.
    <FocusTrap active={!contained}>
      <div
        className={`${classes.view} ${contained ? classes.contained : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={t('camera.title')}
      >
        <video
          ref={video}
          className={classes.picture}
          playsInline
          muted
          autoPlay
          hidden={feed?.still !== undefined || picture !== null}
          onLoadedData={() => setLoaded(true)}
        />
        {feed?.still !== undefined && picture === null && (
          <img className={classes.picture} src={feed.still} alt="" />
        )}
        <div className={classes.top}>
          <button type="button" className={classes.close} onClick={leave}>
            {sized(<IconX size={ICON_SIZES.button} aria-hidden />)}
            {t('camera.close')}
          </button>
        </div>
        {picture !== null && <img className={classes.shot} src={picture} alt={t('camera.photo')} />}
        {/* a phone's camera: its presses give way to the page's, whose main one stands where "Use" stood */}
        <div
          ref={foot}
          className={classes.foot}
          onClickCapture={(event) => holdSecondTap(event.nativeEvent)}
        >
          {/* Words only where the screen does not say it itself: the live picture and the taken one are seen, so they are named to a screen reader alone. */}
          {taken === undefined && state !== 'live' ? (
            <Text className={classes.line} size="sm" role="status">
              {said(state)}
            </Text>
          ) : (
            <VisuallyHidden role="status">
              {said(taken === undefined ? 'live' : picture === null ? 'making' : 'photo')}
            </VisuallyHidden>
          )}
          {taken !== undefined ? (
            <div ref={presses} className={classes.presses}>
              <ActionButton meaning="plain" onClick={retake}>
                {t('camera.retake')}
              </ActionButton>
              <ActionButton meaning="main" busy={picture === null} onClick={taken.onUse}>
                {t('camera.use')}
              </ActionButton>
            </div>
          ) : state === 'refused' || state === 'none' ? (
            <ActionButton meaning="other" wide onClick={onFile}>
              {t('camera.useFile')}
            </ActionButton>
          ) : (
            <button
              type="button"
              className={classes.shutter}
              aria-label={t('camera.shutter')}
              disabled={state !== 'live'}
              onClick={shoot}
            />
          )}
        </div>
      </div>
    </FocusTrap>
  );
}
