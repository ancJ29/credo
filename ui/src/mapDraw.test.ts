import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceMaps } from './maps';

// jsdom draws no map: the library is a stand-in that keeps what was asked of it.
type StandIn = {
  asked: { center: [number, number]; zoom: number };
  handlers: Map<string, (event?: unknown) => void>;
  loaded: () => void;
  removed: boolean;
  easedTo: unknown;
  jumpedTo: unknown;
};

const made = vi.hoisted(() => [] as unknown[]);

vi.mock('maplibre-gl', () => ({
  setWorkerUrl: () => {},
  NavigationControl: class {},
  Map: class {
    handlers = new Map<string, (event?: unknown) => void>();
    loaded = () => {};
    removed = false;
    easedTo: unknown;
    touchZoomRotate = { disableRotation: () => {} };
    keyboard = { disableRotation: () => {} };
    asked: unknown;
    constructor(asked: unknown) {
      this.asked = asked;
      made.push(this);
    }
    addControl() {}
    on(name: string, then: (event?: unknown) => void) {
      this.handlers.set(name, then);
    }
    once(_name: string, then: () => void) {
      this.loaded = then;
    }
    remove() {
      this.removed = true;
    }
    jumpedTo: unknown;
    jumpTo(to: unknown) {
      this.jumpedTo = to;
    }
    easeTo({ center }: { center: unknown }) {
      this.easedTo = center;
    }
    getCenter() {
      return { wrap: () => ({ lat: 11, lng: 107 }) };
    }
    getZoom() {
      return 17;
    }
  },
}));

const opened = async () => {
  const moved = vi.fn();
  const drawn = deviceMaps.draw(document.createElement('div'), { lat: 10, lng: 106 }, 15, moved);
  drawn.catch(() => {});
  await vi.waitFor(() => expect(made).toHaveLength(1));
  return { drawn, moved, map: made[0] as StandIn };
};

describe('the map', () => {
  beforeEach(() => {
    made.length = 0;
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens at the point, brings a tapped spot to the middle, moves where it is told, says the middle after a move and is taken down', async () => {
    const { drawn, moved, map } = await opened();
    expect(map.asked).toMatchObject({ center: [106, 10], zoom: 15 });
    map.loaded();
    const view = await drawn;

    map.handlers.get('click')!({ lngLat: { lat: 12, lng: 108 } });
    expect(map.easedTo).toEqual({ lat: 12, lng: 108 });
    map.handlers.get('moveend')!();
    expect(moved).toHaveBeenCalledWith({ lat: 11, lng: 107 }, 17);
    // loaded in time: the late end never comes
    vi.advanceTimersByTime(60_000);
    expect(map.removed).toBe(false);
    view.move({ lat: 13, lng: 109 }, 16);
    expect(map.jumpedTo).toEqual({ center: [109, 13], zoom: 16 });
    view.stop();
    expect(map.removed).toBe(true);
  });

  it('a map whose style does not come in time counts as not opened, and is taken down', async () => {
    const { drawn, map } = await opened();
    vi.advanceTimersByTime(10_000);
    await expect(drawn).rejects.toThrow('the map did not open');
    expect(map.removed).toBe(true);
  });
});
