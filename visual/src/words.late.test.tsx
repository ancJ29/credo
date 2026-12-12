import { SCREENS } from '@credo/ui/mock';
import { describe, expect, it, vi } from 'vitest';
import { resolveDrawn, WALKS, type DrawnScene } from './walks';
import { drawnSceneWords } from './words';

/** Each right's choice takes 4 ms to draw, as a runner several times slower than a laptop takes. */
vi.mock('../../ui/src/components/atoms/PermissionChoice', async (original) => {
  const real = await original<typeof import('../../ui/src/components/atoms/PermissionChoice')>();
  return {
    ...real,
    PermissionChoice: (props: Parameters<typeof real.PermissionChoice>[0]) => {
      const end = Date.now() + 4;
      while (Date.now() < end) {
        // busy: the page's second pass is slow
      }
      return real.PermissionChoice(props);
    },
  };
});

describe('a scene is read when its page has drawn everything', () => {
  it('reads the permissions of a closed fold, drawn after the page stood still for 40 ms', async () => {
    const scene = resolveDrawn(WALKS, SCREENS).get('admin-staff:staff-5-permissions') as DrawnScene;
    const words = await drawnSceneWords(scene, 'vi');
    expect(words).toContain('region: Xem khách hàng');
    expect(words).toContain('region: Xem sản phẩm');
  }, 30_000);
});
