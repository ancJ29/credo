import { MantineProvider } from '@mantine/core';
import { cleanup, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { atWidth } from '../../../tests/width';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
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

  it('draws the heading it is given with a way back too: the link, the phone’s title row and a record’s card', () => {
    const back = { href: '/staff', children: 'Back to staff' };
    const card = { parent: 'Staff' };
    for (const [width, props] of [
      ['wide', { back }],
      ['phone', { back }],
      ['phone', { back, card }],
    ] as const) {
      cleanup();
      atWidth(width);
      draw(<PageHeader title="Bob" heading={<b>drawn apart</b>} {...props} />);
      expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('drawn apart');
    }
  });

  it('draws a heading in place of its title’s words in the page’s heading', () => {
    draw(<PageHeader title="On the way, due today" heading={<b>drawn apart</b>} />);
    expect(screen.getByRole('heading', { level: 2 }).innerHTML).toBe('<b>drawn apart</b>');
  });

  it('an act at the title’s own line has the chip after the title where there is a status', () => {
    const first = draw(<PageHeader title="Order" headAct={<button>More</button>} />);
    expect(document.querySelector('[data-status]')).toBeNull();
    first.unmount();

    draw(<PageHeader title="Order" status="inactive" headAct={<button>More</button>} />);
    const chip = document.querySelector('[data-status="inactive"]')!;
    expect(chip.parentElement).toBe(screen.getByRole('heading', { name: 'Order' }).parentElement);
    expect(screen.getByRole('button', { name: 'More' })).toBeTruthy();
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

  it('a lead stands before the title and the status chip after it; the acts stay beside the title', () => {
    render(
      <MantineProvider env="test">
        <PageHeader
          title="Staff member"
          lead={<span data-testid="lead" />}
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
    expect(follows(title, document.querySelector('[data-status="active"]')!)).toBe(true);
    expect(follows(title, screen.getByRole('button', { name: 'Edit' }))).toBe(true);
    expect(follows(screen.getByText('NV-001'), screen.getByRole('button', { name: 'Edit' }))).toBe(
      true,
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
    const row = title.closest<HTMLElement>('[data-title-row]')!;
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

  it('a tag stands beside the title on a PC, with the way back above, and is not drawn in a phone’s title row; with none the heading is as before', () => {
    atWidth('wide');
    const pc = draw(
      <PageHeader title="Branding" tag="Root" back={{ href: '/clients/acme', children: 'Acme' }} />,
    );
    const title = screen.getByRole('heading', { name: 'Branding', level: 2 });
    expect(screen.getByText('Root')).toBeDefined();
    expect(title.parentElement).toBe(screen.getByText('Root').closest('.mantine-Group-root'));
    expect(screen.getByRole('link', { name: 'Acme' })).toBeDefined();
    pc.unmount();

    atWidth('phone');
    const phone = draw(
      <PageHeader title="Branding" tag="Root" back={{ href: '/clients/acme', children: 'Acme' }} />,
    );
    expect(screen.queryByText('Root')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Branding' })).toBeDefined();
    phone.unmount();

    atWidth('wide');
    draw(<PageHeader title="Branding" back={{ href: '/clients/acme', children: 'Acme' }} />);
    expect(screen.queryByText('Root')).toBeNull();
    expect(
      screen.getByRole('heading', { name: 'Branding' }).parentElement?.className,
    ).not.toContain('mantine-Group-root');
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
      .closest<HTMLElement>('[data-title-row]');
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
      const row = back.closest<HTMLElement>('[data-title-row]')!;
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
      expect(screen.getByText('Sales').parentElement?.parentElement?.textContent).toBe(
        'Sales · Driver',
      );
      expect(document.querySelector('[data-status]')).toBeNull();
    });

    it('a locked one has its chip on the unit’s line, under the code, not beside the name', () => {
      drawn({ status: 'inactive' });

      const chip = document.querySelector('[data-status="inactive"]')!;
      expect(document.querySelectorAll('[data-status="inactive"]')).toHaveLength(1);
      // the line is a paragraph, which holds no block: the chip is a span
      expect(chip.tagName).toBe('SPAN');
      expect(chip.parentElement!.textContent).toContain('Sales · Driver');
      expect(chip.parentElement).not.toBe(
        screen.getByRole('heading', { name: 'Bob Smith' }).parentElement,
      );
    });

    it('a locked one with no unit has its chip alone on that line', () => {
      drawn({ status: 'inactive', card: card({ unit: undefined, code: undefined, words: '' }) });

      expect(document.querySelectorAll('[data-status="inactive"]')).toHaveLength(1);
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

    it('a press that starts or stops the edit leaves the focus on the act that took its place', async () => {
      atWidth('phone');
      function Record() {
        const [editing, setEditing] = useState(false);
        const act = {
          ...edit(editing),
          onEdit: () => setEditing(true),
          onStop: () => setEditing(false),
        };
        return (
          <PageHeader
            title="Bob Smith"
            back={{ href: '/staff', children: 'Back to staff' }}
            card={card({ edit: act })}
          />
        );
      }
      draw(<Record />);

      await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit' }));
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

    it('a name given bold is the words, a link where the card says where, and the code still after it', () => {
      drawn({ card: card({ wordsBold: true, wordsTo: '/customers/c1', words: 'Minh Phát' }) });

      const name = screen.getByRole('link', { name: 'Minh Phát' });
      expect(name.getAttribute('href')).toBe('/customers/c1');
      expect(name.parentElement?.textContent).toBe('Minh Phát · EMP-0002');
    });

    it('a name given bold with no page is bold alone, and with no code it is the line', () => {
      drawn({
        card: card({ wordsBold: true, code: undefined, unit: undefined, words: 'Khách lẻ' }),
      });

      expect(screen.queryByRole('link', { name: 'Khách lẻ' })).toBeNull();
      expect(screen.getByText('Khách lẻ').parentElement?.textContent).toBe('Khách lẻ');
    });

    it('a name given bold with no words draws the code alone', () => {
      drawn({ card: card({ wordsBold: true, words: undefined, unit: undefined }) });

      expect(screen.getByText('EMP-0002').parentElement?.textContent).toBe('EMP-0002');
    });

    it('where the page has other acts the row ends in one “⋯” menu: the edit first, then those acts', async () => {
      const reading = edit(false);
      const other = vi.fn();
      drawn({
        card: card({
          edit: reading,
          more: { label: 'More', acts: [{ label: 'Cancel order', onClick: other }] },
        }),
      });

      expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'More' }));
      const sheet = within(await screen.findByRole('dialog'));
      const rows = sheet
        .getAllByRole('button')
        .map((one) => one.textContent)
        .filter((words) => ['Edit', 'Cancel order'].includes(words ?? ''));
      expect(rows).toEqual(['Edit', 'Cancel order']);
      await userEvent.click(sheet.getByRole('button', { name: 'Edit' }));
      expect(reading.onEdit).toHaveBeenCalledOnce();
    });

    it('the menu holds the other acts alone where there is no edit, and the cancel replaces it while editing', async () => {
      drawn({
        card: card({
          edit: undefined,
          more: { label: 'More', acts: [{ label: 'Cancel order', onClick: vi.fn() }] },
        }),
      });
      await userEvent.click(screen.getByRole('button', { name: 'More' }));
      const sheet = within(await screen.findByRole('dialog'));
      expect(sheet.getByRole('button', { name: 'Cancel order' })).toBeTruthy();
      expect(sheet.queryByRole('button', { name: 'Edit' })).toBeNull();
      cleanup();

      drawn({
        card: card({
          edit: edit(true),
          more: { label: 'More', acts: [{ label: 'Cancel order', onClick: vi.fn() }] },
        }),
      });
      expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    });

    it('docked, the way back is the dock’s: no row, and the edit stands at the end of the title’s own line with the chip', () => {
      drawn({ docked: true, status: 'inactive' });

      expect(screen.queryByRole('link', { name: 'Back to staff' })).toBeNull();
      const title = screen.getByRole('heading', { name: 'Bob Smith' });
      const pencil = screen.getByRole('button', { name: 'Edit' });
      expect(title.closest('div')!.parentElement!.contains(pencil)).toBe(true);
      expect(document.querySelector('[data-status="inactive"]')).not.toBeNull();
    });

    it('docked with no chip (an active record) draws the title and the act alone', () => {
      drawn({ docked: true, lead: undefined });

      expect(screen.getByRole('heading', { name: 'Bob Smith' })).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
      expect(document.querySelector('[data-status]')).toBeNull();
    });

    it('a status’s icon is drawn in its chip, docked or not', () => {
      drawn({ docked: true, status: 'inactive', statusIcon: 'package' });

      expect(document.querySelector('[data-status="inactive"] svg')).not.toBeNull();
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
