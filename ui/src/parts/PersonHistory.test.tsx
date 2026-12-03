import { DEMO_ROOT_NAME } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp, person, startEditing } from '../../tests/open';
import { ApiError } from '../api';
import { DICTIONARIES } from '../i18n';

const user = userEvent.setup({ delay: null });

const words = DICTIONARIES.en;
const wordsVi = DICTIONARIES.vi;
const hung = person('EMP-0002');
const at = `/staff/${hung.id}`;
/** The History tab, found; pressing it reads the history. */
const tab = () => screen.findByRole('tab', { name: words.person.tab.history });
const open = async () => userEvent.click(await tab());

describe('the history tab of a person’s page', () => {
  it('makes no call until its tab is opened, then reads what was done, newest first, with the fields by name, who and when', async () => {
    const { api } = openApp(at);
    const press = await tab();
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
    await open();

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
      await userEvent.click(
        await screen.findByRole('tab', { name: dictionary.person.tab.history }),
      );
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
    await tab();
    for (let n = 0; n < 22; n++) await api.setPassword(hung.id, null);
    await open();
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
    await tab();
    for (let n = 0; n < 45; n++) await api.setPassword(hung.id, null);
    await open();
    await screen.findAllByText(words.history.did.password);

    await userEvent.click(screen.getByRole('button', { name: words.history.more }));
    await waitFor(() => expect(screen.getAllByText(words.history.did.password)).toHaveLength(40));
    await userEvent.click(screen.getByRole('button', { name: words.history.more }));
    await waitFor(() => expect(screen.getAllByText(words.history.did.password)).toHaveLength(45));
    expect(screen.queryByRole('button', { name: words.history.more })).toBeNull();
  });

  it('says a read that failed could not be loaded and reads again when pressed', async () => {
    const { api } = openApp(at, { cue: 'personHistory:503' });
    await open();

    expect((await screen.findByRole('alert')).textContent).toBe(words.history.failed);
    await userEvent.click(screen.getByRole('button', { name: words.history.open }));

    expect(await screen.findByText(words.history.empty)).toBeTruthy();
    expect(api.personHistory).toHaveBeenCalledTimes(2);
  });

  it('is read again after a save, by the version it was read at, when its tab is opened again', async () => {
    const { api } = openApp(at);
    await open();
    await screen.findByText(words.history.empty);
    await userEvent.click(screen.getByRole('tab', { name: words.person.tab.profile }));
    await startEditing();
    await user.type(await screen.findByLabelText(words.person.phone), '0909');
    await userEvent.click(screen.getByRole('button', { name: words.person.save }));
    await screen.findByText(words.person.saved);

    await open();
    expect(await screen.findByText(words.history.did.save)).toBeTruthy();
    expect(api.personHistory).toHaveBeenCalledTimes(2);
  });

  describe('what the person did', () => {
    const lan = person('EMP-0001');
    const hidden = (shown: HTMLElement) => shown.closest('[hidden]') !== null;
    const by = () => screen.findByRole('radio', { name: words.history.side.by });
    const own = (over: object = {}) => ({
      id: 'o1',
      action: 'customer.save' as const,
      at: '2026-11-28T10:00:00.000Z',
      ...over,
    });

    it('opens on what was done to the person and reads the other side once, when it is first shown', async () => {
      const { api } = openApp(at, {
        override: (spied) =>
          spied.personHistoryBy.mockResolvedValue({ lines: [own()], next: null }),
      });
      await open();
      await screen.findByText(words.history.empty);
      expect(api.personHistoryBy).not.toHaveBeenCalled();
      expect(screen.getByRole('radio', { name: words.history.side.to })).toHaveProperty(
        'checked',
        true,
      );

      await userEvent.click(await by());

      expect(hidden(await screen.findByText(words.history.by.customerSave))).toBe(false);
      expect(hidden(screen.getByText(words.history.empty))).toBe(true);
      await userEvent.click(screen.getByRole('radio', { name: words.history.side.to }));
      expect(hidden(screen.getByText(words.history.empty))).toBe(false);
      expect(hidden(screen.getByText(words.history.by.customerSave))).toBe(true);
      await userEvent.click(await by());
      expect(hidden(screen.getByText(words.history.by.customerSave))).toBe(false);
      expect(api.personHistoryBy).toHaveBeenCalledExactlyOnceWith(hung.id);
      expect(api.personHistory).toHaveBeenCalledTimes(1);
    });

    it('says so when the person has done nothing', async () => {
      openApp(at);
      await open();
      await userEvent.click(await by());

      const lines = await screen.findAllByText(words.history.emptyBy);
      expect(lines.some((line) => !hidden(line))).toBe(true);
    });

    it('names the other person an act was on as a link to their page, and shows the act alone for one the staff copy lacks', async () => {
      openApp(at, {
        override: (spied) =>
          spied.personHistoryBy.mockResolvedValue({
            lines: [
              own({ id: 'o2', action: 'employee.code', target: 'gone-from-the-copy' }),
              own({ id: 'o1', action: 'employee.save', target: lan.id, changed: ['phone'] }),
            ],
            next: null,
          }),
      });
      await open();
      await userEvent.click(await by());

      const link = await screen.findByRole('link', { name: lan.name });
      expect(link.getAttribute('href')).toBe(`/staff/${lan.id}`);
      expect(screen.getAllByRole('link', { name: lan.name })).toHaveLength(1);
      expect(screen.getByText(words.history.did.code)).toBeTruthy();
      expect(screen.getByText(words.history.did.save)).toBeTruthy();
      expect(
        screen.getByText(words.history.changed.replace('{{fields}}', words.person.phone)),
      ).toBeTruthy();
      expect(screen.getAllByTestId('history-when')).toHaveLength(2);
      expect(screen.queryByText(new RegExp(`^${DEMO_ROOT_NAME} ·`))).toBeNull();
    });

    it('asks for more on this side, and a failed ask says so and can be pressed again', async () => {
      const { api } = openApp(at, {
        override: (spied) =>
          spied.personHistoryBy
            .mockResolvedValueOnce({ lines: [own({ id: 'o1' })], next: 'cursor-1' })
            .mockRejectedValueOnce(new ApiError(503))
            .mockResolvedValueOnce({
              lines: [own({ id: 'o2', action: 'product.create' })],
              next: null,
            }),
      });
      await open();
      await userEvent.click(await by());
      await screen.findByText(words.history.by.customerSave);

      await userEvent.click(screen.getByRole('button', { name: words.history.more }));
      expect((await screen.findByRole('alert')).textContent).toBe(words.history.failed);
      await userEvent.click(screen.getByRole('button', { name: words.history.more }));

      expect(await screen.findByText(words.history.by.productCreate)).toBeTruthy();
      expect(screen.getByText(words.history.by.customerSave)).toBeTruthy();
      expect(screen.queryByRole('button', { name: words.history.more })).toBeNull();
      expect(api.personHistoryBy).toHaveBeenNthCalledWith(2, hung.id, 'cursor-1');
    });

    it('says a failed read could not be loaded and reads that side again when pressed', async () => {
      const { api } = openApp(at, { cue: 'personHistoryBy:503' });
      await open();
      await screen.findByText(words.history.empty);
      await userEvent.click(await by());

      const alerts = await screen.findAllByRole('alert');
      expect(alerts.map((alert) => alert.textContent)).toEqual([words.history.failed]);
      await userEvent.click(screen.getByRole('button', { name: words.history.open }));

      const lines = await screen.findAllByText(words.history.emptyBy);
      expect(lines.some((line) => !hidden(line))).toBe(true);
      expect(api.personHistoryBy).toHaveBeenCalledTimes(2);
    });

    it('draws the switch in the language shown', async () => {
      openApp(at, { language: 'vi' });
      await userEvent.click(await screen.findByRole('tab', { name: wordsVi.person.tab.history }));

      expect(await screen.findByRole('radio', { name: wordsVi.history.side.by })).toBeTruthy();
      expect(screen.getByRole('radio', { name: wordsVi.history.side.to })).toBeTruthy();
    });
  });
});
