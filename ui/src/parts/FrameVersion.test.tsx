import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { FrameVersion } from './FrameVersion';

const COMMIT = '6165041c0ffee0123456789abcdef0123456789a';

describe('FrameVersion', () => {
  it('says the version with the commit’s first seven characters, in the language shown, and dev as it is', () => {
    const vietnamese = draw(<FrameVersion build={COMMIT} />, 'vi');
    expect(screen.getByText('Phiên bản 6165041')).toBeTruthy();
    vietnamese.unmount();

    const english = draw(<FrameVersion build="dev" />);
    expect(screen.getByText('Version dev')).toBeTruthy();
    english.unmount();
  });
});
