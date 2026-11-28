import { DEMO_ROOT_NAME } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp, person } from '../../tests/open';
import { ApiError } from '../api';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.en;
const wordsVi = DICTIONARIES.vi;
const hung = person('EMP-0002');
const at = `/staff/${hung.id}`;
const open = () => screen.findByRole('button', { name: words.history.open });

describe('the history card of a person’s page', () => {
  it('stays closed and makes no call until pressed, then reads what was done, newest first, with the fields by name, who and when', async () => {
    const { api } = openApp(at);
    const press = await open();
    expect(screen.getByRole('heading', { name: words.history.title })).toBeTruthy();
    expect(api.personHistory).not.toHaveBeenCalled();
    await api.saveEmployee(hung.id, {
      version: 'e1',
      name: hung.name,
      extra: { ...hung.extra, phone: '0901234567' },
    });
    await api.setPassword(hung.id, null);

    await userEvent.click(press);

    const did = await screen.findAllByText(
      new RegExp(`^(${words.history.did.password}|${words.history.did.save})$`),
    );
    expect(did.map((one) => one.textContent)).toEqual([
      words.history.did.password,
      words.history.did.save,
    ]);
    expect(api.personHistory).toHaveBeenCalledExactlyOnceWith(hung.id);
    expect(
      screen.getByText(words.history.changed.replace('{{fields}}', words.person.phone)),
    ).toBeTruthy();
    expect(screen.getAllByText(new RegExp(`^${DEMO_ROOT_NAME} ·`))).toHaveLength(2);
    expect(screen.queryByRole('button', { name: words.history.open })).toBeNull();
    expect(screen.queryByRole('button', { name: words.history.more })).toBeNull();
    expect(document.body.textContent).not.toContain('0901234567');
  });

  it('says so when nothing was done to the person', async () => {
    openApp(at);
    await userEvent.click(await open());

    expect(await screen.findByText(words.history.empty)).toBeTruthy();
  });

  it('names a company’s own field by its label in the language shown', async () => {
    const line = {
      id: 'x',
      action: 'employee.save' as const,
      by: 'Lan',
      at: '2026-11-28T10:00:00.000Z',
      changed: ['name' as const, { own: 'size', label: { vi: 'Cỡ áo', en: 'Shirt size' } }],
    };
    for (const [language, text] of [
      ['en', 'Name'],
      ['vi', 'Tên'],
    ] as const) {
      const { unmount } = openApp(at, {
        language,
        override: (spied) =>
          spied.personHistory.mockResolvedValueOnce({ lines: [line], next: null }),
      });
      const dictionary = language === 'en' ? words : wordsVi;
      await userEvent.click(await screen.findByRole('button', { name: dictionary.history.open }));
      const fields = `${dictionary.person.name}, ${language === 'en' ? 'Shirt size' : 'Cỡ áo'}`;
      expect(
        await screen.findByText(dictionary.history.changed.replace('{{fields}}', fields)),
        text,
      ).toBeTruthy();
      unmount();
    }
  });

  it('asks for twenty more at a time, a failed ask says so and can be pressed again, and the last page leaves no button', async () => {
    const { api } = openApp(at, {
      override: (spied, original) => {
        spied.personHistory
          .mockImplementationOnce((id, after) => original.personHistory(id, after))
          .mockRejectedValueOnce(new ApiError(503));
      },
    });
    await open();
    for (let n = 0; n < 22; n++) await api.setPassword(hung.id, null);
    await userEvent.click(await open());
    expect(await screen.findAllByText(words.history.did.password)).toHaveLength(20);

    await userEvent.click(screen.getByRole('button', { name: words.history.more }));
    expect((await screen.findByRole('alert')).textContent).toBe(words.history.failed);
    expect(screen.getAllByText(words.history.did.password)).toHaveLength(20);

    await userEvent.click(screen.getByRole('button', { name: words.history.more }));
    await waitFor(() => expect(screen.getAllByText(words.history.did.password)).toHaveLength(22));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: words.history.more })).toBeNull();
    expect(api.personHistory).toHaveBeenCalledTimes(3);
  });

  it('keeps the lines of every page asked for when a third page follows', async () => {
    const { api } = openApp(at);
    await open();
    for (let n = 0; n < 45; n++) await api.setPassword(hung.id, null);
    await userEvent.click(await open());
    await screen.findAllByText(words.history.did.password);

    await userEvent.click(screen.getByRole('button', { name: words.history.more }));
    await waitFor(() => expect(screen.getAllByText(words.history.did.password)).toHaveLength(40));
    await userEvent.click(screen.getByRole('button', { name: words.history.more }));
    await waitFor(() => expect(screen.getAllByText(words.history.did.password)).toHaveLength(45));
    expect(screen.queryByRole('button', { name: words.history.more })).toBeNull();
  });

  it('says a read that failed could not be loaded and reads again when pressed', async () => {
    const { api } = openApp(at, { cue: 'personHistory:503' });
    await userEvent.click(await open());

    expect((await screen.findByRole('alert')).textContent).toBe(words.history.failed);
    await userEvent.click(screen.getByRole('button', { name: words.history.open }));

    expect(await screen.findByText(words.history.empty)).toBeTruthy();
    expect(api.personHistory).toHaveBeenCalledTimes(2);
  });

  it('closes with the form a save redraws, and pressed again shows the save', async () => {
    const { api } = openApp(at);
    await userEvent.click(await open());
    await screen.findByText(words.history.empty);
    await userEvent.type(await screen.findByLabelText(words.person.phone), '0909');
    await userEvent.click(screen.getByRole('button', { name: words.person.save }));

    await userEvent.click(await open());
    expect(await screen.findByText(words.history.did.save)).toBeTruthy();
    expect(api.personHistory).toHaveBeenCalledTimes(2);
  });
});
