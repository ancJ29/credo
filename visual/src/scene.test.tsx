import { Stage } from '@credo/ui/mock';
import { DICTIONARIES } from '@credo/ui/words';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SceneView } from './scene';
import type { Scene } from './walks';

const words = DICTIONARIES.en;
const QUICK = { findFor: 150, stillFor: 10, stillAtMost: 100 };

const scene = (view: Scene, language: 'vi' | 'en' = 'en', quick = QUICK) =>
  render(
    <Stage colour="#2f7d6d" language={language} scheme="light" test path={view.path}>
      <SceneView scene={view} language={language} test limits={quick} />
    </Stage>,
  );
afterEach(() => vi.useRealTimers());

/** How long a test waits for a scene to end: the machine's load decides, not the scene. */
const ENDS = { timeout: 20_000 };
/** A scene whose first screen is a page not yet loaded: under a whole run's load the page may take longer than QUICK's look, so a step waits longer for it. */
const LOADING = { ...QUICK, findFor: 5000 };
const phase = (container: HTMLElement) =>
  container.querySelector('[data-scene]')!.getAttribute('data-scene');

describe('a scene on the walks page', () => {
  it('draws the whole app on the fake at its address, as the person it names, and says when its steps are done', async () => {
    const { container } = scene({ path: '/staff', as: 'EMP-0001' });

    expect(phase(container)).toBe('running');
    expect(
      await screen.findByRole('heading', { level: 2, name: words.staff.title }, ENDS),
    ).toBeTruthy();
    await waitFor(() => expect(phase(container)).toBe('done'), ENDS);
    expect(screen.getByRole('link', { name: words.staff.add })).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.nav.settings })).toBeNull();
  });

  it('speaks the language it is given, and does its steps with that language’s words', async () => {
    const { container } = scene(
      {
        path: '/staff/new',
        steps: [
          { fill: 'addPerson.name', text: 'Mai Linh' },
          { fill: 'addPerson.code', text: 'EMP-0100' },
          { press: 'addPerson.submit' },
        ],
      },
      'vi',
      LOADING,
    );

    await waitFor(() => expect(phase(container)).toBe('done'), ENDS);

    expect(
      await screen.findByRole(
        'heading',
        { level: 2, name: DICTIONARIES.vi.addPerson.madeTitle },
        ENDS,
      ),
    ).toBeTruthy();
  });

  it('a company as it is made speaks Vietnamese alone, in English pass too, its steps with the Vietnamese words, and a box named with a code is found by it', async () => {
    const { container } = scene(
      {
        path: '/orders',
        firstSetup: 'open',
        steps: [
          { see: 'firstSetup.title' },
          { press: 'firstSetup.remove' },
          { press: 'firstSetup.remove' },
          { fill: 'firstSetup.number', text: '2' },
          { press: 'firstSetup.create', with: { count: '2' } },
          { press: 'firstSetup.nameThem', link: true },
          { fill: 'staffNames.boxOf', with: { code: 'NV-002' }, text: 'Hà' },
        ],
      },
      'en',
      LOADING,
    );

    await waitFor(() => expect(phase(container)).toBe('done'), ENDS);

    expect(await screen.findByRole('textbox', { name: 'Tên của NV-002' }, ENDS)).toHaveProperty(
      'value',
      'Hà',
    );
  });

  it('shows why a step failed under the app, and stops', async () => {
    const { container } = scene({
      path: '/staff',
      steps: [{ press: 'staff.emptyTitle' }],
    });

    await waitFor(() => expect(phase(container)).toBe('failed'), ENDS);

    expect(container.querySelector('[data-scene-failed]')!.textContent).toBe(
      `step 1 ({"press":"staff.emptyTitle"}): found no button, link or choice named “${words.staff.emptyTitle}”`,
    );
  });

  it('signs the operator in when the scene says so, and leaves the operator’s door shut when it does not', async () => {
    const { container, unmount } = scene({ path: '/operator/clients', operator: true });

    await waitFor(() => expect(phase(container)).toBe('done'), ENDS);
    expect(await screen.findByText('Bình An', {}, ENDS)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: words.nav.clients })).toBeTruthy();
    unmount();

    scene({ path: '/operator/clients' });
    expect(
      (await screen.findByRole('heading', { level: 2, name: words.operator.signIn }, ENDS))
        .textContent,
    ).toBe(words.operator.signIn);
  });

  it('shows the failure of a call the scene cues, as the app does', async () => {
    const { container } = scene({ path: '/staff', cue: 'staffCopy:503' });

    await waitFor(() => expect(phase(container)).toBe('done'), ENDS);

    expect((await screen.findByRole('alert', {}, ENDS)).textContent).toBe(words.common.loadFailed);
  });

  it('draws nothing more once it is gone, whether its steps ended or failed', async () => {
    for (const steps of [[], [{ press: 'staff.emptyTitle' }]]) {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      const { container, unmount } = scene({ path: '/staff', steps });
      expect(phase(container)).toBe('running');
      unmount();

      await vi.advanceTimersByTimeAsync(300);
      vi.useRealTimers();

      expect(document.body.textContent).toBe('');
    }
  });

  it('waits as long as the build can afford when it is given no limits', async () => {
    const { container } = render(
      <Stage colour="#2f7d6d" language="en" scheme="light" test path="/staff">
        <SceneView scene={{ path: '/staff' }} language="en" test />
      </Stage>,
    );

    await waitFor(() => expect(phase(container)).toBe('done'), ENDS);
  });
});
