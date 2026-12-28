import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { OneSaveBar, useSavePart } from './OneSaveBar';

const words = DICTIONARIES.vi.settings;

function Section({ name, save }: { name: string; save: (name: string) => unknown }) {
  const [text, setText] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = useSavePart({
    changed: text !== saved,
    busy,
    save: async () => {
      setBusy(true);
      await save(name);
      setBusy(false);
      setSaved(text);
    },
    undo: () => setText(saved),
  });
  return (
    <form onSubmit={submit}>
      <input aria-label={name} value={text} onChange={(event) => setText(event.target.value)} />
    </form>
  );
}

const page = (save: (name: string) => unknown) =>
  draw(
    <OneSaveBar>
      <Section name="one" save={save} />
      <Section name="two" save={save} />
    </OneSaveBar>,
    'vi',
  );
const save = () => screen.queryByRole('button', { name: words.save });

describe('one save bar for a page of sections', () => {
  it('saves every section holding a change at its press, and goes once they are saved', async () => {
    const user = userEvent.setup();
    const saved = vi.fn();
    page(saved);
    expect(save()).toBeNull();
    await user.type(screen.getByRole('textbox', { name: 'one' }), 'a');
    await user.type(screen.getByRole('textbox', { name: 'two' }), 'b');
    await user.click(save()!);
    await waitFor(() => expect(save()).toBeNull());
    expect(saved.mock.calls).toEqual([['one'], ['two']]);
  });

  it('is pressed by Enter in a section’s box, and saves the changed section alone', async () => {
    const user = userEvent.setup();
    const saved = vi.fn();
    page(saved);
    await user.type(screen.getByRole('textbox', { name: 'two' }), 'b{Enter}');
    expect(saved.mock.calls).toEqual([['two']]);
  });

  it('takes no second press while it saves', async () => {
    const user = userEvent.setup();
    let done: () => void = () => {};
    const saved = vi.fn(() => new Promise<void>((resolve) => (done = resolve)));
    page(saved);
    const box = screen.getByRole('textbox', { name: 'one' });
    await user.type(box, 'a{Enter}{Enter}');
    expect(saved).toHaveBeenCalledTimes(1);
    act(() => done());
    await waitFor(() => expect(save()).toBeNull());
  });

  it('puts every section back at its undo', async () => {
    const user = userEvent.setup();
    page(vi.fn());
    const [one, two] = ['one', 'two'].map((name) =>
      screen.getByRole<HTMLInputElement>('textbox', { name }),
    );
    await user.type(one, 'a');
    await user.type(two, 'b');
    await user.click(screen.getByRole('button', { name: words.undo }));
    expect([one.value, two.value]).toEqual(['', '']);
    expect(save()).toBeNull();
  });

  it('counts no change of a section that left the page', async () => {
    const user = userEvent.setup();
    function Page() {
      const [shown, setShown] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setShown(false)}>
            leave
          </button>
          <OneSaveBar>{shown && <Section name="one" save={() => {}} />}</OneSaveBar>
        </>
      );
    }
    draw(<Page />, 'vi');
    await user.type(screen.getByRole('textbox', { name: 'one' }), 'a');
    expect(save()).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'leave' }));
    expect(save()).toBeNull();
  });
});
