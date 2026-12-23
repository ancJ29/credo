import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { Fold } from '../atoms/Fold';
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

  it('draws exactly the same markup with `fold` as without it from 768', () => {
    const plain = draw(
      <SettingsSection title="Numbering" line="How" split>
        <p>Inside</p>
      </SettingsSection>,
    );
    const was = plain.container.innerHTML;
    plain.unmount();
    const folded = draw(
      <SettingsSection title="Numbering" line="How" split fold={{ line: 'Held' }}>
        <p>Inside</p>
      </SettingsSection>,
    );
    expect(folded.container.innerHTML).toBe(was);
  });

  it('on a phone with `fold` draws a closed fold, its title the press and its line what it holds', () => {
    atWidth('phone');
    draw(
      <SettingsSection title="Numbering" id="num" fold={{ line: 'First code: A-1' }}>
        <p>Inside</p>
      </SettingsSection>,
    );
    const press = screen.getByRole('button', { name: 'Numbering' });
    expect(press.getAttribute('aria-expanded')).toBe('false');
    expect(press.textContent).toContain('First code: A-1');
    expect(press.closest('section')?.id).toBe('num');
    fireEvent.click(press);
    expect(press.getAttribute('aria-expanded')).toBe('true');
  });

  it('on a phone, a section with `fold` and no title, or with no `fold`, is drawn as a plain section', () => {
    atWidth('phone');
    const bare = draw(
      <SettingsSection fold={{ line: 'Held' }}>
        <p>Inside</p>
      </SettingsSection>,
    );
    expect(screen.queryByRole('button')).toBeNull();
    bare.unmount();
    draw(
      <SettingsSection title="Numbering">
        <p>Inside</p>
      </SettingsSection>,
    );
    expect(screen.getByRole('heading', { name: 'Numbering' })).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('on a phone, `opens` opens the fold and it stays open when `opens` goes again', () => {
    atWidth('phone');
    const shown = draw(
      <SettingsSection title="Numbering" fold={{ line: 'Held' }}>
        <p>Inside</p>
      </SettingsSection>,
    );
    const open = () =>
      screen.getByRole('button', { name: 'Numbering' }).getAttribute('aria-expanded');
    expect(open()).toBe('false');
    shown.rerender(
      <SettingsSection title="Numbering" fold={{ line: 'Held', opens: true }}>
        <p>Inside</p>
      </SettingsSection>,
    );
    expect(open()).toBe('true');
    shown.rerender(
      <SettingsSection title="Numbering" fold={{ line: 'Held', opens: false }}>
        <p>Inside</p>
      </SettingsSection>,
    );
    expect(open()).toBe('true');
  });

  it('on a phone, a box being typed in keeps its focus when `opens` turns true', async () => {
    atWidth('phone');
    const section = (opens: boolean) => (
      <SettingsSection title="Numbering" fold={{ line: 'Held', opens }}>
        <input aria-label="Name" />
      </SettingsSection>
    );
    const shown = draw(section(false));
    fireEvent.click(screen.getByRole('button', { name: 'Numbering' }));
    const box = await screen.findByLabelText('Name');
    box.focus();
    expect(document.activeElement).toBe(box);
    shown.rerender(section(true));
    expect(screen.getByLabelText('Name')).toBe(box);
    expect(document.activeElement).toBe(box);
  });

  it('keeps what it holds as the width crosses the phone’s and back: a fold opened inside stays open', () => {
    atWidth('wide');
    const section = (
      <SettingsSection title="Numbering" fold={{ line: 'Held', opens: true }}>
        <Fold title="Advanced">
          <input aria-label="Name" />
        </Fold>
      </SettingsSection>
    );
    draw(section);
    const advanced = () => screen.getByRole('button', { name: 'Advanced' });
    fireEvent.click(advanced());
    expect(advanced().getAttribute('aria-expanded')).toBe('true');
    const box = screen.getByLabelText('Name');
    for (const width of ['phone', 'wide'] as const) {
      act(() => atWidth(width));
      expect(advanced().getAttribute('aria-expanded')).toBe('true');
      expect(screen.getByLabelText('Name')).toBe(box);
    }
  });
});
