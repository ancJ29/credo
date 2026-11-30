import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { SettingsSection } from './SettingsSection';

describe('SettingsSection', () => {
  it('draws its title as a level-3 heading over what it holds, with no line when none is given', () => {
    draw(
      <SettingsSection title="Languages">
        <p>Inside</p>
      </SettingsSection>,
    );

    const heading = screen.getByRole('heading', { name: 'Languages', level: 3 });
    const section = heading.closest('section');
    expect(section?.textContent).toContain('Inside');
    expect(section?.querySelector('p.mantine-Text-root')).toBeNull();
    expect(heading.parentElement?.getAttribute('data-beside')).toBeNull();
  });

  it('draws its line dimmed under the title, and marks the head `beside` only when asked', () => {
    const plain = draw(
      <SettingsSection title="Numbering" line="How numbers are written">
        <p>Inside</p>
      </SettingsSection>,
    );
    const line = screen.getByText('How numbers are written');
    expect(line.getAttribute('style')).toContain('dimmed');
    expect(line.parentElement?.getAttribute('data-beside')).toBeNull();
    plain.unmount();

    draw(
      <SettingsSection title="Numbering" line="How numbers are written" beside>
        <p>Inside</p>
      </SettingsSection>,
    );
    expect(
      screen.getByText('How numbers are written').parentElement?.getAttribute('data-beside'),
    ).toBe('true');
  });
});
