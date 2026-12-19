import { Text } from '@mantine/core';
import { IconX } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ICON_SIZES } from '../../design-system/tokens';
import { useSizedIcon } from '../../iconSizes';
import { ActionButton } from '../atoms/ActionButton';
import classes from './CameraView.module.css';

/** What the camera is doing: opening, showing its picture, refused by the person or the browser, or none to use. */
type CameraState = 'opening' | 'live' | 'refused' | 'none';

/** What an open camera gives: its picture put in a video element, a way to stop it, and, in a stand-in, a still picture drawn in its place. */
type Feed = { show: (video: HTMLVideoElement) => void; stop: () => void; still?: string };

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
  contained,
}: {
  camera: (() => Promise<Feed>) | undefined;
  onShot: (frame: HTMLVideoElement) => void;
  onClose: () => void;
  onFile: () => void;
  contained?: boolean;
}) {
  const { t } = useTranslation();
  const sized = useSizedIcon();
  const video = useRef<HTMLVideoElement>(null);
  /** The camera asked for as the view opened: a page that passes another function later does not open a second one. */
  const asked = useRef(camera);
  const [feed, setFeed] = useState<Feed | null>(null);
  const [failed, setFailed] = useState<'refused' | 'none' | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let gone = false;
    let held: Feed | null = null;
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
  }, []);

  const state: CameraState =
    failed ?? (feed !== null && (feed.still !== undefined || loaded) ? 'live' : 'opening');
  const shoot = () => {
    onShot(video.current!);
    feed?.stop();
  };
  const leave = () => {
    feed?.stop();
    onClose();
  };

  return (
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
        hidden={feed?.still !== undefined}
        onLoadedData={() => setLoaded(true)}
      />
      {feed?.still !== undefined && <img className={classes.picture} src={feed.still} alt="" />}
      <div className={classes.top}>
        <button type="button" className={classes.close} onClick={leave}>
          {sized(<IconX size={ICON_SIZES.button} aria-hidden />)}
          {t('camera.close')}
        </button>
      </div>
      <div className={classes.foot}>
        <Text className={classes.line} size="sm" role="status">
          {t(`camera.${state}`)}
        </Text>
        {state === 'refused' || state === 'none' ? (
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
  );
}
