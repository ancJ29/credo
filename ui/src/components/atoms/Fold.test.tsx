import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { TONES, TYPE } from '../../design-system/tokens';
import { draw } from '../../../tests/render';
import { Fold } from './Fold';

describe('Fold', () => {
  it('shows its title and the line naming what it holds, closed, and a press opens what is inside and a second closes it', async () => {
    draw(
      <Fold title="More information" line="Short name, note">
        <input aria-label="Inside" />
      </Fold>,
    );
    const press = screen.getByRole('button', { name: 'More information' });
    expect(press.textContent).toContain('Short name, note');
    // named by the title alone, described by the line
    expect(press.getAttribute('aria-label')).toBe('More information');
    expect(document.getElementById(press.getAttribute('aria-describedby')!)?.textContent).toBe(
      'Short name, note',
    );
    expect(press.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('textbox', { name: 'Inside' })).toBeNull();
    // closed, what is inside stays in the page but is hidden from the reader of the screen
    expect(screen.getByLabelText('Inside')).toBeTruthy();

    await userEvent.click(press);
    expect(press.getAttribute('aria-expanded')).toBe('true');
    expect(await screen.findByRole('textbox', { name: 'Inside' })).toBeTruthy();

    await userEvent.click(press);
    expect(press.getAttribute('aria-expanded')).toBe('false');
  });

  it('draws a heading in place of its title’s words, the title still naming the press, and the title without one', () => {
    draw(
      <>
        <Fold title="On the way, due today" heading={<b>drawn apart</b>}>
          x
        </Fold>
        <Fold title="More information">x</Fold>
      </>,
    );
    const given = screen.getByRole('button', { name: 'On the way, due today' });
    expect(given.textContent).toBe('drawn apart');
    const plain = screen.getByRole('button', { name: 'More information' });
    expect(plain.querySelector('p')!.textContent).toBe('More information');
  });

  it('is a row across the full width with a line above and below, and a row of a list a line below only', () => {
    draw(
      <>
        <Fold title="More information">
          <input aria-label="Inside" />
        </Fold>
        <Fold title="Contact" ruled>
          <input aria-label="Inside too" />
        </Fold>
      </>,
    );
    const item = (title: string) =>
      screen.getByRole('button', { name: title }).closest<HTMLElement>('.mantine-Accordion-item')!;
    expect(item('More information').style.borderTop).toBe('1px solid var(--credo-border)');
    expect(item('More information').style.borderBottom).toBe('1px solid var(--credo-border)');
    expect(item('Contact').style.borderTop).toBe('');
    expect(item('Contact').style.borderBottom).toBe('1px solid var(--credo-border)');
  });

  it('given `last` draws no line under it: what holds it draws its own', () => {
    draw(
      <Fold title="More information" last>
        <input aria-label="Inside" />
      </Fold>,
    );
    const item = screen
      .getByRole('button', { name: 'More information' })
      .closest<HTMLElement>('.mantine-Accordion-item')!;
    expect(item.style.borderTop).toBe('1px solid var(--credo-border)');
    expect(item.style.borderBottom).toMatch(/^0(px)?$/);
  });

  it('draws its title alone, described by nothing, where no line is given', () => {
    draw(
      <Fold title="More information">
        <input aria-label="Inside" />
      </Fold>,
    );
    const press = screen.getByRole('button', { name: 'More information' });
    expect(press.textContent).toBe('More information');
    expect(press.getAttribute('aria-describedby')).toBeNull();
  });

  it('as a ruled row: its head is one press named by the title alone, the line is drawn while it is closed alone, and what is inside stays mounted while closed', async () => {
    draw(
      <Fold title="Contact" line="0903 111 001" titleProps={TYPE.rowTitle} ruled>
        <input aria-label="Inside" />
      </Fold>,
    );
    // the walk and the capture find the head by a name that starts with the title
    const press = screen.getByRole('button', { name: /^Contact/, expanded: false });
    expect(screen.getByRole('heading', { level: 3, name: /^Contact/ })).toBeTruthy();
    expect(press.getAttribute('aria-label')).toBe('Contact');
    expect(press.getAttribute('aria-controls')).toBeTruthy();
    expect(document.getElementById(press.getAttribute('aria-describedby')!)?.textContent).toBe(
      '0903 111 001',
    );
    const line = screen.getByText('0903 111 001');
    expect(line.className).toContain('mantine-Text-root');
    expect(screen.getByLabelText('Inside')).toBeTruthy();
    expect(line).toBeTruthy();

    await userEvent.click(press);
    expect(press.getAttribute('aria-expanded')).toBe('true');
    expect(screen.queryByText('0903 111 001')).toBeNull();
    expect(press.getAttribute('aria-describedby')).toBeNull();
    await userEvent.click(press);
    expect(screen.getByText('0903 111 001')).toBeTruthy();
  });

  it('holds itself open with `open`: a plain title and its fields, no press, and the leave of it returns what the person chose', () => {
    const { rerender } = draw(
      <Fold title="Contact" line="0903 111 001" titleProps={TYPE.rowTitle} ruled open>
        <input aria-label="Inside" />
      </Fold>,
    );
    expect(screen.getByRole('heading', { name: 'Contact' })).toBeTruthy();
    // the hidden press wraps itself in no heading, which a reader would list as a blank one
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Contact/ })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Inside' })).toBeTruthy();
    expect(screen.queryByText('0903 111 001')).toBeNull();
    rerender(
      <Fold title="Contact" line="0903 111 001" titleProps={TYPE.rowTitle} ruled>
        <input aria-label="Inside" />
      </Fold>,
    );
    expect(screen.getByRole('button', { name: /^Contact/, expanded: false })).toBeTruthy();
  });

  it('lines what is inside up with its own title, unless it is a ruled row of a list, which keeps the panel’s own inset', () => {
    const { container, rerender } = draw(
      <Fold title="More information" startOpen>
        <input aria-label="Inside" />
      </Fold>,
    );
    const panelContent = () => container.querySelector<HTMLElement>('.mantine-Accordion-content')!;
    expect(panelContent().style.paddingInline).toBe('0px');
    rerender(
      <Fold title="More information" ruled startOpen>
        <input aria-label="Inside" />
      </Fold>,
    );
    expect(panelContent().style.paddingInline).toBe('');
  });

  it('sets its line in italic where nothing is held and opens as first drawn with `startOpen`', async () => {
    draw(
      <Fold title="Note" line="Nothing yet" lineEmpty startOpen>
        <input aria-label="Inside" />
      </Fold>,
    );
    const press = screen.getByRole('button', { name: 'Note', expanded: true });
    await userEvent.click(press);
    expect(screen.getByText('Nothing yet').style.fontStyle).toBe('italic');
  });

  it('opens as `reveal` turns true, as first drawn or later, and a press may close it again', async () => {
    const user = userEvent.setup();
    const fold = (reveal: boolean) => (
      <Fold title="Note" reveal={reveal}>
        <input aria-label="Inside" />
      </Fold>
    );
    const { rerender } = draw(fold(false));
    expect(screen.getByRole('button', { name: 'Note', expanded: false })).toBeTruthy();
    rerender(fold(true));
    await user.click(screen.getByRole('button', { name: 'Note', expanded: true }));
    expect(screen.getByRole('button', { name: 'Note', expanded: false })).toBeTruthy();
    rerender(fold(true));
    expect(screen.getByRole('button', { name: 'Note', expanded: false })).toBeTruthy();
    rerender(fold(false));
    rerender(fold(true));
    expect(screen.getByRole('button', { name: 'Note', expanded: true })).toBeTruthy();
  });

  it('opened as first drawn, draws no line at all', () => {
    draw(
      <Fold title="Ghi chú" line="Giao hàng buổi sáng" startOpen>
        <p>Giao hàng buổi sáng</p>
      </Fold>,
    );
    expect(screen.getAllByText('Giao hàng buổi sáng')).toHaveLength(1);
  });

  it('given `call`, a closed row with its line draws a tel link right after the number, outside the press, and an open row or a row with no line draws none', async () => {
    const call = <a href="tel:0908220002">Gọi 0908-220-002</a>;
    const closed = draw(
      <Fold title="Liên hệ" line="0908-220-002" call={call}>
        <p>Inside</p>
      </Fold>,
    );
    const link = screen.getByRole('link', { name: 'Gọi 0908-220-002' });
    expect(link.getAttribute('href')).toBe('tel:0908220002');
    expect(screen.getByRole('button', { name: 'Liên hệ' }).contains(link)).toBe(false);
    // on the number's line: after an unseen copy of the number, which holds no words a lookup finds
    const copy = link.parentElement!.previousElementSibling!;
    expect(copy.getAttribute('data-copy')).toBe('0908-220-002');
    expect(copy.textContent).toBe('');
    expect(screen.getAllByText('0908-220-002')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Liên hệ' }));
    expect(screen.queryByRole('link', { name: 'Gọi 0908-220-002' })).toBeNull();
    closed.unmount();
    draw(
      <Fold title="Liên hệ" call={call}>
        <p>Inside</p>
      </Fold>,
    );
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('draws its title in the danger tone for a dangerous act', () => {
    draw(
      <Fold title="Danger zone" danger>
        <input aria-label="Inside" />
      </Fold>,
    );
    expect(screen.getByText('Danger zone').getAttribute('style') ?? '').toContain(TONES.danger);
  });
});
