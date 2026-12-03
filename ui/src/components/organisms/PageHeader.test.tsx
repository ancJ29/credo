import { MantineProvider } from '@mantine/core';
import { render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import { PageHeader } from './PageHeader';

describe('PageHeader', () => {
  it('draws its title as the page’s heading', () => {
    render(
      <MantineProvider env="test">
        <PageHeader title="Staff" />
      </MantineProvider>,
    );

    expect(screen.getByRole('heading', { name: 'Staff', level: 2 })).toBeDefined();
  });

  it('draws what acts on the page beside it', () => {
    render(
      <MantineProvider env="test">
        <PageHeader title="Staff" actions={<button>Add</button>} />
      </MantineProvider>,
    );

    expect(screen.getByRole('button', { name: 'Add' })).toBeDefined();
  });

  it('222 case 12: a record’s status is a chip beside the title, in the one heading', () => {
    render(
      <MantineProvider env="test">
        <PageHeader title="Staff member" status="inactive" actions={<button>Edit</button>} />
      </MantineProvider>,
    );

    const title = screen.getByRole('heading', { name: 'Staff member', level: 2 });
    const chip = document.querySelector('[data-status="inactive"]')!;
    expect(chip).not.toBeNull();
    expect(chip.parentElement).toBe(title.parentElement);
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDefined();
  });

  it('222 case 12: a subtitle is the line under the title, in the same block', () => {
    render(
      <MantineProvider env="test">
        <PageHeader title="Staff member" subtitle="NV-001" />
      </MantineProvider>,
    );

    const title = screen.getByRole('heading', { name: 'Staff member', level: 2 });
    const line = screen.getByText('NV-001');
    expect(title.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(line.parentElement).toBe(title.parentElement);
  });

  it('with its acts beside, the acts keep the title’s line on a phone (a class of their own says so)', () => {
    render(
      <MantineProvider env="test">
        <PageHeader title="Staff" actions={<button>Add</button>} actsBeside />
      </MantineProvider>,
    );

    expect(screen.getByRole('button', { name: 'Add' }).parentElement!.className).toContain(
      'beside',
    );
  });

  it('the title block and the acts are two units: a wrap puts the acts under the whole block, the line with its title', () => {
    render(
      <MantineProvider env="test">
        <PageHeader title="Staff member" subtitle="NV-001" actions={<button>Edit</button>} />
      </MantineProvider>,
    );

    const title = screen.getByRole('heading', { name: 'Staff member' });
    const edit = screen.getByRole('button', { name: 'Edit' });
    const block = title.parentElement!;
    expect(block.contains(screen.getByText('NV-001'))).toBe(true);
    expect(block.contains(edit)).toBe(false);
    // The two are siblings in one wrapping row: the block, then the acts.
    expect(block.nextElementSibling?.contains(edit)).toBe(true);
    expect(block.parentElement).toBe(block.nextElementSibling?.parentElement);
  });

  it('a lead stands before the title and the tags after it, before the status chip; the acts stay beside the title', () => {
    render(
      <MantineProvider env="test">
        <PageHeader
          title="Staff member"
          lead={<span data-testid="lead" />}
          tags={<span data-testid="tag" />}
          status="active"
          subtitle="NV-001"
          actions={<button>Edit</button>}
        />
      </MantineProvider>,
    );

    const title = screen.getByRole('heading', { name: 'Staff member', level: 2 });
    const follows = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(screen.getByTestId('lead'), title)).toBe(true);
    expect(follows(title, screen.getByTestId('tag'))).toBe(true);
    expect(
      follows(screen.getByTestId('tag'), document.querySelector('[data-status="active"]')!),
    ).toBe(true);
    expect(follows(title, screen.getByRole('button', { name: 'Edit' }))).toBe(true);
    expect(follows(screen.getByText('NV-001'), screen.getByRole('button', { name: 'Edit' }))).toBe(
      true,
    );
  });

  it('tags with no status still stand after the title', () => {
    render(
      <MantineProvider env="test">
        <PageHeader title="Staff member" tags={<span data-testid="tag" />} />
      </MantineProvider>,
    );

    expect(screen.getByTestId('tag').parentElement).toBe(
      screen.getByRole('heading', { name: 'Staff member' }).parentElement,
    );
  });

  // jsdom evaluates no stylesheet, so the rule is read from the file: on a tablet the title block's 14rem basis belongs to the row alone, since in the page's column it would be a 14rem height under the title.
  it('gives the tablet title block its flex basis only inside the row, never in the page’s column', () => {
    const css = readFileSync(
      resolve(process.cwd(), 'src/components/organisms/PageHeader.module.css'),
      'utf8',
    );
    const tablet = css.slice(css.indexOf('@media (min-width: 48em)'));

    expect(tablet).toContain('.row > .text {');
    expect(tablet).not.toMatch(/^\s*\.text \{/m);
  });

  it('3: given a way back, a PC draws it as a link above the title, with the acts beside the title and its picture before it', () => {
    draw(
      <PageHeader
        title="Add passkey"
        back={{ href: '/more', children: 'More' }}
        actions={<button>Add</button>}
        lead={<span data-testid="pic" />}
        phoneAct={<button>Phone add</button>}
      />,
    );

    const link = screen.getByRole('link', { name: 'More' });
    const title = screen.getByRole('heading', { name: 'Add passkey' });
    expect(link.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add' })).toBeDefined();
    expect(screen.getByTestId('pic')).toBeDefined();
  });

  it('3: on a phone the way back, the title and the main act are one 44 px title row, and the PC acts are not drawn twice', () => {
    atWidth('phone');
    draw(
      <PageHeader
        title="Add passkey"
        back={{ href: '/more', children: 'More' }}
        actions={<button>Add</button>}
        phoneAct={<button>Phone add</button>}
      />,
    );

    const title = screen.getByRole('heading', { name: 'Add passkey' });
    const row = title.closest('.mantine-Group-root')!.parentElement!;
    expect(within(row).getByRole('link', { name: 'More' })).toBeDefined();
    expect(within(row).getByRole('button', { name: 'Phone add' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
    expect(screen.getAllByRole('heading')).toHaveLength(1);
  });

  it('3: on a phone the status, the line and the acts without a phone act stay under the title row, the title not drawn again', () => {
    atWidth('phone');
    draw(
      <PageHeader
        title="Staff member"
        back={{ href: '/staff', children: 'Staff' }}
        subtitle="NV-001"
        status="inactive"
        actions={<button>Edit</button>}
      />,
    );

    expect(screen.getAllByRole('heading', { name: 'Staff member' })).toHaveLength(1);
    expect(screen.getByText('NV-001')).toBeDefined();
    expect(document.querySelector('[data-status="inactive"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDefined();
  });

  it('3: on a phone a way back with nothing else to say is the title row alone, and with a picture it stays a link above', () => {
    atWidth('phone');
    const bare = draw(
      <PageHeader title="Add passkey" back={{ href: '/more', children: 'More' }} />,
    );
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    bare.unmount();
    draw(
      <PageHeader
        title="Staff member"
        back={{ href: '/staff', children: 'Staff' }}
        lead={<span data-testid="pic" />}
      />,
    );
    expect(screen.getByRole('link', { name: 'Staff' }).textContent).toBe('Staff');
    expect(screen.getByTestId('pic')).toBeDefined();
  });

  it('3: titleless draws what stands under a title already drawn, and only a chip or tags in place of its heading', () => {
    draw(<PageHeader title="Hidden" titleless subtitle="Line" tags={<i data-testid="tag" />} />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByText('Line')).toBeDefined();
    expect(screen.getByTestId('tag')).toBeDefined();
  });

  it('3: titleless with a chip alone draws the chip, and with only a line draws only the line', () => {
    const chip = draw(<PageHeader title="Hidden" titleless status="inactive" />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(document.querySelector('[data-status="inactive"]')).not.toBeNull();
    chip.unmount();
    draw(<PageHeader title="Hidden" titleless subtitle="Only a line" />);
    expect(screen.getByText('Only a line')).toBeDefined();
    expect(document.querySelector('[data-status]')).toBeNull();
  });
});
