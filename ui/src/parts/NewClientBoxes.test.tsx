import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { NewClient } from './NewClient';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en.operator;
/** A label that carries a star is found by its word inside it, as the dictionary spells it. */
const labelled = (word: string) => new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
/** A box's line as the list draws it. */
const line = (name: string, free: number, companies: number) =>
  words.boxLine
    .replace('{{name}}', name)
    .replace('{{free}}', String(free))
    .replace('{{companies}}', String(companies));

const GIB = 1024 ** 3;
const TWO = [
  { name: 'home', companies: 4, freeBytes: 38 * GIB },
  { name: 'b2', companies: 1, freeBytes: 112 * GIB },
];

const PHONE = '0903123456';

async function fill() {
  await user.type(screen.getByLabelText(labelled(words.companyName)), 'Minh Phát');
  await user.type(screen.getByLabelText(labelled(words.ownerPhone)), PHONE);
  await user.type(screen.getByLabelText(labelled(words.ownerName)), 'Nguyễn Thị Hoa');
}

/** What a filled form sends: the code made from the name, the box, no file, the phone. */
const sent = (box: string | undefined) =>
  ['minh-phat', 'Minh Phát', 'Nguyễn Thị Hoa', box, undefined, PHONE] as const;

describe('NewClient, the list of boxes', () => {
  it('The form lists each box with its free disk and its companies, the home box chosen', () => {
    draw(<NewClient status="idle" boxes={TWO} onSubmit={vi.fn()} />);

    const home = screen.getByRole('radio', {
      name: line('home', 38, 4),
    });
    const second = screen.getByRole('radio', {
      name: line('b2', 112, 1),
    });
    expect(home.getAttribute('aria-checked')).toBe('true');
    expect(second.getAttribute('aria-checked')).toBe('false');
  });

  it('The home box chosen sends no box, and another box picked is sent with the form', async () => {
    const onSubmit = vi.fn();
    draw(<NewClient status="idle" boxes={TWO} onSubmit={onSubmit} />);
    await fill();

    await userEvent.click(screen.getByRole('button', { name: words.make }));
    expect(onSubmit).toHaveBeenLastCalledWith(...sent(undefined));

    await userEvent.click(screen.getByRole('radio', { name: /^b2/ }));
    await userEvent.click(screen.getByRole('button', { name: words.make }));
    expect(onSubmit).toHaveBeenLastCalledWith(...sent('b2'));

    await userEvent.click(screen.getByRole('radio', { name: /^home/ }));
    await userEvent.click(screen.getByRole('button', { name: words.make }));
    expect(onSubmit).toHaveBeenLastCalledWith(...sent(undefined));
  });

  it('A box that did not answer is shown so and cannot be chosen', () => {
    draw(
      <NewClient
        status="idle"
        boxes={[TWO[0], { name: 'b2', companies: 0, freeBytes: null }]}
        onSubmit={vi.fn()}
      />,
    );

    const down = screen.getByRole<HTMLButtonElement>('radio', {
      name: words.boxDown.replace('{{name}}', 'b2'),
    });
    expect(down.disabled).toBe(true);
  });

  it('With one box or none there is nothing to choose, so no list is drawn', () => {
    const { unmount } = draw(<NewClient status="idle" boxes={[TWO[0]]} onSubmit={vi.fn()} />);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    unmount();
    draw(<NewClient status="idle" onSubmit={vi.fn()} />);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });
});
