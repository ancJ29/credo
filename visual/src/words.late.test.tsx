import { SCREENS } from '@credo/ui/mock';
import { describe, expect, it, vi } from 'vitest';
import { resolveDrawn, WALKS, type DrawnScene } from './walks';
import { drawnSceneWords } from './words';

/** Each feature's box takes 4 ms to draw, as a runner several times slower than a laptop takes. */
vi.mock('../../ui/src/components/organisms/RightsBox', async (original) => {
  const real = await original<typeof import('../../ui/src/components/organisms/RightsBox')>();
  return {
    ...real,
    RightsBox: (props: Parameters<typeof real.RightsBox>[0]) => {
      const end = Date.now() + 4;
      while (Date.now() < end) {
        // busy: the page's second pass is slow
      }
      return real.RightsBox(props);
    },
  };
});

describe('a scene is read when its page has drawn everything', () => {
  it('reads the permissions of a person’s tab, drawn after the page stood still for 40 ms', async () => {
    const scene = resolveDrawn(WALKS, SCREENS).get('admin-staff:staff-5-permissions') as DrawnScene;
    const words = await drawnSceneWords(scene, 'vi');
    expect(words).toContain('checkbox "Xem khách hàng" unchecked');
    expect(words).toContain('checkbox "Xem sản phẩm" checked');
  }, 30_000);
});
