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
  });

  it('draws its line dimmed under the title', () => {
    draw(
      <SettingsSection title="Numbering" line="How numbers are written">
        <p>Inside</p>
      </SettingsSection>,
    );
    const line = screen.getByText('How numbers are written');
    expect(line.getAttribute('style')).toContain('dimmed');
  });

  it('marks the section `split` only when asked, its head and its body the two areas of the grid', () => {
    const plain = draw(
      <SettingsSection title="Numbering" line="How">
        <p>Inside</p>
      </SettingsSection>,
    );
    expect(
      screen.getByRole('heading', { level: 3 }).closest('section')?.dataset.split,
    ).toBeUndefined();
    plain.unmount();

    draw(
      <SettingsSection title="Numbering" line="How" split>
        <p>Inside</p>
      </SettingsSection>,
    );
    const section = screen.getByRole('heading', { level: 3 }).closest('section');
    expect(section?.dataset.split).toBe('true');
    expect(section?.children).toHaveLength(2);
    expect(section?.children[0]?.textContent).toContain('Numbering');
    expect(section?.children[1]?.textContent).toBe('Inside');
  });

  it('marks the section `wide` only with `split`, and a section drawn without it carries no such mark', () => {
    const alone = draw(
      <SettingsSection title="Numbering" wide>
        <p>Inside</p>
      </SettingsSection>,
    );
    expect(
      screen.getByRole('heading', { level: 3 }).closest('section')?.dataset.wide,
    ).toBeUndefined();
    alone.unmount();

    const plain = draw(
      <SettingsSection title="Numbering" split>
        <p>Inside</p>
      </SettingsSection>,
    );
    expect(
      screen.getByRole('heading', { level: 3 }).closest('section')?.dataset.wide,
    ).toBeUndefined();
    plain.unmount();

    draw(
      <SettingsSection title="Numbering" split wide>
        <p>Inside</p>
      </SettingsSection>,
    );
    expect(screen.getByRole('heading', { level: 3 }).closest('section')?.dataset.wide).toBe('true');
  });

  it('draws a `split` section with the same marks as before `wide` came, apart from the mark it adds', () => {
    draw(
      <SettingsSection title="Numbering" line="How" split>
        <p>Inside</p>
      </SettingsSection>,
    );
    const section = screen.getByRole('heading', { level: 3 }).closest('section');
    expect(section?.getAttributeNames().sort()).toEqual(['class', 'data-split']);
  });

  it('draws no title where the page’s own says it, only its line and what it holds', () => {
    draw(
      <SettingsSection split line="Other devices are signed out">
        <p>Inside</p>
      </SettingsSection>,
    );

    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByText('Other devices are signed out')).toBeDefined();
    expect(screen.getByText('Inside')).toBeDefined();
  });

  it('carries the id it is given, so an address’s `#` can bring it into view, and none otherwise', () => {
    draw(
      <SettingsSection title="Own" id="own">
        <p>Inside</p>
      </SettingsSection>,
    );
    expect(screen.getByRole('heading', { name: 'Own' }).closest('section')?.id).toBe('own');
  });

  it('draws no id where none is given', () => {
    draw(
      <SettingsSection title="Plain">
        <p>Inside</p>
      </SettingsSection>,
    );
    expect(
      screen.getByRole('heading', { name: 'Plain' }).closest('section')?.hasAttribute('id'),
    ).toBe(false);
  });
});
