import { MantineProvider } from '@mantine/core';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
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
});
