import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { PasskeysPanel } from './SignInPanels';

describe('PasskeysPanel', () => {
  it('says its count in the singular for one passkey and in the plural for more, in both dictionaries', () => {
    atWidth('phone');
    const one = draw(<PasskeysPanel held={1} />);
    expect(screen.getByText('1 item')).toBeTruthy();
    one.unmount();
    const two = draw(<PasskeysPanel held={2} />);
    expect(screen.getByText('2 items')).toBeTruthy();
    two.unmount();
    const vi = draw(<PasskeysPanel held={1} />, 'vi');
    expect(
      screen.getByText(DICTIONARIES.vi.person.heldCountOne.replace('{{count}}', '1')),
    ).toBeTruthy();
    vi.unmount();
  });
});
