import { DEMO_EMPLOYEES } from '@credo/shared/demo';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Spied } from '../../../tests/open';
import { Providers } from '../../frame/Providers';
import { DICTIONARIES } from '../../i18n';
import { makeQueryClient } from '../../queries';
import { createFakeApi } from '../../fake';
import { sceneParts } from '../../scene';
import { COPIES, type CopyData } from '../../copies';
import { PersonPage } from './PersonPage';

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
  } = {},
) {
  const parts = sceneParts({ language: 'en', cue });
  const api = parts.api as unknown as Spied;
  const original = { ...parts.api };
  for (const name of Object.keys(api) as (keyof Spied)[]) vi.spyOn(api, name);
  const whole = await createFakeApi({ device: parts.device, cue: null }).staffCopy('');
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
        <MemoryRouter initialEntries={[`/staff/${id}`]}>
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

    await screen.findByDisplayValue(lan.name);

    expect(api.staffCopy).not.toHaveBeenCalled();
    expect(api.getEmployee).not.toHaveBeenCalled();
    expect(api.getStaffSetup).not.toHaveBeenCalled();
    expect(api.getPhoto).toHaveBeenCalledWith(lan.id);
    expect(api.personPasskeys).toHaveBeenCalledWith(lan.id);
  });

  it('A person the copy lacks is checked for once, and shown when the check finds them', async () => {
    const { api } = await opened(lan.id, { lacking: [lan.id] });

    await screen.findByDisplayValue(lan.name);

    expect(api.staffCopy).toHaveBeenCalledOnce();
  });

  it('A person still missing after that check is not there: the page shows its failed state, and asks once', async () => {
    const { api } = await opened('3f2a91bc-0000-4000-8000-0000000000aa');

    expect((await screen.findByRole('alert')).textContent).toContain(words.common.loadFailed);

    expect(api.staffCopy).toHaveBeenCalledOnce();
  });

  it('A save puts the answered doc into the copy, with its version kept, and reads nothing more', async () => {
    const { api, client } = await opened(lan.id);
    const name = await screen.findByDisplayValue(lan.name);
    await userEvent.clear(name);
    await userEvent.type(name, 'Tên mới');

    await userEvent.click(screen.getByRole('button', { name: words.person.save }));

    await screen.findByText(words.person.saved);
    const held = client.getQueryData<CopyData['staff']>(COPIES.staff.key);
    expect(held?.people.find((doc) => doc.employee.id === lan.id)).toMatchObject({
      employee: { name: 'Tên mới' },
      version: 'e2',
    });
    expect(api.staffCopy).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByDisplayValue('Tên mới')).toBeTruthy());
  });

  it('A newer person that lands under an open form meets a conflict on save, not an overwrite', async () => {
    const { api, client } = await opened(lan.id);
    const name = await screen.findByDisplayValue(lan.name);
    // someone else saves them, and the check the tab's return makes brings theirs under the form
    await api.saveEmployee(lan.id, { version: 'e1', name: 'Someone else', extra: lan.extra });
    await client.refetchQueries({ queryKey: COPIES.staff.key });
    await userEvent.clear(name);
    await userEvent.type(name, 'Tên mới');

    await userEvent.click(screen.getByRole('button', { name: words.person.save }));

    expect((await screen.findByRole('alert')).textContent).toContain(words.person.conflict);
  });

  it('Reload after a conflict waits for the check and shows the newer person, and the save after it goes through', async () => {
    const { api } = await opened(lan.id, { cue: 'saveEmployee:409' });
    const name = await screen.findByDisplayValue(lan.name);
    await userEvent.type(name, ' x');
    await userEvent.click(screen.getByRole('button', { name: words.person.save }));
    await screen.findByRole('alert');
    await api.saveEmployee(lan.id, { version: 'e1', name: 'Someone else', extra: lan.extra });

    await userEvent.click(screen.getByRole('button', { name: words.person.conflictReload }));

    const newer = await screen.findByDisplayValue('Someone else');
    await userEvent.type(newer, '!');
    await userEvent.click(screen.getByRole('button', { name: words.person.save }));
    await screen.findByText(words.person.saved);
    expect(api.saveEmployee).toHaveBeenLastCalledWith(
      lan.id,
      expect.objectContaining({ version: 'e2', name: 'Someone else!' }),
    );
  });
});
