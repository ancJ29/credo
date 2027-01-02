import { cleanup, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { PhotoGap } from './PhotoGap';

const words = DICTIONARIES.vi.orders;

describe('the place of a photo with no picture', () => {
  it('says why in one line, says nothing while that is asked, and is no press', () => {
    for (const [kind, said] of [
      ['old', words.photoOld],
      ['none', words.photoNone],
      [undefined, null],
    ] as const) {
      draw(<PhotoGap kind={kind} />, 'vi');
      expect(screen.queryByText(words.photoOld) !== null).toBe(said === words.photoOld);
      expect(screen.queryByText(words.photoNone) !== null).toBe(said === words.photoNone);
      expect(screen.queryByRole('button')).toBeNull();
      cleanup();
    }
  });
});
