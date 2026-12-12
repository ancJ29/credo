import { MantineProvider } from '@mantine/core';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import userEvent from '@testing-library/user-event';
import { PageHeader, type RecordCard } from './PageHeader';
import { drawInFrame } from '../../../tests/frame';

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

  it('a record’s status is a chip beside the title, in the one heading', () => {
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

  it('a subtitle is the line under the title, in the same block', () => {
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

  it('with its acts beside, the title and the acts are still drawn, the acts after the title', () => {
    render(
      <MantineProvider env="test">
        <PageHeader title="Staff" actions={<button>Add</button>} actsBeside />
      </MantineProvider>,
    );

    const acts = screen.getByRole('button', { name: 'Add' }).parentElement!;
    expect(
      acts.previousElementSibling?.contains(screen.getByRole('heading', { name: 'Staff' })),
    ).toBe(true);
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

  it('given a way back, a PC draws it as a link above the title, with the acts beside the title and its picture before it', () => {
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

  it('on a phone the way back, the title and the main act are one 44 px title row, and the PC acts are not drawn twice', () => {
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

  it('on a phone the status, the line and the acts without a phone act stay under the title row, the title not drawn again', () => {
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

  it('on a phone a way back with nothing else to say is the title row alone, and with a picture it stays a link above', () => {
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

  it('a tab page’s title is the list title’s size on a phone, and the page title’s at a PC or when it is a form’s', () => {
    const size = () =>
      screen.getByRole('heading', { name: 'Settings' }).getAttribute('style') ?? '';
    atWidth('phone');
    const tab = draw(<PageHeader title="Settings" level="list" />);
    expect(size()).toContain('--title-fz: 1.625rem');
    tab.unmount();
    const form = draw(<PageHeader title="Settings" />);
    expect(size()).not.toContain('--title-fz: 1.625rem');
    form.unmount();
    atWidth('wide');
    draw(<PageHeader title="Settings" level="list" />);
    expect(size()).not.toContain('--title-fz: 1.625rem');
  });

  it('on a phone a title row with a way back takes the size of its page’s level, not of the way back', () => {
    atWidth('phone');
    const list = draw(
      <PageHeader title="Products" level="list" back={{ href: '/more', children: 'More' }} />,
    );
    expect(screen.getByRole('heading', { name: 'Products' }).getAttribute('style')).toContain(
      '--title-fz: 1.625rem',
    );
    list.unmount();
    draw(<PageHeader title="Password" back={{ href: '/more', children: 'More' }} />);
    expect(
      screen.getByRole('heading', { name: 'Password' }).getAttribute('style') ?? '',
    ).not.toContain('--title-fz: 1.625rem');
  });

  it('on a phone a page with no way back of its own but a phone’s draws it before its title, its line and acts under the row', () => {
    atWidth('phone');
    draw(
      <PageHeader
        title="Settings"
        level="list"
        subtitle="Company"
        phoneBack={{ to: '/more', label: 'More', words: 'More' }}
      />,
    );

    expect(screen.getByRole('link', { name: 'More' }).getAttribute('href')).toBe('/more');
    expect(screen.getAllByRole('heading', { name: 'Settings' })).toHaveLength(1);
    expect(screen.getByText('Company')).toBeDefined();
  });

  it('a page’s own way back wins over the phone’s, and a PC draws neither above the title', () => {
    atWidth('phone');
    const own = draw(
      <PageHeader
        title="Products"
        back={{ href: '/menu', children: 'Menu' }}
        phoneBack={{ to: '/more', label: 'More', words: 'More' }}
      />,
    );
    expect(screen.queryByRole('link', { name: 'More' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Menu' })).toBeDefined();
    own.unmount();
    atWidth('wide');
    draw(<PageHeader title="Products" phoneBack={{ to: '/more', label: 'More', words: 'More' }} />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('titleless draws what stands under a title already drawn, and only a chip or tags in place of its heading', () => {
    draw(<PageHeader title="Hidden" titleless subtitle="Line" tags={<i data-testid="tag" />} />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.getByText('Line')).toBeDefined();
    expect(screen.getByTestId('tag')).toBeDefined();
  });

  it('titleless with a chip alone draws the chip, and with only a line draws only the line', () => {
    const chip = draw(<PageHeader title="Hidden" titleless status="inactive" />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(document.querySelector('[data-status="inactive"]')).not.toBeNull();
    chip.unmount();
    draw(<PageHeader title="Hidden" titleless subtitle="Only a line" />);
    expect(screen.getByText('Only a line')).toBeDefined();
    expect(document.querySelector('[data-status]')).toBeNull();
  });

  it('review break 5: drawn in a frame whose window is a phone’s, the way back and the title are the one title row though the page’s window is a PC’s', () => {
    const { body, leave } = drawInFrame(
      <PageHeader title="Add passkey" back={{ href: '/more', children: 'More' }} />,
      true,
    );

    const row = within(body)
      .getByRole('heading', { name: 'Add passkey' })
      .closest('.mantine-Group-root');
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByRole('link', { name: 'More' })).toBeDefined();
    leave();
  });

  describe('a record’s card on a phone', () => {
    const edit = (editing: boolean) => ({
      editing,
      edit: 'Edit',
      stop: 'Cancel',
      onEdit: vi.fn(),
      onStop: vi.fn(),
    });
    const card = (over: Partial<RecordCard> = {}): RecordCard => ({
      code: 'EMP-0002',
      words: 'Bob',
      unit: { department: 'Sales', slot: 2, position: 'Driver' },
      parent: 'Staff',
      edit: edit(false),
      ...over,
    });
    const drawn = (props: Partial<Parameters<typeof PageHeader>[0]> = {}) => {
      atWidth('phone');
      return draw(
        <PageHeader
          title="Bob Smith"
          back={{ href: '/staff', children: 'Back to staff' }}
          card={card()}
          status="active"
          lead={<span data-testid="pic" />}
          {...props}
        />,
      );
    };

    it('is the title row over the lead block: the way back named for a reader and worded by the list, the pencil at its end, no title in the row', () => {
      drawn();

      const back = screen.getByRole('link', { name: 'Back to staff' });
      expect(back.textContent).toBe('Staff');
      const pencil = screen.getByRole('button', { name: 'Edit' });
      const row = back.closest('.mantine-Group-root')!.parentElement!;
      expect(row.contains(pencil)).toBe(true);
      expect(row.contains(screen.getByRole('heading', { name: 'Bob Smith' }))).toBe(false);
      expect(screen.getAllByRole('heading', { name: 'Bob Smith' })).toHaveLength(1);
      expect(screen.getByTestId('pic')).toBeTruthy();
    });

    it('draws the code in the code face after the words, and the unit’s words below; no chip for "active"', () => {
      drawn();

      const code = screen.getByText('EMP-0002');
      expect(code.getAttribute('style')).toContain('font-family');
      expect(code.parentElement?.textContent).toBe('Bob · EMP-0002');
      expect(screen.getByText('Sales').getAttribute('style')).toContain('var(--credo-dept-2)');
      expect(screen.getByText('Sales').parentElement?.textContent).toBe('Sales · Driver');
      expect(document.querySelector('[data-status]')).toBeNull();
    });

    it('a locked one has its chip', () => {
      drawn({ status: 'inactive' });

      expect(document.querySelector('[data-status="inactive"]')).not.toBeNull();
    });

    it('while editing the row ends in "Cancel", a quiet button, and a press stops', async () => {
      const editing = edit(true);
      drawn({ card: card({ edit: editing }) });

      expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
      const stop = screen.getByRole('button', { name: 'Cancel' });
      expect(stop.getAttribute('data-meaning')).toBe('quiet');
      await userEvent.click(stop);
      expect(editing.onStop).toHaveBeenCalledOnce();
    });

    it('the pencil starts the edit', async () => {
      const reading = edit(false);
      drawn({ card: card({ edit: reading }) });

      await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
      expect(reading.onEdit).toHaveBeenCalledOnce();
    });

    it('with no edit the row has no act, and with no words or unit the line is the code alone', () => {
      drawn({ card: card({ edit: undefined, words: '', unit: undefined }) });

      expect(screen.queryByRole('button')).toBeNull();
      expect(screen.getByText('EMP-0002').parentElement?.textContent).toBe('EMP-0002');
    });

    it('with no code, no words and no unit there is no line under the title', () => {
      drawn({
        card: card({ code: undefined, words: undefined, unit: undefined, edit: undefined }),
      });

      expect(document.body.textContent).not.toContain('·');
      expect(screen.queryByText('EMP-0002')).toBeNull();
    });

    it('a record named by its number has no code: its line is its words alone, no code face and no dot, and its chip stands beside the title', () => {
      drawn({
        title: 'Đơn hàng DH-00015',
        status: 'draft',
        lead: undefined,
        card: card({ code: undefined, words: 'Anh Tuấn', unit: undefined, edit: undefined }),
      });

      const line = screen.getByText('Anh Tuấn');
      expect(line.textContent).toBe('Anh Tuấn');
      expect(line.querySelector('[style*="font-family"]')).toBeNull();
      expect(line.parentElement?.textContent).not.toContain('·');
      const title = screen.getByRole('heading', { name: 'Đơn hàng DH-00015' });
      expect(document.querySelector('[data-status="draft"]')!.parentElement).toBe(
        title.parentElement,
      );
    });

    it('is not drawn from 768: the way back is a link above the title, as without a card', () => {
      draw(
        <PageHeader
          title="Bob Smith"
          back={{ href: '/staff', children: 'Back to staff' }}
          card={card()}
          subtitle="EMP-0002"
        />,
      );

      expect(screen.getByRole('heading', { name: 'Bob Smith' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    });
  });
});
