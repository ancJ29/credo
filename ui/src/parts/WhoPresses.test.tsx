import { type PressList, type Presses } from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { byRoot, changeCopy, openApp, type Spied } from '../../tests/open';
import { atWidth, hideByWidthNow } from '../../tests/width';
import { type Api, ApiError } from '../api';
import type { DeviceStore } from '../device';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.vi;
const who = words.flow.who;
const user = userEvent.setup({ delay: null });
const person = (code: string) => DEMO_EMPLOYEES.find((one) => one.code === code)!;
const [KHO, , GIAO] = DEMO_STAFF_SETUP.departments;
const list = (named: Partial<PressList> = {}): PressList => ({
  departments: [],
  people: [],
  without: [],
  ...named,
});
/** Ids no person and no department of the demo holds. */
const [GONE, LEFT] = ['00000000000000000000000998', '00000000000000000000000999'];
const said = (text: string) => who.line.replace('{{who}}', text);
/** The working people of the demo but the owner. */
const working = DEMO_EMPLOYEES.filter((one) => !one.archived && !one.owner);

const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp('/settings/flow', { language: 'vi', ...options });
const limited = (presses: Presses) => (_spied: Spied, original: Api, device: DeviceStore) =>
  void byRoot(device, () => original.savePresses({ presses, version: null }));
/** The line of the orders' step a confirm lands on: the first press of the orders' path after the draft. */
const lines = async (text: string) => await screen.findAllByRole('button', { name: said(text) });
/** The line of a step drawn with no button: it names its press by the button's words. */
const named = (button: string, text: string) =>
  who.lineOf.replace('{{button}}', button).replace('{{who}}', text);
/** The two such steps of credo's own path, the note's first and the order's last. */
const bare = async (text: string) => {
  for (const button of [words.orders.confirm, words.orders.outsideDone]) {
    expect(await screen.findByRole('button', { name: named(button, text) })).toBeTruthy();
  }
};
const sheet = () => screen.findByRole('dialog');
const radio = (within_: HTMLElement, name: string) => within(within_).getByRole('radio', { name });
const save = async (dialog: HTMLElement) =>
  await user.click(within(dialog).getByRole('button', { name: words.parts.save }));
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

beforeEach(hideByWidthNow);

describe('Who may press, on the statuses page', () => {
  it('says one line a step on a company that set nothing: everybody with the right, nothing on the step no press reaches', async () => {
    atWidth('wide');
    open();

    // credo's own path: the orders' seven steps, the note's waiting and cancelled; its delivered is the driver's
    expect(await lines(who.everybody)).toHaveLength(7);
    await bare(who.everybody);
    expect(screen.getByText(who.driver)).toBeTruthy();
    expect(screen.queryByText(who.alsoGives)).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('takes four presses for a shop of people: the line, one by one, the name, save', async () => {
    atWidth('phone');
    const { api } = open();
    const [first] = working;

    await user.click((await lines(who.everybody))[0]);
    const dialog = await sheet();
    await user.click(radio(dialog, who.people));
    await user.click(within(dialog).getByRole('checkbox', { name: first.name }));
    await save(dialog);
    await closed();

    expect(api.savePresses).toHaveBeenCalledWith({
      presses: { 'order/draft': list({ people: [first.id] }) },
      version: null,
    });
    expect(await lines(first.shortName ?? first.name)).toHaveLength(1);
    // the statuses are not saved
    expect(api.saveFlowSetup).not.toHaveBeenCalled();
    expect((await api.getFlowSetup()).version).toBeNull();
  });

  it('takes four presses for a company with departments, and keeps the other steps’ lists', async () => {
    atWidth('phone');
    const { api } = open({ override: limited({ 'order/cancelled': list({ people: [GONE] }) }) });

    await user.click((await lines(who.everybody))[0]);
    const dialog = await sheet();
    await user.click(radio(dialog, who.departments));
    await user.click(within(dialog).getByRole('checkbox', { name: KHO.name }));
    await save(dialog);
    await closed();

    expect(api.savePresses).toHaveBeenLastCalledWith(
      expect.objectContaining({
        presses: {
          'order/draft': list({ departments: [KHO.id] }),
          'order/cancelled': list({ people: [GONE] }),
        },
      }),
    );
  });

  it('goes back to everybody by taking the step’s list off', async () => {
    atWidth('wide');
    const { api } = open({ override: limited({ 'order/draft': list({ departments: [KHO.id] }) }) });

    await user.click((await lines(KHO.name))[0]);
    const dialog = await sheet();
    await user.click(radio(dialog, who.everybody));
    await save(dialog);
    await closed();

    expect((await api.getPresses()).presses).toEqual({});
    expect(await lines(who.everybody)).toHaveLength(7);
    await bare(who.everybody);
  });

  it('says those left out, and reads a list whose ids are all gone as the owner alone', async () => {
    atWidth('wide');
    const inKho = working.find((one) => one.department?.id === KHO.id)!;
    open({
      override: limited({
        'order/draft': list({ departments: [KHO.id, GIAO.id], without: [inKho.id] }),
        'order/cancelled': list({ departments: [GONE], people: [LEFT] }),
        'order/confirmed': list(),
      }),
    });

    expect(
      await lines(
        `${KHO.name}, ${GIAO.name}, ${who.without.replace('{{names}}', inKho.shortName ?? inKho.name)}`,
      ),
    ).toHaveLength(1);
    expect(await lines(who.owner)).toHaveLength(2);
    expect(screen.getAllByText(who.nobodyLeft)).toHaveLength(1);
  });

  it('tells how many cannot see orders yet, with the way to their rights', async () => {
    atWidth('wide');
    const blind = (spied: Spied, original: Api, device: DeviceStore) => {
      limited({
        'order/draft': list({ people: [person('EMP-0004').id] }),
        'order/cancelled': list({ departments: [KHO.id] }),
        'request/cancelled': list({ departments: [KHO.id] }),
      })(spied, original, device);
      spied.staffCopy.mockImplementation(async (version) => {
        const read = await original.staffCopy(version);
        if (!read.changed) return read;
        const none = { 'orders.canView': false, 'deliveries.canView': false };
        return {
          ...read,
          data: {
            ...read.data,
            people: read.data.people.map((doc) => ({
              ...doc,
              employee: { ...doc.employee, permissions: none },
            })),
          },
        };
      });
    };
    open({ override: blind });
    const inKho = working.filter((one) => one.department?.id === KHO.id).length;

    expect(await screen.findByText(who.blockedOrders.replace('{{count}}', '1'))).toBeTruthy();
    expect(screen.getByText(who.blockedOrders.replace('{{count}}', String(inKho)))).toBeTruthy();
    expect(screen.getByText(who.blockedNotes.replace('{{count}}', String(inKho)))).toBeTruthy();
    const ways = screen.getAllByRole('link', { name: who.rights });
    expect(ways.map((one) => one.getAttribute('href'))).toEqual([
      `/staff/${person('EMP-0004').id}`,
      '/settings/staff',
      '/settings/staff',
    ]);
  });

  it('has the give’s list on the given step where the company named one, else on the note’s first step', async () => {
    atWidth('wide');
    const { api } = open({
      ownStatuses: 'warehouse',
      override: limited({ 'request/waiting': list({ departments: [KHO.id] }) }),
    });

    const [line, ...more] = await lines(KHO.name);
    expect(more).toHaveLength(0);
    // the company confirms first, so no press both confirms and gives
    expect(screen.queryByText(who.alsoGives)).toBeNull();
    await user.click(line);
    const dialog = await sheet();
    await save(dialog);
    await closed();
    expect(Object.keys((await api.getPresses()).presses)).toEqual(['request/waiting']);
  });

  it('tells that the confirm gives the order too where it does and the give is limited', async () => {
    atWidth('wide');
    open({
      bareFlow: true,
      override: limited({ 'request/waiting': list({ departments: [KHO.id] }) }),
    });

    expect(await screen.findByText(who.alsoGives)).toBeTruthy();
  });

  it('draws no line on a step a rule alone reaches: no press reaches it', async () => {
    atWidth('wide');
    open({
      override: (spied, original) => {
        spied.getFlowSetup.mockImplementation(async () => {
          const doc = await original.getFlowSetup();
          return {
            ...doc,
            flow: {
              kinds: {
                ...doc.flow.kinds,
                request: {
                  statuses: [{ key: 'ghost', stage: 'waiting', word: { vi: 'Ma', en: 'Ghost' } }],
                  moves: [],
                },
              },
              rules: [
                ...doc.flow.rules,
                {
                  key: 'ghost',
                  when: { kind: 'order', status: 'confirmed' },
                  then: { link: 'request', status: 'ghost' },
                },
              ],
            },
          };
        });
      },
    });

    const notes = await screen.findByRole('list', { name: words.flow.kind.request });
    await waitFor(() =>
      expect(within(notes).getAllByRole('button', { name: /^Ai được bấm/ }).length).toBeGreaterThan(
        0,
      ),
    );
    const ghost = within(notes).getByText('Ma').closest('li')!;
    expect(within(ghost).queryByText(/^Ai được bấm/)).toBeNull();
    expect(within(ghost).queryByRole('button', { name: /^Ai được bấm/ })).toBeNull();
  });

  it('opens the office’s “delivered” by the note’s own button word', async () => {
    atWidth('wide');
    open({
      override: (spied, original) => {
        spied.getFlowSetup.mockImplementation(async () => {
          const doc = await original.getFlowSetup();
          const { kinds } = doc.flow;
          return {
            ...doc,
            flow: {
              ...doc.flow,
              kinds: { ...kinds, order: { ...kinds['order'], officeDelivered: true } },
            },
          };
        });
      },
    });
    const notes = await screen.findByRole('list', { name: words.flow.kind.request });
    const step = (await within(notes).findByText(who.driver)).closest('li')!;

    await user.click(within(step).getByRole('button', { name: said(who.everybody) }));

    const title = who.title.replace('{{button}}', words.flow.button.request.deliver);
    expect(await screen.findByRole('dialog', { name: title })).toBeTruthy();
  });

  it('keeps what was ticked when someone else saved first, shows theirs, and saves over it', async () => {
    atWidth('wide');
    const { api, device } = open();
    await user.click((await lines(who.everybody))[0]);
    const dialog = await sheet();
    await user.click(radio(dialog, who.departments));
    await user.click(within(dialog).getByRole('checkbox', { name: KHO.name }));
    const theirs = { 'order/cancelled': list({ departments: [GIAO.id] }) };
    await byRoot(device, () => api.savePresses({ presses: theirs, version: null }));

    await save(dialog);

    expect(await within(dialog).findByText(words.setup.conflict)).toBeTruthy();
    expect(within(dialog).getByRole<HTMLInputElement>('checkbox', { name: KHO.name }).checked).toBe(
      true,
    );
    expect(await screen.findByText(said(GIAO.name))).toBeTruthy();
    await save(dialog);
    await closed();
    expect((await api.getPresses()).presses).toEqual({
      ...theirs,
      'order/draft': list({ departments: [KHO.id] }),
    });
  });

  it('keeps the sheet and says so where the save fails, and closes with nothing saved', async () => {
    atWidth('wide');
    const { api } = open();
    api.savePresses.mockRejectedValue(new ApiError(500, false));
    await user.click((await lines(who.everybody))[0]);
    const dialog = await sheet();

    await save(dialog);
    expect(await within(dialog).findByText(words.setup.saveFailed)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: words.parts.cancel }));
    await closed();
  });

  it('opens a note’s own press over the people, saying who cannot see delivery notes, with no departments to name', async () => {
    atWidth('wide');
    const [first] = working;
    open({
      override: (spied, original, device) => {
        limited({ 'request/cancelled': list({ people: [first.id, working[1].id] }) })(
          spied,
          original,
          device,
        );
        changeCopy(spied, original, ({ setup, people }) => ({
          setup: { ...setup, departments: [] },
          people: people.map((doc) => ({
            ...doc,
            employee: { ...doc.employee, permissions: { 'deliveries.canView': false } },
          })),
        }));
      },
    });

    expect((await screen.findByRole('link', { name: who.rights })).getAttribute('href')).toBe(
      '/staff',
    );
    const named = [first, working[1]].map((one) => one.shortName ?? one.name).join(', ');
    await user.click((await lines(named))[0]);
    const dialog = await sheet();
    expect(within(dialog).queryByRole('radio', { name: who.departments })).toBeNull();
    expect(within(dialog).getAllByText(who.noNotes).length).toBeGreaterThan(0);
  });

  it('says no line before the people are read', async () => {
    atWidth('wide');
    const { api } = open({
      override: (spied) => {
        spied.staffCopy.mockReturnValue(new Promise(() => {}));
      },
    });

    await screen.findByRole('list', { name: words.flow.kind.order });
    await waitFor(() => expect(api.getPresses).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: said(who.everybody) })).toBeNull();
  });

  it('reads again at the press where the lists could not be read', async () => {
    atWidth('wide');
    open({
      override: (spied) => {
        spied.getPresses.mockRejectedValueOnce(new ApiError(500, false));
      },
    });

    await user.click(await screen.findByRole('button', { name: words.common.retry }));
    expect(await lines(who.everybody)).toHaveLength(7);
    await bare(who.everybody);
  });
});
