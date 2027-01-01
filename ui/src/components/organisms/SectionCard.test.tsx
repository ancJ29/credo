import { MantineProvider } from '@mantine/core';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { atWidth } from '../../../tests/width';
import { RecordSections, SectionCard } from './SectionCard';

describe('SectionCard', () => {
  it('draws its title and its content in a bordered section', () => {
    render(
      <MantineProvider env="test">
        <SectionCard icon={<svg />} title="Basics">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    const section = screen.getByRole('heading', { name: 'Basics' }).closest('section');
    expect(section).not.toBeNull();
    expect(section?.getAttribute('data-with-border')).toBe('true');
    expect(section?.textContent).toContain('Inside');
  });

  it('draws a figure at the end of a phone’s open row, and the title as before without one', () => {
    atWidth('phone');
    const drawn = (figure?: string) =>
      render(
        <MantineProvider env="test">
          <SectionCard record title="Goods" figure={figure}>
            <p>Inside</p>
          </SectionCard>
        </MantineProvider>,
      );
    const title = () => screen.getByRole('heading', { name: 'Goods', level: 3 });
    const plain = drawn();
    // the title stands on the section itself, no row around it
    expect(title().parentElement!.tagName).toBe('SECTION');
    plain.unmount();

    drawn('134 cái');
    expect(title().parentElement!.textContent).toBe('Goods134 cái');
    expect(title().parentElement!.tagName).not.toBe('SECTION');
  });

  it('with no icon draws its title alone, no tile', () => {
    render(
      <MantineProvider env="test">
        <SectionCard title="Basics">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    expect(screen.queryByTestId('section-icon')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Basics', level: 3 })).toBeTruthy();
  });

  it('draws a record’s own name as written, and without `asWritten` the title in capitals as before', () => {
    const drawn = (asWritten?: boolean) =>
      render(
        <MantineProvider env="test">
          <SectionCard title="Cô Hạnh" asWritten={asWritten}>
            <p>Inside</p>
          </SectionCard>
        </MantineProvider>,
      );
    const title = () => screen.getByRole('heading', { name: 'Cô Hạnh', level: 3 });
    const named = drawn(true);
    expect(title().getAttribute('style')).not.toContain('uppercase');
    named.unmount();
    drawn();
    expect(title().getAttribute('style')).toContain('uppercase');
  });

  it('shows its icon in a grey tile and its title small, semibold, in capitals', () => {
    render(
      <MantineProvider env="test">
        <SectionCard icon={<svg data-testid="glyph" />} title="Basics">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    const tile = screen.getByTestId('section-icon');
    expect(tile.getAttribute('style')).toContain('var(--mantine-color-gray-');
    expect(tile.contains(screen.getByTestId('glyph'))).toBe(true);
    const title = screen.getByRole('heading', { name: 'Basics', level: 3 });
    expect(title.getAttribute('style')).toContain('text-transform: uppercase');
    expect(title.getAttribute('style')).toContain('--title-fz: var(--mantine-font-size-xs)');
    expect(title.getAttribute('style')).toContain('font-weight: 600');
    expect(screen.getByText('Inside')).toBeTruthy();
  });

  it('a record’s section on a phone is the register’s open row: its title in sentence case, still a level-3 heading, a thin line under it, no fold, no small capitals, no tile', () => {
    atWidth('phone');
    render(
      <MantineProvider env="test">
        <SectionCard record icon={<svg />} title="Contact">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    const title = screen.getByRole('heading', { name: 'Contact', level: 3 });
    expect(title.getAttribute('style') ?? '').not.toContain('text-transform: uppercase');
    expect(title.getAttribute('style')).toContain('font-weight');
    const section = title.closest('section')!;
    expect(section.getAttribute('data-with-border')).toBeNull();
    expect(section.getAttribute('style')).toContain('border-bottom: 1px solid var(--credo-border)');
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByTestId('section-icon')).toBeNull();
    expect(screen.getByText('Inside')).toBeTruthy();
  });

  it('given `unlined`, a record’s open row on a phone draws no line under it: what it holds ends in its own', () => {
    atWidth('phone');
    render(
      <MantineProvider env="test">
        <SectionCard record unlined title="Rights">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    const section = screen.getByRole('heading', { name: 'Rights', level: 3 }).closest('section')!;
    expect(section.getAttribute('style') ?? '').not.toContain('border-bottom');
  });

  it('a plain section keeps its small grey capitals on a phone', () => {
    atWidth('phone');
    render(
      <MantineProvider env="test">
        <SectionCard plain title="Contact">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    const title = screen.getByRole('heading', { name: 'Contact', level: 3 });
    expect(title.getAttribute('style')).toContain('text-transform: uppercase');
  });

  it('a record’s section from 768 is the card as any other', () => {
    render(
      <MantineProvider env="test">
        <SectionCard record icon={<svg />} title="Contact">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    expect(
      screen
        .getByRole('heading', { name: 'Contact' })
        .closest('section')
        ?.getAttribute('data-with-border'),
    ).toBe('true');
    expect(screen.getByTestId('section-icon')).toBeTruthy();
  });

  it('given `bare` on a phone, it is open with no title and ends with the register’s thin line', () => {
    atWidth('phone');
    render(
      <MantineProvider env="test">
        <SectionCard fold bare icon={<svg />} title="Sign-in">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    expect(screen.queryByText('Sign-in')).toBeNull();
    expect(screen.getByText('Inside').closest('section')?.getAttribute('style')).toContain(
      'border-bottom: 1px solid var(--credo-border)',
    );
  });

  it('given `plain`, it is drawn plain at every width: no border, no tile, for a section inside a frame already', () => {
    render(
      <MantineProvider env="test">
        <SectionCard plain icon={<svg />} title="Contact">
          <p>Inside</p>
        </SectionCard>
      </MantineProvider>,
    );

    expect(
      screen
        .getByRole('heading', { name: 'Contact' })
        .closest('section')
        ?.getAttribute('data-with-border'),
    ).toBeNull();
    expect(screen.queryByTestId('section-icon')).toBeNull();
    expect(screen.getByText('Inside')).toBeTruthy();
  });

  describe('given `fold`, on a phone', () => {
    const drawn = (
      inside: boolean,
      props: {
        editing?: boolean;
        folding?: boolean;
        failed?: boolean;
        line?: string;
        id?: string | true;
      },
    ) => {
      atWidth('phone');
      const card = (
        <SectionCard
          fold={props.id ?? 'contacts'}
          failed={props.failed}
          line={props.line}
          title="Contact"
        >
          <p>Inside</p>
        </SectionCard>
      );
      render(
        <MantineProvider env="test">
          {inside ? (
            <RecordSections
              editing={props.editing ?? false}
              foldEditing={props.folding}
              keptOpen={['note']}
              nothing="Nothing yet"
            >
              {card}
            </RecordSections>
          ) : (
            card
          )}
        </MantineProvider>,
      );
    };
    const press = () =>
      within(screen.getByRole('heading', { name: /^Contact/ })).queryByRole('button');

    it('inside `RecordSections` it is folded with its grey line', () => {
      drawn(true, { line: 'Held' });
      expect(press()?.getAttribute('aria-expanded')).toBe('false');
      expect(screen.getByText('Held')).toBeTruthy();
    });

    it('an empty line is the `nothing` words, in italic', () => {
      drawn(true, { line: '' });
      expect(screen.getByText('Nothing yet').getAttribute('style') ?? '').toContain('italic');
    });

    it('while editing it is open with no arrow', () => {
      drawn(true, { editing: true, line: 'Held' });
      expect(press()).toBeNull();
      expect(screen.getByText('Inside')).toBeTruthy();
    });

    it('while editing, told to fold the edit, it stays folded until pressed', async () => {
      drawn(true, { editing: true, folding: true, line: 'Held' });
      expect(press()?.getAttribute('aria-expanded')).toBe('false');
      await userEvent.click(press()!);
      expect(press()?.getAttribute('aria-expanded')).toBe('true');
    });

    it('while the edit is folded, a section told `failed` is open, and the person may close it', async () => {
      drawn(true, { editing: true, folding: true, failed: true, line: 'Held' });
      expect(press()?.getAttribute('aria-expanded')).toBe('true');
      await userEvent.click(press()!);
      expect(press()?.getAttribute('aria-expanded')).toBe('false');
    });

    it('open where a save changed it, by its id', () => {
      drawn(true, { id: 'note', line: 'Held' });
      expect(press()?.getAttribute('aria-expanded')).toBe('true');
    });

    it('a fold with no id is never kept open', () => {
      drawn(true, { id: true, line: 'Held' });
      expect(press()?.getAttribute('aria-expanded')).toBe('false');
    });

    it('outside `RecordSections` nothing is edited or kept, and an empty line has no words', () => {
      drawn(false, { id: 'note', line: '' });
      expect(press()?.getAttribute('aria-expanded')).toBe('false');
      expect(screen.queryByText('Nothing yet')).toBeNull();
    });

    it('the line is drawn while folded and left out where a save opened the row', () => {
      atWidth('phone');
      render(
        <MantineProvider env="test">
          <RecordSections editing={false} keptOpen={['note']} nothing="Chưa có">
            <SectionCard fold="note" line="Giao hàng buổi sáng" title="Ghi chú">
              <p>Giao hàng buổi sáng</p>
            </SectionCard>
            <SectionCard fold="phone" line="0908 220 002" title="Điện thoại">
              <p>0908 220 002</p>
            </SectionCard>
          </RecordSections>
        </MantineProvider>,
      );
      expect(screen.getAllByText('Giao hàng buổi sáng')).toHaveLength(1);
      expect(screen.getAllByText('0908 220 002')).toHaveLength(2);
    });

    it('given `call`, a folded row draws the call link beside its number', () => {
      atWidth('phone');
      render(
        <MantineProvider env="test">
          <RecordSections editing={false}>
            <SectionCard
              fold="phone"
              line="0908 220 002"
              title="Điện thoại"
              call={{ label: 'Gọi 0908 220 002', href: 'tel:0908220002' }}
            >
              <p>0908 220 002</p>
            </SectionCard>
          </RecordSections>
        </MantineProvider>,
      );
      expect(screen.getByRole('link', { name: 'Gọi 0908 220 002' }).getAttribute('href')).toBe(
        'tel:0908220002',
      );
    });

    it('given no line, it has none', () => {
      drawn(true, {});
      expect(screen.queryByText('Nothing yet')).toBeNull();
    });
  });
});
