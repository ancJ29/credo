import { Modal } from '@mantine/core';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { atWidth } from '../../tests/width';
import { Viewport } from '../mock/Frame';
import { Gallery } from './Gallery';

const BASE = '/48b74d079/gallery';

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[`${BASE}/${path}`]}>
      <Gallery test />
    </MemoryRouter>,
  );

const figure = (name: string) => screen.getByRole('figure', { name });
const frameOf = (name: string, of: string) =>
  within(figure(name)).getByTitle<HTMLIFrameElement>(`${name}, at the ${of} width`);
/** A picture's frame once it has loaded, read from inside. */
const loaded = (name: string, of = 'PC’s') => {
  const frame = frameOf(name, of);
  act(() => {
    fireEvent.load(frame);
  });
  return within(frame.contentDocument!.body);
};

/** The room the stage leaves a picture, as the browser would measure it, and the watcher that tells the plate when it changes. */
function stageRoom(room: number) {
  const state = { room, watchers: [] as (() => void)[], disconnected: 0 };
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => state.room);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        state.watchers.push(callback);
      }
      observe() {}
      unobserve() {}
      disconnect() {
        state.disconnected += 1;
      }
    },
  );
  return state;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Gallery, every picture whole and in its own frame', () => {
  describe('the width under a picture', () => {
    it('follows its name: phone, tablet and computer by their widths, the gallery’s own where there is no frame', () => {
      open('pages/the-list-page');
      expect(within(figure('Staff, quick acts')).getByText('computer, 1280')).toBeDefined();
      expect(within(figure('Staff, rows')).getByText('tablet, 768')).toBeDefined();
      expect(within(figure('At the phone')).getByText('phone, 390')).toBeDefined();
      cleanup();
      open('organisms/door-card');
      expect(within(figure('Sign-in')).getByText('the gallery’s width')).toBeDefined();
    });

    it('names the list and the record pages’ computer states as computer pictures', () => {
      open('pages/the-list-page');
      for (const name of ['A list', 'Filtered, with a status', 'Waiting for approval']) {
        expect(within(figure(name)).getByText('computer, 1280'), name).toBeDefined();
      }
      cleanup();
      open('pages/the-record-page');
      for (const name of ['Read first', 'Editing with the bar', 'A save that lost']) {
        expect(within(figure(name)).getByText('computer, 1280'), name).toBeDefined();
      }
    });
  });

  describe('a computer’s or a tablet’s picture is drawn whole', () => {
    const zoomOf = (name: string, of = 'PC’s') =>
      frameOf(name, of).parentElement!.style.getPropertyValue('zoom');
    const press = (name: string, label: string) =>
      within(figure(name)).queryByRole('button', { name: label });

    it('scaled down to the stage’s width, with a press to see it at full size and back', () => {
      stageRoom(641);
      open('pages/the-list-page');
      expect(zoomOf('Staff, quick acts')).toBe('0.5');
      const full = press('Staff, quick acts', 'See at full size')!;
      expect(full.getAttribute('aria-pressed')).toBe('false');
      fireEvent.click(full);
      expect(zoomOf('Staff, quick acts')).toBe('');
      const back = press('Staff, quick acts', 'Fit to the stage')!;
      expect(back.getAttribute('aria-pressed')).toBe('true');
      fireEvent.click(back);
      expect(zoomOf('Staff, quick acts')).toBe('0.5');
      // The tablet’s own picture is scaled by its own width: 641 of 770.
      expect(zoomOf('Staff, rows', 'tablet’s')).toBe('0.832');
    });

    it('scaled again when the stage’s width changes', () => {
      const stage = stageRoom(641);
      open('pages/the-list-page');
      expect(zoomOf('Staff, quick acts')).toBe('0.5');
      stage.room = 1282;
      act(() => stage.watchers.forEach((watch) => watch()));
      expect(zoomOf('Staff, quick acts')).toBe('');
      expect(press('Staff, quick acts', 'See at full size')).toBeNull();
    });

    it('as it is where the stage is wide enough or has not been measured, with no press', () => {
      stageRoom(2000);
      open('pages/the-list-page');
      expect(zoomOf('Staff, quick acts')).toBe('');
      expect(press('Staff, quick acts', 'See at full size')).toBeNull();
      cleanup();
      stageRoom(0);
      open('pages/the-list-page');
      expect(zoomOf('Staff, quick acts')).toBe('');
      expect(press('Staff, quick acts', 'See at full size')).toBeNull();
    });

    it('never a phone’s: it stays at its own size however narrow the stage', () => {
      stageRoom(200);
      open('pages/the-list-page');
      expect(zoomOf('At the phone', 'phone’s')).toBe('');
      expect(press('At the phone', 'See at full size')).toBeNull();
    });

    it('stops watching the stage when its picture goes', () => {
      const stage = stageRoom(641);
      const drawn = open('pages/the-list-page');
      drawn.unmount();
      expect(stage.disconnected).toBeGreaterThan(0);
    });

    it('is a plate as wide as the stage up to its frame’s width, so the room it measures is the stage’s', () => {
      open('pages/the-list-page');
      expect(figure('Staff, quick acts').style.maxWidth).toBe('1338px');
      expect(figure('Staff, rows').style.maxWidth).toBe('826px');
      expect(figure('At the phone').style.maxWidth).toBe('');
    });
  });

  describe('what is fixed in a picture stays inside it', () => {
    it('draws the refusal’s dialog inside its own picture’s frame, and nothing of it in the gallery', () => {
      open('pages/the-list-page');
      const asked = loaded('A refusal asked');
      expect(asked.getByRole('dialog')).toBeDefined();
      expect(within(figure('A refusal asked')).queryByRole('dialog')).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      // The other pictures draw none, and the gallery’s page is not locked under it.
      expect(
        within(loaded('Waiting for approval').getByRole('table').closest('body')!).queryByRole(
          'dialog',
        ),
      ).toBeNull();
      expect(document.body.hasAttribute('data-scroll-locked')).toBe(false);
      expect(screen.getByRole('button', { name: 'Hide the list' })).toBeDefined();
    });

    it('draws the record page’s save bar at its own picture’s foot', () => {
      open('pages/the-record-page');
      expect(loaded('Editing with the bar').getByTestId('save-bar')).toBeDefined();
      expect(loaded('A save that lost').getAllByTestId('save-bar')).toHaveLength(1);
      expect(loaded('Read first').queryByTestId('save-bar')).toBeNull();
      expect(screen.queryByTestId('save-bar')).toBeNull();
    });
  });

  describe('a frame’s own height', () => {
    it('is as tall as a part’s state is, and a page’s state keeps its floor', () => {
      open('atoms/field-label');
      const partFrame = screen.getAllByTitle<HTMLIFrameElement>(/, at the phone’s width$/)[0];
      expect(partFrame.getAttribute('height')).toBe('0');
      cleanup();
      open('pages/the-phone-page');
      const pageFrame = screen.getAllByTitle<HTMLIFrameElement>(/, at the phone’s width$/)[0];
      expect(pageFrame.getAttribute('height')).toBe('320');
    });

    it('is a page’s height for each state that opens a sheet or a full-screen dialog, where a sheet would show as a sliver', () => {
      const heights = () =>
        screen
          .getAllByTitle<HTMLIFrameElement>(/, at the .* width$/)
          .map((frame) => frame.getAttribute('height'));
      for (const part of [
        'organisms/sheet',
        'organisms/filter-drawer',
        'organisms/picker-sheet',
        'organisms/menu-sheet',
        'molecules/language-row',
      ]) {
        open(part);
        expect(heights(), part).not.toHaveLength(0);
        expect(new Set(heights()), part).toEqual(new Set(['320']));
        cleanup();
      }
      for (const [part, name, of] of [
        ['organisms/dialog', 'On a phone', 'phone’s'],
        ['organisms/dialog', 'As a bottom sheet', 'phone’s'],
      ]) {
        open(part);
        expect(frameOf(name, of).getAttribute('height'), `${part}, ${name}`).toBe('320');
        cleanup();
      }
      // A part's other frames stay as tall as the part.
      open('atoms/field-label');
      expect(heights()).toContain('0');
    });

    it('opens a computer’s dialog in a box of its own, and leaves the gallery’s scroll free', () => {
      open('organisms/dialog');
      const sample = within(figure('A confirm'));
      fireEvent.click(sample.getByRole('button', { name: 'A confirm' }));
      expect(sample.getByRole('dialog')).toBeDefined();
      expect(document.body.hasAttribute('data-scroll-locked')).toBe(false);
    });
  });

  describe('a frame drawn apart', () => {
    const drawnModal = (apart?: true) => {
      render(
        <Viewport
          title="a modal"
          colour="#2f7d6d"
          language="en"
          scheme="light"
          width={390}
          apart={apart}
          test
        >
          <Modal opened onClose={() => {}} withinPortal={false} title="Asked">
            inside
          </Modal>
        </Viewport>,
      );
      const frame = screen.getByTitle<HTMLIFrameElement>('a modal');
      atWidth('phone');
      act(() => {
        fireEvent.load(frame);
      });
    };

    it('leaves the host page’s scroll alone when a modal opens inside it', () => {
      drawnModal(true);
      expect(document.body.hasAttribute('data-scroll-locked')).toBe(false);
    });

    it('locks it as a page does where it is not drawn apart', () => {
      drawnModal();
      expect(document.body.hasAttribute('data-scroll-locked')).toBe(true);
    });
  });
});
