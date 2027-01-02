import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { PasskeysPanel } from './SignInPanels';

const words = DICTIONARIES.en;

describe('PasskeysPanel', () => {
  it('holds the number as a plain field on a phone, and from the tablet in a card headed by its title', () => {
    atWidth('phone');
    const phone = draw(<PasskeysPanel held={2} />);
    expect(screen.queryByRole('heading', { name: words.person.passkeysTitle })).toBeNull();
    expect(screen.queryByRole('button', { name: words.person.passkeysTitle })).toBeNull();
    expect(screen.getByText('2')).toBeTruthy();
    phone.unmount();
    atWidth('wide');
    draw(<PasskeysPanel held={2} />);
    expect(screen.getByRole('heading', { name: words.person.passkeysTitle })).toBeTruthy();
  });
});
