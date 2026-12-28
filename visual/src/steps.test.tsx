import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actNow } from './act';
import { LIMITS, LOOK_EVERY, runSteps, sceneBudget, StepError, stepLabel } from './steps';

/** Short waits, so a step that finds nothing fails in a moment. */
const QUICK = { findFor: 120, stillFor: 10, stillAtMost: 100 };
const WORDS = {
  form: {
    name: 'Name',
    note: 'Note',
    department: 'Department',
    file: 'Staff file',
    save: 'Save',
    again: 'Again',
  },
  archive: { confirm: 'Archive {{name}}', plain: 'Archive', who: 'Mai' },
  perm: { group: 'Their own permissions', archive: 'Archive a person', allow: 'Allow' },
  missing: { none: 1 },
};

/** A drop-down as Mantine draws one: a box that opens a list of options when it is pressed, and says what it holds. */
function DropDown({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: [string, string][];
  value: string;
  onPick: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const id = `list-${label}`;
  return (
    <label>
      {label}
      <input
        role="combobox"
        readOnly
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        value={options.find(([key]) => key === value)?.[1] ?? ''}
        onClick={() => setOpen(!open)}
      />
      {open && (
        <div role="listbox" id={id}>
          {options.map(([key, name]) => (
            <div
              key={key}
              role="option"
              aria-selected={key === value}
              onClick={() => {
                onPick(key);
                setOpen(false);
              }}
            >
              {name}
            </div>
          ))}
        </div>
      )}
    </label>
  );
}

/** A small page of controls, which keeps what a step does in state and shows it. */
function Page({ later = false }: { later?: boolean }) {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [department, setDepartment] = useState('');
  const [saved, setSaved] = useState('');
  const [allowed, setAllowed] = useState('');
  const [chosen, setChosen] = useState('');
  const [shown, setShown] = useState(!later);
  if (later) setTimeout(() => setShown(true), 60);
  return (
    <div>
      <label>
        Name <span>*</span>
        <input value={name} onChange={(e) => setName(e.currentTarget.value)} />
      </label>
      <label>
        Note
        <textarea value={note} onChange={(e) => setNote(e.currentTarget.value)} />
      </label>
      <DropDown
        label="Department"
        options={[
          ['', 'None'],
          ['k', 'Kho'],
        ]}
        value={department}
        onPick={setDepartment}
      />
      <label>
        Staff file
        <input type="file" onChange={(e) => setChosen(e.currentTarget.files?.[0]?.name ?? '')} />
      </label>
      <button type="submit" onClick={() => setSaved(`${name}|${note}|${department}`)}>
        Save
      </button>
      <a href="#x" onClick={() => setSaved('link')}>
        Again
      </a>
      <button onClick={() => setSaved('plain')}>Archive</button>
      <button onClick={() => setSaved('confirm')}>Archive Mai</button>
      <button onClick={() => setSaved('button')}>Same</button>
      <a href="#same" onClick={() => setSaved('link-same')}>
        Same
      </a>
      <div role="radiogroup" aria-label="Their own permissions: Add a person">
        <label>
          <input type="radio" name="b" onChange={() => setAllowed('add')} />
          Allow
        </label>
      </div>
      <div role="radiogroup" aria-label="Their own permissions: Archive a person">
        <label>
          <input type="radio" name="a" onChange={() => setAllowed('archive')} />
          Allow
        </label>
      </div>
      {shown && <button onClick={() => setSaved('late')}>Late</button>}
      {shown && (
        <>
          <h2>Late list</h2>
          <h3>Late Bình An</h3>
          <div role="alert">Late notice</div>
          <p className="mantine-InputWrapper-error">Late box error</p>
          <table>
            <tbody>
              <tr>
                <td>Bình An</td>
              </tr>
            </tbody>
          </table>
        </>
      )}
      <p data-testid="out">{saved}</p>
      <p data-testid="allowed">{allowed}</p>
      <p data-testid="chosen">{chosen}</p>
    </div>
  );
}

let host: HTMLElement;
const draw = (props: { later?: boolean } = {}) => {
  host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  act(() => root.render(<Page {...props} />));
  // The steps and the page's own timers run between renders, as in a browser.
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
  return root;
};
const out = (id = 'out') => host.querySelector(`[data-testid=${id}]`)!.textContent;

afterEach(() => {
  vi.useRealTimers();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host.remove();
});

describe('a scene’s steps', () => {
  it('type into a field by its words, a required one’s star left out, and into a text area, replacing what is there', async () => {
    draw();

    await runSteps(
      document.body,
      [
        { fill: 'form.name', text: 'Mai Linh' },
        { fill: 'form.note', text: 'Mới vào' },
        { fill: 'form.name', text: 'Mai' },
        { press: 'form.save' },
      ],
      WORDS,
      QUICK,
    );

    expect(out()).toBe('Mai|Mới vào|');
  });

  it('choose the option of a list that reads so, and press a button or a link by its words', async () => {
    draw();

    await runSteps(
      document.body,
      [{ choose: 'form.department', option: 'Kho' }, { press: 'form.save' }],
      WORDS,
      QUICK,
    );
    expect(out()).toBe('||k');

    await runSteps(document.body, [{ press: 'form.again' }], WORDS, QUICK);
    expect(out()).toBe('link');
  });

  it('choose an option by its name where the option carries a grey line after it, never one that only starts with the same letters', async () => {
    host = document.body.appendChild(document.createElement('div'));
    let picked = '';
    const root = createRoot(host);
    act(() =>
      root.render(
        <DropDown
          label="Department"
          options={[
            ['a', 'Khoa học 0901-111-222 · KH-002'],
            ['b', 'Kho 0902-333-444 · KH-001'],
          ]}
          value=""
          onPick={(value) => {
            picked = value;
          }}
        />,
      ),
    );

    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
    await runSteps(document.body, [{ choose: 'form.department', option: 'Kho' }], WORDS, QUICK);

    expect(picked).toBe('b');
  });

  it('act inside the dialog that stands open over the page, whose controls bear the same names as the page’s', async () => {
    host = document.body.appendChild(document.createElement('div'));
    let picked = '';
    const root = createRoot(host);
    act(() =>
      root.render(
        <>
          <DropDown
            label="Department"
            options={[['p', 'Page']]}
            value=""
            onPick={() => undefined}
          />
          <div role="dialog">
            <DropDown
              label="Department"
              options={[['d', 'Kho']]}
              value=""
              onPick={(value) => {
                picked = value;
              }}
            />
          </div>
        </>,
      ),
    );

    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
    await runSteps(document.body, [{ choose: 'form.department', option: 'Kho' }], WORDS, QUICK);

    expect(picked).toBe('d');
  });

  it('press the choice of the group named by its label’s words, not the same choice of another', async () => {
    draw();

    await runSteps(document.body, [{ press: 'perm.allow', within: 'perm.archive' }], WORDS, QUICK);

    expect(out('allowed')).toBe('archive');
  });

  it('put the data set’s file in a file field by its words, as choosing it does, and stop naming the step when no file is given', async () => {
    draw();

    await runSteps(
      document.body,
      [{ attach: 'form.file', file: 'import' }],
      WORDS,
      QUICK,
      (which) => Promise.resolve(new File(['x'], `${which}.xlsx`)),
    );
    expect(out('chosen')).toBe('import.xlsx');

    await expect(
      runSteps(document.body, [{ attach: 'form.file', file: 'import' }], WORDS, QUICK),
    ).rejects.toThrow('no file to attach');
  });

  it('find a file field by its input’s own name though the input is drawn hidden behind its box', async () => {
    host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    act(() =>
      root.render(
        <div>
          <input
            type="file"
            style={{ display: 'none' }}
            aria-label={WORDS.form.file}
            onChange={(e) => (host.dataset.chosen = e.currentTarget.files?.[0]?.name ?? '')}
          />
        </div>,
      ),
    );
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;

    await runSteps(
      document.body,
      [{ attach: 'form.file', file: 'import' }],
      WORDS,
      QUICK,
      (which) => Promise.resolve(new File(['x'], `${which}.xlsx`)),
    );
    expect(host.dataset.chosen).toBe('import.xlsx');
  });

  it('press the step’s `via` first when the control is not on the page, and not when it is', async () => {
    host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    function Menu() {
      const [open, setOpen] = useState(false);
      const [done, setDone] = useState('');
      return (
        <div>
          <button onClick={() => setOpen(true)}>Archive</button>
          {open && <button onClick={() => setDone('menu')}>Allow</button>}
          <button onClick={() => setDone('direct')}>Save</button>
          <p data-testid="done">{done}</p>
        </div>
      );
    }
    act(() => root.render(<Menu />));
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;

    await runSteps(document.body, [{ press: 'perm.allow', via: 'archive.plain' }], WORDS, QUICK);
    expect(out('done')).toBe('menu');

    await runSteps(document.body, [{ press: 'form.save', via: 'archive.plain' }], WORDS, QUICK);
    expect(out('done')).toBe('direct');
  });

  it('press the control the step’s `or` names when the first is not on the page (a phone’s dock for a title row’s way back), and the first when it is', async () => {
    host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    function Back({ wide }: { wide: boolean }) {
      const [done, setDone] = useState('');
      return (
        <div>
          {wide && (
            <a href="#row" onClick={() => setDone('row')}>
              Archive
            </a>
          )}
          <a href="#dock" onClick={() => setDone('dock')}>
            Save
          </a>
          <p data-testid="done">{done}</p>
        </div>
      );
    }
    act(() => root.render(<Back wide={false} />));
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;

    await runSteps(document.body, [{ press: 'archive.plain', or: 'form.save' }], WORDS, QUICK);
    expect(out('done')).toBe('dock');

    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    act(() => root.render(<Back wide />));
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
    await runSteps(document.body, [{ press: 'archive.plain', or: 'form.save' }], WORDS, QUICK);
    expect(out('done')).toBe('row');
  });

  it('fail as a missing control does, naming it, when the control and its `via` are both missing', async () => {
    draw();

    await expect(
      runSteps(document.body, [{ press: 'perm.group', via: 'perm.archive' }], WORDS, QUICK),
    ).rejects.toThrow(/found no button, link or choice named “Their own permissions”/);
    expect(out()).toBe('');
  });

  it('read a word’s {{name}} from the step, so a button named by a person is found', async () => {
    draw();

    await runSteps(
      document.body,
      [{ press: 'archive.confirm', with: { name: 'Mai' } }],
      WORDS,
      QUICK,
    );
    expect(out()).toBe('confirm');

    // what follows the words in the control's own name is the step's, the same in each language
    await runSteps(document.body, [{ press: 'archive.plain', after: ' Mai' }], WORDS, QUICK);
    expect(out()).toBe('confirm');

    // a name the step does not give is left empty, and a plain word has none to fill
    await runSteps(document.body, [{ press: 'archive.plain' }], WORDS, QUICK);
    expect(out()).toBe('plain');
    await expect(
      runSteps(document.body, [{ press: 'archive.confirm' }], WORDS, QUICK),
    ).rejects.toThrow('found no button, link or choice named “Archive ”');
  });

  it('fill a word’s {{name}} by another key’s words, in the scene’s own language', async () => {
    draw();

    await runSteps(
      document.body,
      [{ press: 'archive.confirm', keys: { name: 'archive.who' } }],
      WORDS,
      QUICK,
    );
    expect(out()).toBe('confirm');
  });

  it('press a control by its own words when the step says they are not a key', async () => {
    draw();

    await runSteps(document.body, [{ press: 'Archive', text: true }], WORDS, QUICK);
    expect(out()).toBe('plain');
  });

  it('press the link of a name a button of the page also bears, when the step says it is a link', async () => {
    draw();

    await runSteps(document.body, [{ press: 'Same', text: true }], WORDS, QUICK);
    expect(out()).toBe('button');
    await runSteps(document.body, [{ press: 'Same', text: true, link: true }], WORDS, QUICK);
    expect(out()).toBe('link-same');
  });

  it('wait for what a step names to show, then do it', async () => {
    draw({ later: true });

    await runSteps(
      document.body,
      [{ press: 'form.late' }],
      { form: { late: 'Late' } },
      {
        ...QUICK,
        findFor: 1000,
      },
    );

    expect(out()).toBe('late');
  });

  it('wait for a control that the page draws late, and press nothing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    draw({ later: true });
    const began = Date.now();

    await runSteps(
      document.body,
      [{ wait: 'form.late' }],
      { form: { late: 'Late' } },
      { ...QUICK, findFor: 1000 },
    );

    // it stood there for the 60 ms the page took, and was not pressed
    expect(Date.now() - began).toBeGreaterThanOrEqual(50);
    expect(out()).toBe('');
  });

  it('stop at a wait for a control the page never draws, naming it', async () => {
    draw();

    await expect(
      runSteps(document.body, [{ wait: 'form.none' }], { form: { none: 'Nothing' } }, QUICK),
    ).rejects.toThrow(
      'step 1 ({"wait":"form.none"}): found no button, link or choice named “Nothing”',
    );
  });

  it('wait for a heading by the dictionary’s words and a cell by its own, and touch neither', async () => {
    draw({ later: true });

    await runSteps(
      document.body,
      [{ see: 'form.list' }, { see: 'Bình An', text: true }, { see: 'Late box error', text: true }],
      { form: { list: 'Late list' } },
      { ...QUICK, findFor: 1000 },
    );

    expect(out()).toBe('');
    await expect(
      runSteps(document.body, [{ see: 'Nobody', text: true }], {}, QUICK),
    ).rejects.toThrow('found no heading, alert, status or cell named “Nobody”');
  });

  it('wait for a form’s submit button by its words, and touch nothing', async () => {
    draw();

    await runSteps(document.body, [{ see: 'form.save' }], WORDS, { ...QUICK, findFor: 1000 });

    expect(out()).toBe('');
  });

  it('wait for an alert by its own words, or by the dictionary’s with a word filled, and touch nothing', async () => {
    draw({ later: true });

    await runSteps(
      document.body,
      [
        { see: 'Late notice', text: true },
        { see: 'form.title', with: { name: 'Bình An' } },
      ],
      { form: { title: 'Late {{name}}' } },
      { ...QUICK, findFor: 1000 },
    );

    expect(out()).toBe('');
  });

  it('stop at a step that finds nothing, naming its place and what it was', async () => {
    draw();

    const failed = await runSteps(
      document.body,
      [{ fill: 'form.name', text: 'x' }, { press: 'form.nothing' }],
      { form: { name: 'Name', nothing: 'Nothing here' } },
      QUICK,
    ).catch((error: unknown) => error);

    expect(failed).toBeInstanceOf(StepError);
    expect((failed as Error).message).toBe(
      'step 2 (' +
        JSON.stringify({ press: 'form.nothing' }) +
        '): found no button, link or choice named “Nothing here”',
    );
    await expect(
      runSteps(
        document.body,
        [{ fill: 'form.nothing', text: 'x' }],
        { form: { nothing: 'Zed' } },
        QUICK,
      ),
    ).rejects.toThrow('found no field named “Zed”');
    await expect(
      runSteps(
        document.body,
        [{ choose: 'form.nothing', option: 'x' }],
        { form: { nothing: 'Zed' } },
        QUICK,
      ),
    ).rejects.toThrow('found no list named “Zed”');
  });

  it('stop at words the dictionary does not hold, and at an option a list does not offer', async () => {
    draw();

    await expect(runSteps(document.body, [{ press: 'form.gone' }], WORDS, QUICK)).rejects.toThrow(
      'step 1 ({"press":"form.gone"}): the dictionary holds no words "form.gone"',
    );
    await expect(
      runSteps(document.body, [{ press: 'missing.none' }], WORDS, QUICK),
    ).rejects.toThrow('the dictionary holds no words "missing.none"');
    await expect(
      runSteps(document.body, [{ choose: 'form.department', option: 'Nowhere' }], WORDS, QUICK),
    ).rejects.toThrow('the list holds no option “Nowhere”');
  });

  it('let the page settle before the first step, and give up on a page that never does', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const root = draw();
    const began = Date.now();

    // a page that is never still for as long as it is waited on: stillFor never passes
    await runSteps(document.body, [], WORDS, { findFor: 50, stillFor: 1e9, stillAtMost: 60 });

    expect(Date.now() - began).toBeGreaterThanOrEqual(60);
    expect(Date.now() - began).toBeLessThan(5000);
    actNow(() => root.unmount());
  });

  it('count a change of the page as not still: a button that shows late is met by a page that moved', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    draw({ later: true });
    const began = Date.now();

    // the late button, headings, alert and cell show together at 60 ms or after and are the page's one
    // change: still for 100 ms after it is no sooner than 100 ms past that
    await runSteps(document.body, [], WORDS, { findFor: 50, stillFor: 100, stillAtMost: 3000 });

    expect(Date.now() - began).toBeGreaterThanOrEqual(150);
  });

  it('count a machine busy for longer than the stillness as not still: the work that waited its turn is let come', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 });
    const root = draw();
    // the thread is blocked for 100 ms (far past stillFor) at 20 ms, the clock moving by that much (and with it
    // every pending timer, the settle's next look too); the page's own change is queued a look after the block, so the
    // look comes first and a settle that counts the clock alone would end before the change
    let changedAt = 0;
    setTimeout(() => {
      vi.setSystemTime(Date.now() + 100);
      setTimeout(() => {
        document.body.appendChild(document.createElement('p'));
        changedAt = Date.now();
      }, LOOK_EVERY);
    }, 20);

    await runSteps(document.body, [], WORDS, { findFor: 50, stillFor: 40, stillAtMost: 3000 });

    // the settle ended after the change, not at the first look past the block
    expect(changedAt).toBeGreaterThan(0);
    actNow(() => root.unmount());
  });

  it('settle only before the words are read and where the next step could meet a changed page', async () => {
    const root = draw();
    // a settle is one watch of the whole document for changes; each is counted, none is timed
    const watches = vi.spyOn(window.MutationObserver.prototype, 'observe');
    const settles = () =>
      watches.mock.calls.filter(
        ([target, options]) => target === document && options?.attributes === true,
      ).length;

    // three fields in a row and a look: a settle before the first step, after the last field (the look is no field) and after the look; one a step would be 5
    await runSteps(
      document.body,
      [
        { fill: 'form.name', text: 'a' },
        { fill: 'form.note', text: 'b' },
        { fill: 'form.name', text: 'c' },
        { see: 'Late list', text: true },
      ],
      WORDS,
      QUICK,
    );
    expect(settles()).toBe(3);

    // a press settles before the step after it: initial, after the press, after the last
    watches.mockClear();
    await runSteps(
      document.body,
      [{ press: 'form.save' }, { fill: 'form.name', text: 'd' }],
      WORDS,
      QUICK,
    );
    expect(settles()).toBe(3);
    watches.mockRestore();
    actNow(() => root.unmount());
  });

  it('report each step it is at, so a scene that sticks can say which', async () => {
    draw();
    const at: number[] = [];

    await runSteps(
      document.body,
      [{ fill: 'form.name', text: 'a' }, { press: 'form.save' }],
      WORDS,
      QUICK,
      undefined,
      (index) => at.push(index),
    );

    expect(at).toEqual([0, 1]);
    expect(stepLabel(1, { press: 'form.save' })).toBe('step 2 ({"press":"form.save"})');
  });

  it('derive a scene’s deadline from its steps: the first settle, then a find and a settle each', () => {
    const limits = { findFor: 3000, stillFor: 40, stillAtMost: 1000 };
    expect(sceneBudget([], limits)).toBe(1000);
    expect(sceneBudget([{ press: 'a' }, { fill: 'b', text: 'c' }], limits)).toBe(9000);
  });

  it('hold the waits a build can afford: three seconds for a step, a page still for forty milliseconds', () => {
    expect(LIMITS).toEqual({ findFor: 3000, stillFor: 40, stillAtMost: 3000 });
  });
});
