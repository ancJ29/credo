import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { unhurried } from '../../../tests/taps';
import { DICTIONARIES } from '../../i18n';
import type { Camera, CameraFeed } from '../../photoTypes';
import { CameraView } from './CameraView';

// a test presses faster than a hand: the camera's second tap is held off
beforeEach(unhurried);

const vi_ = DICTIONARIES.vi.camera;
const failure = (name: string) => Object.assign(new Error('no camera'), { name });
/** A feed of a stand-in stream: shown and stopped as the view asks. */
const feedOf = (still?: string) => {
  const feed: CameraFeed = { show: vi.fn(), stop: vi.fn(), ...(still ? { still } : {}) };
  return feed;
};
const nobody = () => ({ onShot: vi.fn(), onClose: vi.fn(), onFile: vi.fn() });

describe('the camera view', () => {
  it('reads a camera’s error as a refusal for the browser’s three refusals and as none for anything else, or a thing that is no error', async () => {
    for (const [thrown, line] of [
      [failure('NotAllowedError'), vi_.refused],
      [failure('SecurityError'), vi_.refused],
      [failure('PermissionDeniedError'), vi_.refused],
      [failure('NotReadableError'), vi_.none],
      [failure(''), vi_.none],
      // a thing thrown that is no error at all, as `JSON.parse` gives it (any)
      [JSON.parse('"boom"'), vi_.none],
    ] as const) {
      const camera = () =>
        Promise.resolve().then((): never => {
          throw thrown;
        });
      const view = draw(<CameraView camera={camera} {...nobody()} />, 'vi');
      await vi.waitFor(() => expect(screen.getByRole('status').textContent).toBe(line));
      view.unmount();
    }
  });

  it('does not say a cancelled delivery’s goods were delivered', async () => {
    const feed = feedOf('data:image/png;base64,AAAA');
    draw(<CameraView camera={() => Promise.resolve(feed)} {...nobody()} cancelled />, 'vi');
    await vi.waitFor(() => expect(screen.getByRole('status').textContent).toBe(vi_.liveAny));
  });

  it('opens with its line saying so and no shutter to press, until the camera answers', async () => {
    const feed = feedOf('data:image/png;base64,AAAA');
    let answer: (feed: CameraFeed) => void = () => undefined;
    const camera: Camera = () => new Promise((resolve) => (answer = resolve));
    draw(<CameraView camera={camera} {...nobody()} />, 'vi');

    expect(screen.getByRole('status').textContent).toBe(vi_.opening);
    expect(screen.getByRole('button', { name: vi_.shutter }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: vi_.close })).toBeTruthy();

    await act(async () => {
      answer(feed);
      await Promise.resolve();
    });
    expect(screen.getByRole('status').textContent).toBe(vi_.live);
    expect(screen.getByRole('button', { name: vi_.shutter }).hasAttribute('disabled')).toBe(false);
  });

  it('shows a live stream in its video and is live once the video has its first frame', async () => {
    const feed = feedOf();
    const view = draw(<CameraView camera={() => Promise.resolve(feed)} {...nobody()} />, 'vi');

    const video = await vi.waitFor(() => {
      const found = view.container.querySelector('video')!;
      expect(feed.show).toHaveBeenCalledWith(found);
      return found;
    });
    expect(screen.getByRole('status').textContent).toBe(vi_.opening);
    expect(video.hasAttribute('hidden')).toBe(false);
    expect(view.container.querySelector('img')).toBeNull();

    fireEvent.loadedData(video);
    expect(screen.getByRole('status').textContent).toBe(vi_.live);
  });

  it('draws a feed’s still picture in place of the video, and the shutter hands the page the video then stops the stream', async () => {
    const feed = feedOf('data:image/png;base64,AAAA');
    const held = nobody();
    const view = draw(<CameraView camera={() => Promise.resolve(feed)} {...held} />, 'vi');

    const shutter = await screen.findByRole('button', { name: vi_.shutter });
    await vi.waitFor(() => expect(shutter.hasAttribute('disabled')).toBe(false));
    expect(view.container.querySelector('img')!.getAttribute('src')).toBe(
      'data:image/png;base64,AAAA',
    );
    expect(view.container.querySelector('video')!.hasAttribute('hidden')).toBe(true);
    expect(feed.stop).not.toHaveBeenCalled();

    await userEvent.click(shutter);
    expect(held.onShot).toHaveBeenCalledTimes(1);
    expect(held.onShot).toHaveBeenCalledWith(view.container.querySelector('video'));
    expect(feed.stop).toHaveBeenCalledTimes(1);
    expect(held.onClose).not.toHaveBeenCalled();
  });

  it('is closed by its Close, which stops the stream first, and stops it again when it is left', async () => {
    const feed = feedOf('data:image/png;base64,AAAA');
    const held = nobody();
    const view = draw(<CameraView camera={() => Promise.resolve(feed)} {...held} />, 'vi');
    await vi.waitFor(() => expect(feed.show).toHaveBeenCalled());

    await userEvent.click(screen.getByRole('button', { name: vi_.close }));
    expect(feed.stop).toHaveBeenCalledTimes(1);
    expect(held.onClose).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(feed.stop).toHaveBeenCalledTimes(2);
  });

  it('stops a stream that arrives after the view was left, and never shows it', async () => {
    const feed = feedOf();
    let answer: (feed: CameraFeed) => void = () => undefined;
    const view = draw(
      <CameraView camera={() => new Promise((resolve) => (answer = resolve))} {...nobody()} />,
      'vi',
    );
    view.unmount();
    await act(async () => {
      answer(feed);
      await Promise.resolve();
    });

    expect(feed.stop).toHaveBeenCalledTimes(1);
    expect(feed.show).not.toHaveBeenCalled();
  });

  it('draws nothing of a refusal that comes after the view was left', async () => {
    let refuse: (error: unknown) => void = () => undefined;
    const view = draw(
      <CameraView camera={() => new Promise((_, reject) => (refuse = reject))} {...nobody()} />,
      'vi',
    );
    view.unmount();

    await act(async () => {
      refuse(failure('NotAllowedError'));
      await Promise.resolve();
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says it was refused, takes the shutter away and leads on to the phone’s own camera by the one press', async () => {
    const held = nobody();
    draw(<CameraView camera={() => Promise.reject(failure('NotAllowedError'))} {...held} />, 'vi');

    await vi.waitFor(() => expect(screen.getByRole('status').textContent).toBe(vi_.refused));
    expect(screen.queryByRole('button', { name: vi_.shutter })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: vi_.useFile }));
    expect(held.onFile).toHaveBeenCalledTimes(1);
  });

  it('says there is none where the browser knows none, or the page gave none, and leads on the same way', async () => {
    for (const camera of [(() => Promise.reject(failure('NotFoundError'))) as Camera, undefined]) {
      const view = draw(<CameraView camera={camera} {...nobody()} />, 'vi');
      await vi.waitFor(() => expect(screen.getByRole('status').textContent).toBe(vi_.none));
      expect(screen.getByRole('button', { name: vi_.useFile })).toBeTruthy();
      view.unmount();
    }
  });

  it('is a dialog named for a reader, covers the screen unless it is contained, and says the same in English', async () => {
    const whole = draw(<CameraView camera={undefined} {...nobody()} />, 'en');
    await screen.findByRole('status');
    const dialog = screen.getByRole('dialog', { name: DICTIONARIES.en.camera.title });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.className).not.toContain('contained');
    expect(screen.getByRole('button', { name: DICTIONARIES.en.camera.close })).toBeTruthy();
    whole.unmount();

    draw(<CameraView camera={undefined} contained {...nobody()} />, 'en');
    expect(screen.getByRole('dialog').className).toContain('contained');
  });

  it('holds the focus from its opening, and after "take it again" puts it on the shutter', async () => {
    const feed = feedOf('data:image/png;base64,AAAA');
    const camera = () => Promise.resolve(feed);
    function Page() {
      const [picture, setPicture] = useState<string>();
      return (
        <CameraView
          camera={camera}
          {...nobody()}
          onShot={() => setPicture('data:image/png;base64,BBBB')}
          taken={
            picture ? { picture, onUse: vi.fn(), onRetake: () => setPicture(undefined) } : undefined
          }
        />
      );
    }
    draw(<Page />, 'vi');
    const dialog = screen.getByRole('dialog');
    await vi.waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

    const shutter = screen.getByRole('button', { name: vi_.shutter });
    await vi.waitFor(() => expect(shutter.hasAttribute('disabled')).toBe(false));
    await userEvent.click(shutter);
    await userEvent.click(screen.getByRole('button', { name: vi_.retake }));

    await vi.waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: vi_.shutter })),
    );
  });
});
