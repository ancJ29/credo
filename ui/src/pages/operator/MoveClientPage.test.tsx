import { type ClientListItem, type MoveClientReply } from '@credo/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { ApiError } from '../../api';
import { WIDTHS } from '../../design-system/tokens';
import { Providers } from '../../frame/Providers';
import { DICTIONARIES } from '../../i18n';
import { makeQueryClient } from '../../queries';
import { sceneParts } from '../../scene';
import { MoveClientPage } from './MoveClientPage';

const words = DICTIONARIES.en.operator;
const fill = (text: string, count: number) => text.replace('{{count}}', String(count));
/** A line's boxes: the one the company works on, and the one being cleared. */
const boxes = (text: string, works: string, clearing: string) =>
  text.replace('{{works}}', works).replace('{{clearing}}', clearing);

type Options = { cue?: string; code?: string; before?: (api: Spied) => void };

/** The page alone, on the fake, with a wait that costs nothing, and the list as the page left it. */
function page({ cue, code = 'hoa-sen', before }: Options = {}) {
  const parts = sceneParts({ operator: true, language: 'en', cue });
  const api = parts.api as unknown as Spied;
  const original = { ...parts.api };
  for (const name of Object.keys(api) as (keyof Spied)[]) vi.spyOn(api, name);
  before?.(api);
  const wait = vi.fn<(ms: number) => Promise<void>>(() => Promise.resolve());
  render(
    <Providers colour="#2f7d6d" language="en" test>
      <QueryClientProvider client={makeQueryClient()}>
        <MemoryRouter initialEntries={[`/operator/clients/${code}/move`]}>
          <Routes>
            <Route
              path="/operator/clients/:code/move"
              element={
                <MoveClientPage
                  api={api}
                  passkeys={parts.passkeys}
                  onSignedOut={vi.fn()}
                  wait={wait}
                />
              }
            />
            <Route path="/operator/clients/:code" element={<h2>The company came back</h2>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </Providers>,
  );
  return { api, wait, original };
}

const back = () => screen.findByRole('heading', { level: 2, name: 'The company came back' });
const choose = async () => {
  await userEvent.click(await screen.findByRole('radio', { name: /^b2/ }));
  await userEvent.click(screen.getByRole('button', { name: words.moveMake }));
};
const sequence = (api: Spied, answers: (MoveClientReply | ApiError)[]) => {
  for (const answer of answers) {
    if (answer instanceof ApiError) api.moveClient.mockRejectedValueOnce(answer);
    else api.moveClient.mockResolvedValueOnce(answer);
  }
};
/** The list, with Hoa Sen carrying a mark. */
const carrying = (form: 'copying' | 'sweeping', box: string) => (api: Spied) =>
  api.listClients.mockResolvedValue([
    {
      code: 'hoa-sen',
      name: 'Hoa Sen',
      madeAt: 1,
      link: '/login',
      box: form === 'copying' ? 'home' : 'b2',
      move: { form, box },
    },
  ] satisfies ClientListItem[]);

describe('the page that moves a company to another box', () => {
  it('Has one way back above the title and a Cancel at the foot of the form, both to the company’s page, the foot reads Cancel then the main act, and warns of the move', async () => {
    page();
    await screen.findByRole('radio', { name: 'b2: 112 GB free, 0 companies' });

    expect(screen.getByRole('link', { name: 'Hoa Sen' }).getAttribute('href')).toBe(
      '/operator/clients/hoa-sen',
    );
    expect(
      screen.getByRole('link', { name: DICTIONARIES.en.parts.cancel }).getAttribute('href'),
    ).toBe('/operator/clients/hoa-sen');
    expect(screen.queryByRole('link', { name: words.back })).toBeNull();
    expect(screen.getByText(words.moveIntro)).toBeTruthy();
    // The foot is written Cancel, then the main act: that is the order from a tablet; a phone's stylesheet puts the main act first.
    const foot = screen.getByRole('link', { name: DICTIONARIES.en.parts.cancel }).parentElement!;
    expect([...foot.children].map((one) => one.getAttribute('data-meaning'))).toEqual([
      'other',
      'main',
    ]);
  });

  it('It names the company and its box, lists only the other boxes with free disk and companies, and moves nothing until a box is picked', async () => {
    page();

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.box,
      }),
    ).toBeTruthy();
    expect(
      screen.getByText(words.moveHere.replace('{{name}}', 'Hoa Sen').replace('{{box}}', 'home')),
    ).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'b2: 112 GB free, 0 companies' })).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /^home/ })).toBeNull();
    expect(screen.getByRole('button', { name: words.moveMake }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('With a touch it presses on through the waits, the copy and the sweep, saying what is left each time, and comes back to the company’s page', async () => {
    const { api, wait, original } = page();
    const held: (() => void)[] = [];
    let calls = 0;
    api.moveClient.mockImplementation(async (code, request) => {
      calls += 1;
      // The third and the fifth presses wait for the test to read what the page says.
      if (calls === 3 || calls === 5) await new Promise<void>((release) => held.push(release));
      return await original.moveClient(code, request);
    });

    await choose();

    expect(await screen.findByText(words.moveCopying)).toBeTruthy();
    held[0]();
    expect(
      await screen.findByText(fill(words.moveSweeping.replace('{{clearing}}', 'home'), 30)),
    ).toBeTruthy();
    held[1]();
    expect(await back()).toBeTruthy();
    expect(api.operatorPasskeyConfirmOptions).toHaveBeenCalledExactlyOnceWith(
      'move-client',
      'hoa-sen',
    );
    expect(api.moveClient.mock.calls[0]?.[1]).toMatchObject({ to: 'b2' });
    expect(api.moveClient.mock.calls.slice(1).map((call) => call[1])).toEqual([{}, {}, {}, {}]);
    expect(wait.mock.calls).toEqual([[2000], [2000]]);
  });

  it('While a wait runs the page says the company is closed and for how long', async () => {
    const { api, wait } = page();
    sequence(api, [{ phase: 'waiting', seconds: 15 }, { phase: 'done' }]);
    wait.mockImplementationOnce(async () => {
      await waitFor(() =>
        expect(screen.getByRole('status').textContent).toBe(fill(words.moveWait, 15)),
      );
    });

    await choose();

    expect(await back()).toBeTruthy();
    expect(wait).toHaveBeenCalledExactlyOnceWith(15000);
  });

  it('A failed press says the company is still on its old box and offers to go on, which carries the move to its end', async () => {
    const { api } = page();
    sequence(api, [
      { phase: 'waiting', seconds: 1 },
      new ApiError(503),
      { phase: 'copying', left: 5 },
      { phase: 'switched', seconds: 1 },
      { phase: 'done' },
    ]);
    await choose();

    expect((await screen.findByRole('alert')).textContent).toBe(words.moveFailed);
    expect(screen.getByRole('button', { name: words.moveStop })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.moveGoOn }));

    expect(await back()).toBeTruthy();
    expect(api.moveClient).toHaveBeenCalledTimes(5);
  });

  it('A failed press may be answered by a stop, which puts the company back and sweeps the part copy', async () => {
    const { api } = page();
    sequence(api, [
      { phase: 'waiting', seconds: 1 },
      new ApiError(503),
      { phase: 'stopped', seconds: 1 },
      { phase: 'sweeping', left: 4 },
      { phase: 'done' },
    ]);
    await choose();
    await userEvent.click(await screen.findByRole('button', { name: words.moveStop }));

    expect(await back()).toBeTruthy();
    expect(api.moveClient.mock.calls[2]?.[1]).toEqual({ stop: true });
  });

  it('A press that fails after the switch says the company works on its new box and offers no stop', async () => {
    const { api } = page();
    sequence(api, [
      { phase: 'waiting', seconds: 1 },
      { phase: 'switched', seconds: 1 },
      new ApiError(503),
    ]);
    await choose();

    expect((await screen.findByRole('alert')).textContent).toBe(
      boxes(words.moveFailedAfter, 'b2', 'home'),
    );
    expect(screen.getByRole('button', { name: words.moveGoOn })).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.moveStop })).toBeNull();
  });

  it('A press that fails after a stop says the company works on its old box and the new one is being cleared', async () => {
    const { api } = page();
    sequence(api, [
      { phase: 'waiting', seconds: 1 },
      new ApiError(503),
      { phase: 'stopped', seconds: 1 },
      new ApiError(503),
    ]);
    await choose();
    await userEvent.click(await screen.findByRole('button', { name: words.moveStop }));

    const alert = (await screen.findByRole('alert')).textContent;
    expect(alert).toBe(boxes(words.moveFailedAfter, 'home', 'b2'));
    expect(screen.queryByRole('button', { name: words.moveStop })).toBeNull();
  });

  it('A beginning that fails leaves the form to try again', async () => {
    const { api } = page({ cue: 'moveClient:503' });
    await choose();

    expect((await screen.findByRole('alert')).textContent).toBe(words.moveRefused);
    expect(screen.getByRole('button', { name: words.moveMake })).toBeTruthy();
    expect(api.moveClient).toHaveBeenCalledTimes(1);
  });

  it('A touch not given moves nothing', async () => {
    const { api } = page({ cue: 'passkey:notGiven' });
    await choose();

    expect((await screen.findByRole('alert')).textContent).toBe(DICTIONARIES.en.passkey.notGiven);
    expect(api.moveClient).not.toHaveBeenCalled();
  });

  it('A touch that fails to start moves nothing and says the step failed', async () => {
    const { api } = page({
      before: (api) => api.operatorPasskeyConfirmOptions.mockRejectedValueOnce(new ApiError(503)),
    });
    await choose();

    expect((await screen.findByRole('alert')).textContent).toBe(words.moveRefused);
    expect(api.moveClient).not.toHaveBeenCalled();
  });

  it('A company the list gives no box is on the home box', async () => {
    page({
      before: (api) =>
        api.listClients.mockResolvedValue([
          { code: 'hoa-sen', name: 'Hoa Sen', madeAt: 1, link: '/login' },
        ] satisfies ClientListItem[]),
    });

    expect(
      await screen.findByText(
        words.moveHere.replace('{{name}}', 'Hoa Sen').replace('{{box}}', 'home'),
      ),
    ).toBeTruthy();
  });

  it('holds its warning and its form in a column of the settings’ width, not the page’s', async () => {
    page();
    const make = await screen.findByRole('button', { name: words.moveMake });

    expect(make.closest<HTMLElement>('[style*="max-width"]')?.style.maxWidth).toContain(
      `${WIDTHS.column / 16}rem `,
    );
  });

  it('A form sent with no box picked moves nothing', async () => {
    const { api } = page();
    const make = await screen.findByRole('button', { name: words.moveMake });
    fireEvent.submit(make.closest('form')!);

    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
    expect(api.moveClient).not.toHaveBeenCalled();
  });

  it('A press the session no longer allows (401) opens the sign-in prompt', async () => {
    openApp('/operator/clients/hoa-sen/move', {
      operator: true,
      override: (spied) => spied.moveClient.mockRejectedValueOnce(new ApiError(401)),
    });
    await choose();

    expect(
      await screen.findByRole('dialog', { name: DICTIONARIES.en.passkey.endedTitle }),
    ).toBeTruthy();
  });

  it('A company not in the list has no form', async () => {
    page({ code: 'nobody' });

    expect((await screen.findByRole('status')).textContent).toBe(words.rootUnknown);
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('A back end with one box has nothing to move to', async () => {
    page({
      before: (api) =>
        api.operatorBoxes.mockResolvedValue([{ name: 'home', companies: 3, freeBytes: 1 }]),
    });

    // the calm state: the title in bold with the one grey line, and the line said once, never also as the page's subtitle
    const state = (await screen.findByText(words.moveNoBox)).closest('[role="status"]');
    expect(state?.textContent).toBe(
      `${words.moveNoBox}${words.moveHere.replace('{{name}}', 'Hoa Sen').replace('{{box}}', 'home')}`,
    );
    expect(screen.getAllByText(/Now on home\./)).toHaveLength(1);
    expect(screen.queryByRole('radio')).toBeNull();
    // nothing can be moved, so no warning and no second way back: the one above the title leads
    expect(screen.queryByText(words.moveIntro)).toBeNull();
    expect(screen.queryByRole('link', { name: words.back })).toBeNull();
    expect(screen.getByRole('link', { name: 'Hoa Sen' }).getAttribute('href')).toBe(
      '/operator/clients/hoa-sen',
    );
  });

  it('A page opened mid-copy offers to go on or to stop, and does nothing until one is pressed', async () => {
    const { api } = page({
      before: (api) => {
        carrying('copying', 'b2')(api);
        sequence(api, [
          { phase: 'copying', left: 2 },
          { phase: 'switched', seconds: 1 },
          { phase: 'done' },
        ]);
      },
    });

    expect(await screen.findByText(words.moveUnder.replace('{{box}}', 'b2'))).toBeTruthy();
    expect(api.moveClient).not.toHaveBeenCalled();
    expect(screen.queryByRole('radio')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: words.moveGoOn }));

    expect(await back()).toBeTruthy();
    expect(api.moveClient.mock.calls.map((call) => call[1])).toEqual([{}, {}, {}]);
    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
  });

  it('A page opened mid-copy may stop the move instead', async () => {
    const { api } = page({
      before: (api) => {
        carrying('copying', 'b2')(api);
        sequence(api, [{ phase: 'stopped', seconds: 1 }, { phase: 'done' }]);
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: words.moveStop }));

    expect(await back()).toBeTruthy();
    expect(api.moveClient.mock.calls[0]?.[1]).toEqual({ stop: true });
  });

  it('A page opened on an unfinished sweep presses it on to its end, with no touch and no choice', async () => {
    const { api } = page({
      before: (api) => {
        carrying('sweeping', 'home')(api);
        sequence(api, [{ phase: 'sweeping', left: 7 }, { phase: 'done' }]);
      },
    });

    expect(await back()).toBeTruthy();
    expect(api.moveClient.mock.calls.map((call) => call[1])).toEqual([{}, {}]);
    expect(api.operatorPasskeyConfirmOptions).not.toHaveBeenCalled();
  });

  it('A sweep pressed on from an opened page that fails offers to go on, and no stop', async () => {
    page({
      before: (api) => {
        carrying('sweeping', 'home')(api);
        sequence(api, [new ApiError(503)]);
      },
    });

    expect((await screen.findByRole('alert')).textContent).toBe(
      boxes(words.moveFailedAfter, 'b2', 'home'),
    );
    expect(screen.queryByRole('button', { name: words.moveStop })).toBeNull();
    expect(screen.getByRole('button', { name: words.moveGoOn })).toBeTruthy();
  });

  it('In the app the route opens the page, and the page waits the seconds an answer names', async () => {
    const { api } = openApp('/operator/clients/hoa-sen/move', {
      operator: true,
      override: (spied) => {
        spied.moveClient
          .mockResolvedValueOnce({ phase: 'waiting', seconds: 1 })
          .mockResolvedValueOnce({ phase: 'done' });
      },
    });
    const began = Date.now();
    await choose();

    expect(
      await screen.findByRole(
        'heading',
        {
          level: 2,
          // the title keeps the code on one line by a word joiner after each hyphen
          name: words.companyTitle
            .replace('{{name}}', 'Hoa Sen')
            .replace('{{code}}', 'hoa-\u2060sen'),
        },
        { timeout: 4000 },
      ),
    ).toBeTruthy();
    expect(Date.now() - began).toBeGreaterThanOrEqual(900);
    expect(api.moveClient).toHaveBeenCalledTimes(2);
  });
});
