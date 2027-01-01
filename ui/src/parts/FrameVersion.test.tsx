import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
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

  it('says when the page was built after the code, the whole date', () => {
    const at = new Date(2026, 11, 29, 17, 2);
    const meta = document.head.appendChild(document.createElement('meta'));
    meta.name = 'credo-built-at';
    meta.content = at.toISOString();

    const vietnamese = draw(<FrameVersion build={COMMIT} />, 'vi');
    expect(screen.getByText('Phiên bản 6165041 · 17:02, 29/12/2026')).toBeTruthy();
    vietnamese.unmount();
    const english = draw(<FrameVersion build="dev" />);
    expect(screen.getByText('Version dev · 17:02, 29 Dec 2026')).toBeTruthy();
    english.unmount();

    meta.content = 'no time';
    draw(<FrameVersion build={COMMIT} />, 'vi');
    expect(screen.getByText('Phiên bản 6165041')).toBeTruthy();
  });

  afterEach(() => {
    document.querySelector('meta[name="credo-built-at"]')?.remove();
  });
});
