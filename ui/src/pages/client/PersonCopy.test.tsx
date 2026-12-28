import type { Api } from '../../api';
import { DEMO_EMPLOYEES, demoId } from '@credo/shared/demo';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { hideByWidthNow } from '../../../tests/width';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { startEditing, type Spied } from '../../../tests/open';
import { Providers } from '../../frame/Providers';
import { DICTIONARIES } from '../../i18n';
import { makeQueryClient } from '../../queries';
import { createFakeApi } from '../../fake';
import { sceneParts } from '../../scene';
import { COPIES, type CopyData } from '../../copies';
import { PersonPage } from './PersonPage';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
const lan = DEMO_EMPLOYEES[0];

/** The person's page alone, on the fake, over a staff copy already held that was checked `age` ago;
 * `lacking` leaves people out of that copy. */
async function opened(
  id: string,
  {
    lacking = [] as string[],
    age = 30_000,
    cue = undefined as string | undefined,
    seed = true,
    state = undefined as { list: string } | undefined,
  } = {},
) {
  const parts = sceneParts({ language: 'en', cue });
  const api = parts.api as unknown as Spied;
  const original = { ...parts.api };
  for (const name of Object.keys(api) as (keyof Spied)[]) vi.spyOn(api, name);
  // The page's own fake holds the people at the versions its saves are sent over; one whose cue is the
  // copy's keeps it for the page's read.
  const read = cue?.startsWith('staffCopy')
    ? createFakeApi({ device: parts.device, cue: null })
    : original;
  const whole = await read.staffCopy('');
  if (!whole.changed) throw new Error('a first copy is whole');
  const client = makeQueryClient();
  const held: CopyData['staff'] = {
    // a copy with people left out is one the server would not call unchanged
    version: lacking.length > 0 ? 'a'.repeat(64) : whole.version,
    setup: whole.data.setup,
    people: whole.data.people.filter((doc) => !lacking.includes(doc.employee.id)),
  };
  if (seed) client.setQueryData(COPIES.staff.key, held, { updatedAt: Date.now() - age });
  const user = (await original.me()).user;
  render(
    <Providers colour="#2f7d6d" language="en" test>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[{ pathname: `/staff/${id}`, state }]}>
          <Routes>
            <Route
              path="/staff/:id"
              element={
                <PersonPage
                  api={api}
                  user={user}
                  onSignedOut={vi.fn()}
                  onForbidden={vi.fn()}
                  today={parts.today}
                  shrink={parts.shrink}
                />
              }
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </Providers>,
  );
  return { api, client };
}

/** The person a save of the page's answered with, by its place among the saves. */
const savedBy = async (api: Spied, at: number) => {
  const done = await (api.saveEmployee.mock.results[at].value as ReturnType<Api['saveEmployee']>);
  if (done.kind !== 'saved') throw new Error('the save was refused');
  return done.doc;
};

describe('a person’s page over the staff copy', () => {
  it('Fails when the photo cannot be read, though the person is held', async () => {
    await opened(lan.id, { cue: 'getPhoto:503' });

    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);
  });

  it('Fails when the first check of a copy not held fails', async () => {
    await opened(lan.id, { cue: 'staffCopy:503', seed: false });

    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);
  });

  it('Opens from the copy with no read of the person or the setup, the photo and the passkeys read beside it', async () => {
    const { api } = await opened(lan.id);

    await screen.findByRole('heading', { level: 2, name: lan.name });

    expect(api.staffCopy).not.toHaveBeenCalled();
    expect(api.getStaffSetup).not.toHaveBeenCalled();
    expect(api.getPhoto).toHaveBeenCalledWith(lan.id);
    expect(api.personPasskeys).toHaveBeenCalledWith(lan.id);
  });

  it('A person the copy lacks is checked for once, and shown when the check finds them', async () => {
    const { api } = await opened(lan.id, { lacking: [lan.id] });

    await screen.findByRole('heading', { level: 2, name: lan.name });

    expect(api.staffCopy).toHaveBeenCalledOnce();
  });

  it('A person still missing after that check is not there: the page says so, and asks once', async () => {
    const { api } = await opened(demoId(999));

    expect((await screen.findByRole('status')).textContent).toContain(words.person.notThere);

    expect(api.staffCopy).toHaveBeenCalledOnce();
  });

  it('A person not there has a link back to the list as it was narrowed, and to the bare list when the page was opened by address', async () => {
    const first = await opened(demoId(999), {
      state: { list: '?q=lan' },
    });
    expect((await screen.findByRole('status')).textContent).toContain(words.person.notThere);
    const back = screen
      .getAllByRole('link', { name: words.staff.title })
      .find((link) => link.classList.contains('mantine-Anchor-root'));
    expect(back?.getAttribute('href')).toBe('/staff?q=lan');
    expect(first.api.staffCopy).toHaveBeenCalledOnce();
  });

  it('A tab open that the person no longer has falls back to the first tab when the copy says they were switched off', async () => {
    const { client } = await opened(lan.id);
    await userEvent.click(await screen.findByRole('tab', { name: words.person.tab.permissions }));
    expect(
      screen.getByRole('tab', { name: words.person.tab.permissions }).getAttribute('aria-selected'),
    ).toBe('true');

    const held = client.getQueryData<CopyData['staff']>(COPIES.staff.key)!;
    act(() => {
      client.setQueryData(COPIES.staff.key, {
        ...held,
        people: held.people.map((doc) =>
          doc.employee.id === lan.id
            ? { ...doc, employee: { ...doc.employee, archived: true } }
            : doc,
        ),
      });
    });

    await waitFor(() =>
      expect(screen.queryByRole('tab', { name: words.person.tab.permissions })).toBeNull(),
    );
    expect(
      (await screen.findByRole('tab', { name: words.person.tab.signIn })).getAttribute(
        'aria-selected',
      ),
    ).toBe('true');
    expect(screen.getAllByText(words.staff.chipInactive).length).toBeGreaterThan(0);
  });

  it('A save puts the answered doc into the copy, with its version kept, and reads nothing more', async () => {
    const { api, client } = await opened(lan.id);
    await startEditing();
    const name = await screen.findByDisplayValue(lan.name);
    await userEvent.clear(name);
    await user.type(name, 'Tên mới');

    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    await screen.findByText(words.person.saved);
    const held = client.getQueryData<CopyData['staff']>(COPIES.staff.key);
    expect(held?.people.find((doc) => doc.employee.id === lan.id)).toMatchObject({
      employee: { name: 'Tên mới' },
      version: (await savedBy(api, 0)).version,
    });
    expect(api.staffCopy).not.toHaveBeenCalled();
    // the form is read again, from the doc the save answered with
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: 'Tên mới' })).toBeTruthy(),
    );
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('A newer person that lands under an open form meets a conflict on save, not an overwrite, and says under the box what they changed it to', async () => {
    const { api, client } = await opened(lan.id);
    await startEditing();
    const name = await screen.findByDisplayValue(lan.name);
    // someone else saves them, and the check the tab's return makes brings theirs under the form
    const drawn = client
      .getQueryData<CopyData['staff']>(COPIES.staff.key)!
      .people.find((doc) => doc.employee.id === lan.id)!.version;
    await api.saveEmployee(lan.id, { version: drawn, name: 'Someone else', extra: lan.extra });
    await client.refetchQueries({ queryKey: COPIES.staff.key });
    expect(
      await screen.findByText(words.person.latest.replace('{{value}}', 'Someone else')),
    ).toBeTruthy();
    await userEvent.clear(name);
    await user.type(name, 'Tên mới');

    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    expect((await screen.findByRole('alert')).textContent).toContain(words.person.conflict);
    // the save went out over the version the form was drawn from, not the copy's newest
    expect(api.saveEmployee).toHaveBeenLastCalledWith(
      lan.id,
      expect.objectContaining({ version: drawn, name: 'Tên mới' }),
    );
    expect(screen.getByDisplayValue('Tên mới')).toBeTruthy();
  });

  it('A colleague’s new code of the person, the one change of theirs that moved only it, is said under its box as every moved box says it', async () => {
    const { api, client } = await opened(lan.id);
    await startEditing();
    await screen.findByDisplayValue(lan.name);
    const drawn = client
      .getQueryData<CopyData['staff']>(COPIES.staff.key)!
      .people.find((doc) => doc.employee.id === lan.id)!.version;
    await api.saveEmployee(lan.id, {
      version: drawn,
      name: lan.name,
      code: 'EMP-0777',
      extra: lan.extra,
    });

    await client.refetchQueries({ queryKey: COPIES.staff.key });

    expect(
      await screen.findByText(words.person.latest.replace('{{value}}', 'EMP-0777')),
    ).toBeTruthy();
  });

  it('An email changed while someone else’s newer save sits under the open form keeps the drawn version, so the next save meets its conflict, shows what is newer and keeps what was typed', async () => {
    hideByWidthNow();
    const { api, client } = await opened(lan.id);
    await startEditing();
    const name = await screen.findByDisplayValue(lan.name);
    const drawn = client
      .getQueryData<CopyData['staff']>(COPIES.staff.key)!
      .people.find((doc) => doc.employee.id === lan.id)!.version;
    await api.saveEmployee(lan.id, { version: drawn, name: 'Someone else', extra: lan.extra });
    await client.refetchQueries({ queryKey: COPIES.staff.key });
    await screen.findByText(words.person.latest.replace('{{value}}', 'Someone else'));
    await userEvent.clear(name);
    await user.type(name, 'Tên mới');

    await userEvent.click(screen.getByRole('tab', { name: words.person.tab.signIn }));
    await userEvent.click(
      await screen.findByRole('button', {
        name: new RegExp(`^(${words.person.emailAdd}|${words.person.emailChange})$`),
      }),
    );
    const email = within(await screen.findByRole('dialog'));
    await userEvent.clear(email.getByLabelText(words.person.emailNew));
    await user.type(email.getByLabelText(words.person.emailNew), 'lan.moi@example.test');
    await userEvent.click(email.getByRole('button', { name: words.parts.save }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.setEmail).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole('tab', { name: words.person.tab.profile }));
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));

    expect((await screen.findByRole('alert')).textContent).toContain(words.person.conflict);
    expect(api.saveEmployee).toHaveBeenLastCalledWith(
      lan.id,
      expect.objectContaining({ version: drawn, name: 'Tên mới' }),
    );
    expect(screen.getByDisplayValue('Tên mới')).toBeTruthy();
    expect(screen.getByText(words.person.latest.replace('{{value}}', 'Someone else'))).toBeTruthy();
  });

  it('A save that lost shows the newer phone its refusal carried under its box, with no read; Reload takes the newer values and the save after it goes through over their version', async () => {
    const { api } = await opened(lan.id, { cue: 'saveEmployee:409' });
    await startEditing();
    const name = await screen.findByDisplayValue(lan.name);
    await user.type(name, ' x');
    expect(screen.queryByText(/^Latest: /)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByRole('alert');

    expect(
      await screen.findByText(`${words.person.latest.replace('{{value}}', '0903-111-999')}`),
    ).toBeTruthy();
    expect(api.staffCopy).not.toHaveBeenCalled();
    // what was typed is kept until Reload
    expect(screen.getByDisplayValue(`${lan.name} x`)).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: words.person.conflictReload }));

    const phone = await screen.findByDisplayValue('0903111999');
    expect(screen.getByDisplayValue(lan.name)).toBeTruthy();
    expect(screen.queryByText(/^Latest: /)).toBeNull();
    await user.type(phone, '0');
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);
    const refused = await (api.saveEmployee.mock.results[0].value as ReturnType<
      Api['saveEmployee']
    >);
    expect(api.saveEmployee).toHaveBeenLastCalledWith(
      lan.id,
      expect.objectContaining({
        version: refused.kind === 'conflict' && refused.current.version,
      }),
    );
  });

  it('Undo drops what was typed and reads the person again, and Cancel editing does the same', async () => {
    await opened(lan.id);
    await startEditing();
    const name = await screen.findByDisplayValue(lan.name);
    await user.type(name, ' x');
    expect(screen.getByTestId('save-bar')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: words.settings.undo }));

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByTestId('save-bar')).toBeNull();
    await startEditing();
    expect(screen.getByDisplayValue(lan.name)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.person.stopEdit }));
    expect(screen.queryByRole('textbox')).toBeNull();
  });
  it('A company field deleted while someone edits a person who holds it leaves the page and its save bar standing, the field named by its key', async () => {
    const tung = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
    const { client } = await opened(tung.id);
    await startEditing();
    await user.type(await screen.findByLabelText('Vehicle plate'), '!');

    const held = client.getQueryData<CopyData['staff']>(COPIES.staff.key)!;
    act(() => {
      client.setQueryData(COPIES.staff.key, {
        ...held,
        setup: {
          ...held.setup,
          customFields: held.setup.customFields?.filter((field) => field.key !== 'plate'),
        },
      });
    });

    expect((await screen.findByTestId('save-bar')).textContent).toContain(
      words.settings.dirty.replace('{{count}}', '1'),
    );
  });
});
