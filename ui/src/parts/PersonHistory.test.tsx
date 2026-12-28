import { versionOf } from '../../tests/staff';
import { DEMO_ROOT_NAME, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { changePeople, openApp, person, type Spied, startEditing } from '../../tests/open';
import { atWidth } from '../../tests/width';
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
      version: await versionOf(api, hung.id),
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
    // each act on the person says who did it, by the joining word, the person’s letter and their name
    const byWho = screen.getAllByText(words.history.byWho);
    expect(byWho).toHaveLength(2);
    for (const word of byWho) expect(word.parentElement?.textContent).toContain(DEMO_ROOT_NAME);
    expect(screen.queryByRole('button', { name: words.history.open })).toBeNull();
    expect(screen.queryByRole('button', { name: words.history.more })).toBeNull();
    expect(document.body.textContent).not.toContain('0901234567');
  });

  it('says so when nothing was done to the person', async () => {
    openApp(at);
    await open();

    expect((await screen.findByText(words.history.empty)).getAttribute('style')).toContain(
      'italic',
    );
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

  it('draws what a newer answer holds that it has words for: an act of a later release is left out, a field of one is left out of the sentence, and a record of a kind it does not know shows its code with no link', async () => {
    const stamp = '2026-11-28T10:00:00.000Z';
    openApp(at, {
      language: 'vi',
      override: (spied) => {
        spied.personHistory.mockResolvedValueOnce({
          lines: [
            { id: 'p3', action: 'employee.later' as never, by: 'Lan', at: stamp },
            {
              id: 'p2',
              action: 'employee.save',
              by: 'Lan',
              at: stamp,
              changed: ['name', 'later'] as never,
            },
          ],
          next: null,
        });
        spied.personHistoryBy.mockResolvedValueOnce({
          lines: [
            {
              id: 'b1',
              action: 'customer.save',
              at: stamp,
              ref: { kind: 'later', id: 'x1', day: '2026-11-28', code: 'LATER-1' },
            },
          ] as never,
          next: null,
        });
      },
    });
    await userEvent.click(await screen.findByRole('tab', { name: wordsVi.person.tab.history }));

    expect(
      await screen.findByText(wordsVi.history.changed.replace('{{fields}}', wordsVi.person.name)),
    ).toBeTruthy();
    expect(screen.getByText('LATER-1').closest('a')).toBeNull();
    expect(screen.queryByText(wordsVi.history.failed)).toBeNull();
  });

  it('heads a line of the app’s today “Today” and one of the day before “Yesterday”, by the app’s clock and not the browser’s', async () => {
    const day = 86_400_000;
    // the data set's today, whatever day the test runs on
    const noon = Date.parse(`${DEMO_TODAY}T12:00:00`);
    const line = (id: string, ago: number) => ({
      id,
      action: 'employee.save' as const,
      by: 'Lan',
      at: new Date(noon - ago).toISOString(),
    });
    openApp(at, {
      override: (spied) =>
        spied.personHistory.mockResolvedValueOnce({
          lines: [line('a', 0), line('b', day)],
          next: null,
        }),
    });
    await open();

    await screen.findAllByText(words.history.did.save);
    expect(screen.getAllByRole('heading', { level: 4 }).map((one) => one.textContent)).toEqual([
      words.history.today,
      words.history.yesterday,
    ]);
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
    await userEvent.click(screen.getByRole('tab', { name: words.person.tab.signIn }));
    await startEditing();
    await user.type(await screen.findByLabelText(words.person.phone), '0909');
    await userEvent.click(screen.getByRole('button', { name: words.settings.save }));
    await screen.findByText(words.person.saved);

    await open();
    expect(await screen.findByText(words.history.did.save)).toBeTruthy();
    expect(api.personHistory).toHaveBeenCalledTimes(2);
  });

  describe('what the person did, in the same list', () => {
    const lan = person('EMP-0001');
    const own = (over: object = {}) => ({
      id: 'o1',
      action: 'customer.save' as const,
      at: '2026-11-28T10:00:00.000Z',
      ...over,
    });

    it('reads both sources when it is first shown and has no switch', async () => {
      const { api } = openApp(at, {
        override: (spied) =>
          spied.personHistoryBy.mockResolvedValue({ lines: [own()], next: null }),
      });
      await open();

      expect(await screen.findByText(words.history.by.customerSave)).toBeTruthy();
      expect(screen.queryByRole('radio')).toBeNull();
      expect(api.personHistoryBy).toHaveBeenCalledExactlyOnceWith(hung.id);
      expect(api.personHistory).toHaveBeenCalledTimes(1);
    });

    it('says so when there is nothing on either side', async () => {
      openApp(at);
      await open();

      expect(await screen.findByText(words.history.empty)).toBeTruthy();
    });

    it('shows an act both sides hold once, and the acts of the two sides together newest first', async () => {
      const both = { id: 'both', action: 'employee.save' as const, at: '2026-11-28T10:00:00.000Z' };
      openApp(at, {
        override: (spied) => {
          spied.personHistory.mockResolvedValue({
            lines: [{ ...both, by: 'Lan' }],
            next: null,
          });
          spied.personHistoryBy.mockResolvedValue({
            lines: [
              own({ id: 'newer', action: 'order.create', at: '2026-11-29T10:00:00.000Z' }),
              { ...both, target: hung.id },
            ],
            next: null,
          });
        },
      });
      await open();

      await screen.findByText(words.history.by.orderCreate);
      expect(screen.getAllByText(words.history.did.save)).toHaveLength(1);
      expect(screen.getAllByRole('heading', { level: 5 }).map((one) => one.textContent)).toEqual([
        words.history.by.orderCreate,
        words.history.did.save,
      ]);
    });

    it('draws the code of the record an act was on as a link to its page, one for each kind of record', async () => {
      const ref = (kind: string, code: string, extra: object = {}) =>
        ({ kind, id: `${kind}-id`, code, ...extra }) as never;
      openApp(at, {
        override: (spied) =>
          spied.personHistoryBy.mockResolvedValue({
            lines: [
              own({
                id: 'r1',
                action: 'order.confirm',
                ref: ref('order', 'DH-1', { day: '2026-11-04' }),
              }),
              own({
                id: 'r2',
                action: 'delivery.deliver',
                ref: ref('delivery', 'GH-2', { day: '2026-11-04' }),
              }),
              own({
                id: 'r3',
                action: 'delivery.cancel',
                ref: ref('driverDay', 'TX-3', { day: '2026-11-04' }),
              }),
              own({
                id: 'r6',
                action: 'delivery.day',
                ref: ref('delivery', 'GH-6', { day: '2026-11-04' }),
              }),
              own({ id: 'r4', action: 'customer.save', ref: ref('customer', 'KH-4') }),
              own({ id: 'r5', action: 'product.save', ref: ref('product', 'SP-5') }),
            ],
            next: null,
          }),
      });
      await open();

      const href = async (code: string) =>
        (await screen.findByRole('link', { name: code })).getAttribute('href');
      expect(await href('DH-1')).toBe('/orders/order-id');
      expect(await href('GH-2')).toBe('/deliveries/delivery-id');
      expect(await href('GH-6')).toBe('/deliveries/delivery-id');
      expect(await href('TX-3')).toBe('/deliveries/2026-11-04/drivers/driverDay-id');
      expect(await href('KH-4')).toBe('/customers/customer-id');
      expect(await href('SP-5')).toBe('/products/product-id');
    });

    it('draws the code of a record on a phone as the code face in the text’s colour, inside a row that is itself the press', async () => {
      atWidth('phone');
      openApp(at, {
        override: (spied) =>
          spied.personHistoryBy.mockResolvedValue({
            lines: [
              own({
                id: 'r1',
                action: 'customer.save',
                ref: { kind: 'customer', id: 'customer-id', code: 'KH-4' } as never,
              }),
            ],
            next: null,
          }),
      });
      await open();

      const code = await screen.findByText('KH-4');
      expect(code.tagName).not.toBe('A');
      expect(code.getAttribute('style') ?? '').not.toContain('brand');
      expect(code.closest('a')?.getAttribute('href')).toBe('/customers/customer-id');
    });

    it.each(['phone', 'wide'] as const)(
      'draws the code of a deleted customer and product as words, no link and no press, an act beside it still a link, at %s',
      async (width) => {
        atWidth(width);
        const ref = (kind: string, code: string) => ({ kind, id: `${kind}-id`, code }) as never;
        openApp(at, {
          override: (spied) =>
            spied.personHistoryBy.mockResolvedValue({
              lines: [
                own({ id: 'd1', action: 'customer.delete', ref: ref('customer', 'KH-4') }),
                own({ id: 'd2', action: 'product.delete', ref: ref('product', 'SP-5') }),
                own({ id: 'd3', action: 'customer.save', ref: ref('customer', 'KH-6') }),
              ],
              next: null,
            }),
        });
        await open();

        for (const code of ['KH-4', 'SP-5']) {
          const drawn = await screen.findByText(code);
          expect(drawn.closest('a'), code).toBeNull();
        }
        const beside = await screen.findByText('KH-6');
        expect(beside.closest('a')?.getAttribute('href')).toBe('/customers/customer-id');
      },
    );

    it('asks again from a side that gave a cursor with no lines on it', async () => {
      const { api } = openApp(at, {
        override: (spied) =>
          spied.personHistoryBy
            .mockResolvedValueOnce({ lines: [], next: 'cursor-1' })
            .mockResolvedValueOnce({ lines: [own({ id: 'o9' })], next: null }),
      });
      await open();

      await userEvent.click(await screen.findByRole('button', { name: words.history.more }));
      expect(await screen.findByText(words.history.by.customerSave)).toBeTruthy();
      expect(api.personHistoryBy).toHaveBeenNthCalledWith(2, hung.id, 'cursor-1');
    });

    it('bounds a side that gave a cursor and no lines by how far back it read, so the lines of the other side newer than that show, and moves the bound as it is asked on', async () => {
      const { api } = openApp(at, {
        override: (spied) => {
          spied.personHistory.mockResolvedValue({
            lines: [
              {
                id: 'p1',
                action: 'employee.save' as const,
                by: 'Lan',
                at: '2026-11-20T10:00:00.000Z',
              },
            ],
            next: null,
          });
          spied.personHistoryBy
            .mockResolvedValueOnce({
              lines: [],
              next: 'cursor-1',
              reached: '2026-11-10T10:00:00.000Z',
            })
            .mockResolvedValueOnce({
              lines: [],
              next: 'cursor-2',
              reached: '2026-11-25T10:00:00.000Z',
            });
        },
      });
      await open();

      expect(await screen.findByText(words.history.did.save)).toBeTruthy();
      await userEvent.click(await screen.findByRole('button', { name: words.history.more }));
      await waitFor(() => expect(api.personHistoryBy).toHaveBeenCalledTimes(2));
      // the side now reads back only to the 25th, newer than the line of the 20th, which waits
      await waitFor(() => expect(screen.queryByText(words.history.did.save)).toBeNull());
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

      const link = await screen.findByRole('link', { name: lan.name });
      expect(link.getAttribute('href')).toBe(`/staff/${lan.id}`);
      expect(screen.getAllByRole('link', { name: lan.name })).toHaveLength(1);
      expect(screen.getByText(words.history.did.code)).toBeTruthy();
      expect(screen.getByText(words.history.did.save)).toBeTruthy();
      expect(
        screen.getByText(words.history.changed.replace('{{fields}}', words.person.phone)),
      ).toBeTruthy();
      expect(screen.getAllByTestId('history-when')).toHaveLength(2);
      for (const stamp of screen.getAllByTestId('history-when'))
        expect(stamp.textContent).toMatch(/^\d\d:\d\d$/);
      expect(screen.getByRole('heading', { name: '28 Nov 2026' })).toBeTruthy();
    });

    it('names the driver of a closed day as a person, the link that day, with no code and no joining word', async () => {
      openApp(at, {
        override: (spied) =>
          spied.personHistoryBy.mockResolvedValue({
            lines: [
              own({
                id: 'o1',
                action: 'reconciliation.close',
                ref: { kind: 'driverDay', id: lan.id, code: lan.code, day: '2026-11-04' },
              }),
            ],
            next: null,
          }),
      });
      await open();

      const link = await screen.findByRole('link', { name: lan.name });
      expect(link.getAttribute('href')).toBe(`/deliveries/2026-11-04/drivers/${lan.id}`);
      expect(screen.queryByText(lan.code)).toBeNull();
      expect(screen.queryByText(words.history.for)).toBeNull();
    });

    it('draws the person icon, not a letter, beside a person not named yet', async () => {
      openApp(at, {
        override: (spied, original) => {
          changePeople(spied, original, (employee) =>
            employee.id === lan.id ? { ...employee, name: employee.code } : employee,
          );
          spied.personHistoryBy.mockResolvedValue({
            lines: [own({ id: 'o1', action: 'employee.save', target: lan.id })],
            next: null,
          });
        },
      });
      await open();

      const link = await screen.findByRole('link', { name: lan.code });
      expect(link.parentElement?.querySelector('svg.tabler-icon-user')).not.toBeNull();
    });

    it('opens, on a phone, the person a row names with a press anywhere on the row, the name no link of its own, and a row naming nobody is no press', async () => {
      atWidth('phone');
      openApp(at, {
        override: (spied) =>
          spied.personHistoryBy.mockResolvedValue({
            lines: [
              own({ id: 'o2', action: 'employee.code', target: 'gone-from-the-copy' }),
              own({ id: 'o1', action: 'employee.save', target: lan.id }),
            ],
            next: null,
          }),
      });
      await open();

      const press = await screen.findByRole('link', { name: new RegExp(lan.name) });
      expect(press.getAttribute('href')).toBe(`/staff/${lan.id}`);
      expect(press.querySelector('a')).toBeNull();
      expect(
        screen
          .getAllByRole('link')
          .filter((link) => link.getAttribute('href')?.includes('/staff/')),
      ).toEqual([press]);
    });

    it('makes the name of the person an act was on a press of 44 px on a tablet, its words where they were, and plain on a PC', async () => {
      for (const [width, height] of [
        ['rows', 'var(--credo-press)'],
        ['wide', ''],
      ] as const) {
        atWidth(width);
        const { unmount } = openApp(at, {
          override: (spied) =>
            spied.personHistoryBy.mockResolvedValue({
              lines: [own({ id: 'o1', action: 'employee.save', target: lan.id })],
              next: null,
            }),
        });
        await open();

        const link = await screen.findByRole('link', { name: lan.name });
        expect(link.style.minHeight, width).toBe(height);
        if (height !== '')
          expect(link.style.marginBlock).toBe('calc(-1 * calc((var(--credo-press) - 24px) / 2))');
        unmount();
      }
    });

    it('asks for more, and a failed ask says so and can be pressed again', async () => {
      const { api } = openApp(at, {
        override: (spied) =>
          spied.personHistoryBy
            .mockResolvedValueOnce({ lines: [own({ id: 'o1' })], next: 'cursor-1' })
            .mockRejectedValueOnce(new ApiError(503))
            .mockResolvedValueOnce({
              lines: [own({ id: 'o2', action: 'product.create', at: '2026-11-27T10:00:00.000Z' })],
              next: null,
            }),
      });
      await open();
      await screen.findByText(words.history.by.customerSave);

      await userEvent.click(screen.getByRole('button', { name: words.history.more }));
      expect((await screen.findByRole('alert')).textContent).toBe(words.history.failed);
      await userEvent.click(screen.getByRole('button', { name: words.history.more }));

      expect(await screen.findByText(words.history.by.productCreate)).toBeTruthy();
      expect(screen.getByText(words.history.by.customerSave)).toBeTruthy();
      expect(screen.queryByRole('button', { name: words.history.more })).toBeNull();
      expect(api.personHistoryBy).toHaveBeenNthCalledWith(2, hung.id, 'cursor-1');
    });

    it('says a failed read could not be loaded and reads that source again when pressed', async () => {
      const { api } = openApp(at, { cue: 'personHistoryBy:503' });
      await open();

      expect((await screen.findByRole('alert')).textContent).toBe(words.history.failed);
      await userEvent.click(screen.getByRole('button', { name: words.history.open }));

      expect(await screen.findByText(words.history.empty)).toBeTruthy();
      expect(api.personHistoryBy).toHaveBeenCalledTimes(2);
    });
  });

  it('links a record’s code only for whoever may open its page', async () => {
    atWidth('wide');
    const acts = (spied: Spied) => {
      spied.personHistory.mockResolvedValue({ lines: [], next: null });
      spied.personHistoryBy.mockResolvedValue({
        lines: [
          {
            id: 'b1',
            action: 'customer.save',
            at: '2026-11-28T10:00:00.000Z',
            ref: { kind: 'customer', id: 'c1', day: '2026-11-28', code: 'KH-1' },
          },
        ] as never,
        next: null,
      });
    };
    const view = openApp(at, { override: acts });
    await open();
    expect((await screen.findByText('KH-1')).closest('a')?.getAttribute('href')).toBe(
      '/customers/c1',
    );
    view.unmount();

    openApp(at, {
      override: (spied) => {
        acts(spied);
        spied.me.mockResolvedValue({
          user: { name: 'Xem', root: false, permissions: { 'staff.canView': true } },
        });
      },
    });
    await open();
    expect((await screen.findByText('KH-1')).closest('a')).toBeNull();
  });
});

describe('who and what a line of a person’s history says', () => {
  it('links who did an act to their page, never to the page it is read on, and says a failed delivery and a cancel of the rest as what they were', async () => {
    const other = person('EMP-0001');
    const at_ = '2026-11-28T10:00:00.000Z';
    openApp(at, {
      override: (spied) => {
        spied.personHistory.mockResolvedValue({
          lines: [
            { id: 'a', action: 'employee.save', at: at_, by: 'Lan', byId: other.id },
            { id: 'b', action: 'employee.save', at: at_, by: 'Hùng', byId: hung.id },
          ],
          next: null,
        });
        spied.personHistoryBy.mockResolvedValue({
          lines: [
            { id: 'c', action: 'order.cancel', at: at_, failed: true },
            { id: 'd', action: 'order.cancel', at: at_, rest: true },
          ],
          next: null,
        });
      },
    });
    await open();

    expect(await screen.findByText(words.history.by.deliveryFail)).toBeTruthy();
    expect(screen.getByText(words.history.by.orderCancelRest)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Lan' }).getAttribute('href')).toBe(
      `/staff/${other.id}`,
    );
    expect(screen.queryByRole('link', { name: 'Hùng' })).toBeNull();
  });
});
