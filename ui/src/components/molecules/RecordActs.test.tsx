import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { RecordActs, type EditAct } from './RecordActs';

const edit = (editing: boolean): EditAct => ({
  editing,
  edit: 'Edit',
  stop: 'Cancel',
  onEdit: vi.fn(),
  onStop: vi.fn(),
});

describe('RecordActs', () => {
  it('draws the acts in order, then the edit, then the menu', () => {
    draw(
      <RecordActs
        acts={[
          { key: 'unlock', label: 'Unlock', icon: <svg />, onClick: vi.fn() },
          { key: 'call', label: 'Call', icon: <svg />, href: 'tel:0901', only: 'phone' },
        ]}
        edit={edit(false)}
        menu={{ label: 'More', acts: [{ label: 'Code', onClick: vi.fn() }] }}
      />,
    );

    const names = screen
      .getAllByRole('button')
      .map((one) => one.getAttribute('aria-label') ?? one.textContent);
    expect(names).toEqual(['Unlock', 'Edit', 'More']);
    expect(screen.queryByRole('link', { name: 'Call' })).toBeNull();
  });

  it('a tight act is a framed button with words from 1200 and a framed icon named by them below', async () => {
    const onClick = vi.fn();
    const { container } = draw(
      <RecordActs acts={[{ key: 'qr', label: 'QR code', icon: <svg />, onClick, tight: true }]} />,
    );

    const both = screen.getAllByRole('button', { name: 'QR code', hidden: true });
    expect(both).toHaveLength(2);
    const words = container.querySelector('button.mantine-visible-from-lg')!;
    expect(words.textContent).toBe('QR code');
    const icon = container.querySelector('.mantine-hidden-from-lg button')!;
    expect(icon.getAttribute('aria-label')).toBe('QR code');
    await userEvent.click(icon);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('an act with an address is a link', () => {
    draw(
      <RecordActs acts={[{ key: 'web', label: 'Open', icon: <svg />, href: 'https://x.test/' }]} />,
    );

    expect(screen.getByRole('link', { name: 'Open' }).getAttribute('href')).toBe('https://x.test/');
  });

  it('the edit is the main act with its pencil, and a quiet "Cancel" while editing', async () => {
    const reading = edit(false);
    const first = draw(<RecordActs acts={[]} edit={reading} />);
    const start = screen.getByRole('button', { name: 'Edit' });
    expect(start.getAttribute('data-meaning')).toBe('main');
    expect(start.querySelector('svg')).not.toBeNull();
    await userEvent.click(start);
    expect(reading.onEdit).toHaveBeenCalledOnce();
    first.unmount();

    const writing = edit(true);
    draw(<RecordActs acts={[]} edit={writing} />);
    const stop = screen.getByRole('button', { name: 'Cancel' });
    expect(stop.getAttribute('data-meaning')).toBe('quiet');
    expect(stop.querySelector('svg')).toBeNull();
    await userEvent.click(stop);
    expect(writing.onStop).toHaveBeenCalledOnce();
  });

  it('draws no menu where it holds no act, and nothing where it has nothing', () => {
    draw(<RecordActs acts={[]} menu={{ label: 'More', acts: [] }} />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a tight act that is a link is a link in both forms, the words and the icon', () => {
    draw(
      <RecordActs
        acts={[{ key: 'call', label: 'Call', icon: <svg />, href: 'tel:0901', tight: true }]}
      />,
    );
    const links = screen.getAllByRole('link', { name: 'Call' });
    expect(links).toHaveLength(2);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['tel:0901', 'tel:0901']);
  });
});

describe('RecordActs keeping its place', () => {
  it('while edited the acts and the menu stand unseen and out of reach, and "stop" alone is pressed', () => {
    const { container } = draw(
      <RecordActs
        acts={[{ key: 'qr', label: 'QR code', icon: <svg />, onClick: vi.fn() }]}
        edit={edit(true)}
        menu={{ label: 'More', acts: [{ label: 'Code', onClick: vi.fn() }] }}
        keepPlace
      />,
    );

    expect(screen.getAllByRole('button').map((one) => one.textContent)).toEqual(['Cancel']);
    const kept = [...container.querySelectorAll<HTMLElement>('[aria-hidden="true"]')].filter(
      (one) => one.style.visibility === 'hidden',
    );
    expect(kept).toHaveLength(2);
    expect(kept[0]!.textContent).toBe('QR code');
    expect(kept[0]!.style.display).toBe('contents');
  });
});
