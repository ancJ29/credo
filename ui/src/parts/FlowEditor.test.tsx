import {
  BARE_FLOW,
  DEFAULT_FLOW,
  FLOW_KINDS,
  type FlowColour,
  type FlowConfig,
  type Language,
} from '@credo/shared';
import {
  DEMO_OWN_STATUSES,
  DEMO_PREPARED,
  DEMO_STAFF_SETUP,
  DEMO_WAREHOUSE,
} from '@credo/shared/demo';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { choose } from '../../tests/choose';
import { atWidth } from '../../tests/width';
import { flowTone } from '../design-system/tokens';
import { DICTIONARIES } from '../i18n';
import { addStatus, draftOf, type FlowDraft, sent, setRule } from '../flowEdit';
import type { TurnDepartment } from '../flowView';
import { FlowEditor } from './FlowEditor';

const words = DICTIONARIES.vi;
const edit = words.flow.edit;
const states = words.orders.state;
const user = userEvent.setup({ delay: null });

afterEach(() => atWidth('wide'));

/** The editor over a draft kept as a page keeps one, and what a save would send beside it. */
function Page({
  start,
  open: first = null,
  asked,
  languages,
  departments,
  stockKept,
}: {
  start: FlowDraft;
  open?: string | null;
  asked?: readonly string[];
  languages?: readonly Language[];
  departments?: readonly TurnDepartment[];
  stockKept?: boolean;
}) {
  const [draft, setDraft] = useState(start);
  const [open, setOpen] = useState(first);
  return (
    <>
      <FlowEditor
        draft={draft}
        onChange={setDraft}
        open={open}
        onOpen={setOpen}
        asked={asked}
        languages={languages}
        stored={start.config}
        departments={departments}
        stockKept={stockKept}
        keys
      />
      <output data-testid="sent">{JSON.stringify(sent(FLOW_KINDS, draft))}</output>
    </>
  );
}
const show = (
  start: FlowConfig | FlowDraft,
  options: {
    open?: string;
    asked?: readonly string[];
    languages?: readonly Language[];
    departments?: readonly TurnDepartment[];
    stockKept?: boolean;
  } = {},
) =>
  draw(
    <Page
      start={'config' in start ? start : draftOf(start)}
      open={options.open}
      asked={options.asked}
      languages={options.languages}
      departments={options.departments}
      stockKept={options.stockKept}
    />,
    'vi',
  );
const sentNow = () => JSON.parse(screen.getByTestId('sent').textContent) as FlowConfig;
const keysNow = (kind = 'order') => sentNow().kinds[kind].statuses.map(({ key }) => key);
const pencilName = (name: string) => words.setup.edit.replace('{{name}}', name);
/** A step's pencil: the `at`th of those with its name (a delivery's “Đang giao” follows the order's). */
const openRow = (name: string, at = 0) =>
  user.click(screen.getAllByRole('button', { name: pencilName(name) })[at]);
const panel = (name: string) => within(screen.getByRole('group', { name: pencilName(name) }));
const plusName = (name: string) => edit.add.replace('{{name}}', name);
const plusAfter = (name: string, at = 0) =>
  user.click(screen.getAllByRole('button', { name: plusName(name) })[at]);
const nameBox = () => screen.getByRole<HTMLInputElement>('textbox', { name: edit.name });
const stepsOfOrder = () =>
  within(screen.getByRole('list', { name: words.flow.kind.order })).getAllByRole('listitem');
const stepsOf = (kind: 'order' | 'request') =>
  within(screen.getByRole('list', { name: words.flow.kind[kind] }))
    .getAllByRole('listitem')
    .map((one) => one.textContent ?? '');

/** The demo company's three departments, as the settings know them. */
const DEPARTMENTS: TurnDepartment[] = DEMO_STAFF_SETUP.departments.map(
  ({ id, name, colourSlot }) => ({ id, name, colourSlot }),
);

/** The company that wants one language only. */
const VI_ONLY = ['vi'] as const;

describe('FlowEditor', () => {
  it('flow-ux#9: puts a new step right after the one whose “+” was pressed, opens it with the cursor in its name box, and sends it there with every way both ways', async () => {
    show(DEMO_OWN_STATUSES, { languages: VI_ONLY });
    await plusAfter('Chờ giao');
    expect(document.activeElement).toBe(nameBox());
    await user.type(nameBox(), 'Đã soạn hàng');

    const order = stepsOf('order')
      .filter((line) => line !== '')
      .map((line) => line.replace(/^\d/, ''));
    expect(order.findIndex((line) => line.startsWith('Đã soạn hàng'))).toBe(
      order.findIndex((line) => line.startsWith('Chờ giao')) + 1,
    );
    expect(keysNow()).toEqual(['confirmed', 'da-soan-hang', 'on-the-way', 'fulfilled']);
    const moves = sentNow().kinds.order.moves.map(([from, to]) => `${from}>${to}`);
    for (const other of ['confirmed', 'on-the-way']) {
      expect(moves).toContain(`${other}>da-soan-hang`);
      expect(moves).toContain(`da-soan-hang>${other}`);
    }
    // the new step is marked as new, and says its ways as one line
    expect(screen.getByText(edit.newMark)).toBeTruthy();
    expect(
      panel('Đã soạn hàng').getByText(edit.waysAll.replace('{{names}}', 'Chờ giao, Đang giao')),
    ).toBeTruthy();
    // its goods word is its stage's own
    expect(sentNow().kinds.order.goods?.['da-soan-hang']).toBe('held');
  });

  it('flow-ux#9: adds after the first step and after the draft, and never after a finished step or an exit', async () => {
    show(DEMO_OWN_STATUSES);
    expect(screen.getAllByRole('button', { name: plusName('Nháp') })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: plusName('Chờ giao') })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: plusName('Đang giao') })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: plusName('Hoàn tất') })).toBeNull();
    expect(screen.queryByRole('button', { name: plusName(states.cancelled) })).toBeNull();
    expect(screen.queryByRole('button', { name: plusName(states.delivered) })).toBeNull();

    await plusAfter('Nháp');
    await user.type(screen.getByRole('textbox', { name: words.setup.ownNameVi }), 'Trước');
    // a step stands in its stage's own order: the draft's has the new one after its own
    const inStage = (stage: string) =>
      sentNow()
        .kinds.order.statuses.filter((one) => one.stage === stage)
        .map(({ key }) => key);
    expect(inStage('draft')).toEqual(['truoc']);
    expect(inStage('confirmed')).toEqual(['confirmed', 'on-the-way']);
    await plusAfter('Đang giao', 0);
    await user.type(screen.getByRole('textbox', { name: words.setup.ownNameVi }), 'Sau');
    expect(inStage('confirmed')).toEqual(['confirmed', 'on-the-way', 'sau']);
  });

  it('flow-ux#9: offers no add where a kind holds the most steps it may', () => {
    let full = draftOf(BARE_FLOW);
    for (let at = 0; at < 20; at += 1) full = addStatus(FLOW_KINDS, full, 'order', 'confirmed');
    show(full);
    expect(screen.getAllByRole('button', { name: /^Thêm bước sau/ })).toHaveLength(1);
  });

  it('flow-ux#14: draws every press of the steps line 44 px on a phone: the pencils, the “+” rings and a step’s move arrows, and a small input’s height from 1200', async () => {
    const size = (button: HTMLElement) => button.getAttribute('style') ?? '';
    atWidth('phone');
    show(DEMO_OWN_STATUSES);
    await plusAfter('Chờ giao');
    const phone = [
      screen.getAllByRole('button', { name: pencilName('Chờ giao') })[0],
      screen.getAllByRole('button', { name: plusName('Chờ giao') })[0],
      screen.getByRole('button', { name: edit.down }),
    ];
    for (const button of phone) expect(size(button)).toContain('--ai-size: var(--credo-press)');
    cleanup();
    atWidth('wide');
    show(DEMO_OWN_STATUSES);
    await plusAfter('Chờ giao');
    for (const button of [
      screen.getAllByRole('button', { name: pencilName('Chờ giao') })[0],
      screen.getAllByRole('button', { name: plusName('Chờ giao') })[0],
      screen.getByRole('button', { name: edit.down }),
    ])
      expect(size(button)).toContain('input-sm');
  });

  it('flow-ux#10: moves a step up and down in its stage with the cursor staying on the button pressed, says the new place, and offers no move to a stage’s own step or past the end', async () => {
    show(DEMO_OWN_STATUSES);
    await plusAfter('Chờ giao');
    await user.type(screen.getByRole('textbox', { name: words.setup.ownNameVi }), 'Soạn');
    await user.click(screen.getByRole('button', { name: edit.down }));
    expect(keysNow()).toEqual(['confirmed', 'on-the-way', 'soan', 'fulfilled']);
    // the end of its room: the button is off and the cursor goes to the other
    expect(screen.getByRole<HTMLButtonElement>('button', { name: edit.down }).disabled).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: edit.up }));
    const said = edit.placed
      .replace('{{name}}', 'Soạn')
      .replace('{{number}}', '4')
      .replace('{{kind}}', words.flow.kind.order);
    expect(screen.getAllByRole('status').map((one) => one.textContent)).toContain(said);
    await user.click(screen.getByRole('button', { name: edit.up }));
    expect(keysNow()).toEqual(['confirmed', 'soan', 'on-the-way', 'fulfilled']);
    // it is first of its room now: Up is off, and the cursor goes to Down
    expect(document.activeElement).toBe(screen.getByRole('button', { name: edit.down }));
    // a stage's own step cannot move
    await openRow('Chờ giao');
    expect(panel('Chờ giao').queryByRole('button', { name: edit.up })).toBeNull();
    expect(panel('Chờ giao').queryByRole('button', { name: edit.down })).toBeNull();
  });

  it('flow-ux#12: says the ways as one line, opens the ticks at “Chuyển được sang”, and a way a rule holds is no tick but a line with its reason', async () => {
    show(DEMO_OWN_STATUSES);
    await openRow('Đang giao');
    expect(
      panel('Đang giao').getByText(edit.waysAll.replace('{{names}}', 'Chờ giao')),
    ).toBeTruthy();
    await user.click(panel('Đang giao').getByRole('button', { name: edit.limit }));
    expect(panel('Đang giao').queryByRole('checkbox')).toBeNull();
    expect(
      panel('Đang giao').getByText(edit.heldRule.replace('{{names}}', 'Chờ giao')),
    ).toBeTruthy();
  });

  it('flow-ux#12: ticks and unticks a way nobody needs, and the line says what is left', async () => {
    const free: FlowConfig = {
      kinds: {
        order: {
          statuses: [
            { key: 'a-first', stage: 'confirmed', word: { vi: 'Một', en: 'First' } },
            { key: 'b-second', stage: 'confirmed', word: { vi: 'Hai', en: 'Second' } },
          ],
          moves: [
            ['confirmed', 'a-first'],
            ['confirmed', 'b-second'],
            ['a-first', 'b-second'],
            ['b-second', 'a-first'],
            ['a-first', 'confirmed'],
            ['b-second', 'confirmed'],
          ],
        },
        request: BARE_FLOW.kinds.request,
      },
      rules: [BARE_FLOW.rules[0]],
    };
    show(free);
    await openRow('Một');
    await user.click(panel('Một').getByRole('button', { name: edit.limit }));
    const second = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Hai' });
    expect(second.checked).toBe(true);
    expect(second.disabled).toBe(false);
    await user.click(second);
    expect(second.checked).toBe(false);
    expect(sentNow().kinds.order.moves).not.toContainEqual(['a-first', 'b-second']);
    expect(
      panel('Một').getByText(
        edit.waysSome
          .replace('{{to}}', states.confirmed)
          .replace('{{from}}', `${states.confirmed}, Hai`),
      ),
    ).toBeTruthy();
    await user.click(second);
    expect(sentNow().kinds.order.moves).toContainEqual(['a-first', 'b-second']);
  });

  it('flow-ux#12: says a step no press moves anywhere or from anywhere, and a way that is the only one to a step as a line with its reason', async () => {
    const lone: FlowConfig = {
      kinds: {
        order: {
          statuses: [
            { key: 'a-first', stage: 'confirmed', word: { vi: 'Một', en: 'First' } },
            { key: 'b-second', stage: 'confirmed', word: { vi: 'Hai', en: 'Second' } },
          ],
          moves: [
            ['confirmed', 'a-first'],
            ['a-first', 'b-second'],
          ],
        },
        request: BARE_FLOW.kinds.request,
      },
      rules: [BARE_FLOW.rules[0]],
    };
    show(lone);
    // the stage's own step reaches "Một" by the only way there is: no tick, a line with its reason
    await openRow(states.confirmed);
    await user.click(panel(states.confirmed).getByRole('button', { name: edit.limit }));
    expect(panel(states.confirmed).queryByRole('checkbox', { name: 'Một' })).toBeNull();
    expect(
      panel(states.confirmed).getByText(edit.heldOnly.replace('{{names}}', 'Một')),
    ).toBeTruthy();
    expect(panel(states.confirmed).getByRole('checkbox', { name: 'Hai' })).toBeTruthy();
    expect(
      panel(states.confirmed).getByText(
        edit.waysSome.replace('{{to}}', 'Một').replace('{{from}}', edit.waysNone),
      ),
    ).toBeTruthy();
    // "Hai" goes nowhere and is reached from "Một"
    await openRow('Hai');
    expect(
      panel('Hai').getByText(
        edit.waysSome.replace('{{to}}', edit.waysNone).replace('{{from}}', 'Một'),
      ),
    ).toBeTruthy();
  });

  it('flow-ux#13: says the names in English where the page is read in English', () => {
    draw(<Page start={draftOf(DEMO_OWN_STATUSES)} open="order/on-the-way" />, 'en');
    expect(
      screen.getAllByRole('button', {
        name: DICTIONARIES.en.setup.edit.replace('{{name}}', 'On its way'),
      }).length,
    ).toBeGreaterThan(0);
  });

  it('flow-ux#12: chooses where a step sends the other kind: drawn where credo’s default or the draft has a rule, a quiet press where it has none, “stay as it is” takes the rule away', async () => {
    show(DEMO_OWN_STATUSES);
    await openRow('Chờ lấy hàng');
    const choice = () =>
      screen.getByRole('combobox', { name: edit.rule.replace('{{kind}}', words.flow.of.order) });
    expect((choice() as HTMLInputElement).value).toBe('Chờ giao');
    await choose(user, choice(), edit.ruleKeep);
    expect(sentNow().rules.map(({ key }) => key)).not.toContain('back-to-wait');
    await choose(user, choice(), 'Đang giao');
    expect(sentNow().rules.find(({ when }) => when.status === 'waiting')?.then.status).toBe(
      'on-the-way',
    );
    // the order's own step has no rule: a quiet press opens the choice
    await openRow('Chờ giao');
    const delivery = edit.rule.replace('{{kind}}', words.flow.of.request);
    expect(screen.queryByRole('combobox', { name: delivery })).toBeNull();
    await user.click(
      panel('Chờ giao').getByRole('button', {
        name: edit.ruleOpen.replace('{{kind}}', words.flow.of.request),
      }),
    );
    expect(screen.getByRole('combobox', { name: delivery })).toBeTruthy();
  });

  it('flow-ux#12: draws the choice of the order at once at a delivery’s step that has no rule, and at a delivery’s new step, beside the way-back warning', async () => {
    show(setRule(FLOW_KINDS, draftOf(DEMO_OWN_STATUSES), 'request', 'waiting', null));
    await openRow('Chờ lấy hàng');
    const choice = () =>
      screen.getByRole<HTMLInputElement>('combobox', {
        name: edit.rule.replace('{{kind}}', words.flow.of.order),
      });
    expect(choice().value).toBe(edit.ruleKeep);
    expect(screen.getByText(/vẫn đứng ở/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Tự động chuyển/ })).toBeNull();
    await plusAfter('Chờ lấy hàng');
    expect(choice().value).toBe(edit.ruleKeep);
  });

  it('flow-ux#12: draws a rule from the order to its delivery as support wrote it, at the order’s step, and keeps it', () => {
    const written = setRule(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed', 'waiting');
    show(written, { open: 'order/confirmed' });
    expect(
      screen.getByRole<HTMLInputElement>('combobox', {
        name: edit.rule.replace('{{kind}}', words.flow.of.request),
      }).value,
    ).toBe(states.waiting);
    expect(sentNow().rules.map(({ key }) => key)).toContain('rule-1');
  });

  it('flow-ux#12: says where a choice would make the rules go round, in its own line of the list', async () => {
    show(setRule(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed', 'waiting'), {
      open: 'request/waiting',
    });
    await user.click(
      screen.getByRole('combobox', { name: edit.rule.replace('{{kind}}', words.flow.of.order) }),
    );
    const circle = screen.getByRole('option', {
      name: edit.ruleCircle.replace('{{name}}', states.confirmed),
    });
    expect(circle.getAttribute('data-combobox-disabled')).toBe('true');
    expect(
      screen.getByRole('option', { name: edit.ruleKeep }).getAttribute('data-combobox-disabled'),
    ).toBeNull();
  });

  it('flow-ux#12: offers no choice where no record can be found, and says an answer that is the only one as a line', async () => {
    show(BARE_FLOW);
    await openRow(states.fulfilled);
    await openRow(states.draft);
    // no choice of where the other kind goes is offered (the colour is a picker on the line, no box)
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
    expect(screen.queryAllByRole('button', { name: /^Tự động chuyển/ })).toHaveLength(0);
    // the delivery's cancelled stage comes after the order's, the second “cancelled” row
    await openRow(states.cancelled, 1);
    expect(
      screen.getByText(
        edit.ruleFixed
          .replace('{{kind}}', words.flow.of.order)
          .replace('{{status}}', states.confirmed),
      ),
    ).toBeTruthy();
  });

  it('flow-ux#12: leaves a cancelled delivery no “stay” where it has other answers', async () => {
    show(DEMO_OWN_STATUSES);
    await openRow(states.cancelled, 1);
    const choice = screen.getByRole('combobox', {
      name: edit.rule.replace('{{kind}}', words.flow.of.order),
    });
    expect((choice as HTMLInputElement).value).toBe('Chờ giao');
    await user.click(choice);
    expect(screen.queryByRole('option', { name: edit.ruleKeep })).toBeNull();
    expect(screen.getByRole('option', { name: 'Đang giao' })).toBeTruthy();
  });

  it('flow-ux#14: warns of a way back forgotten at the earlier step alone, and one press gives the rule and takes the warning away', async () => {
    show(setRule(FLOW_KINDS, draftOf(DEMO_OWN_STATUSES), 'request', 'waiting', null));
    await openRow('Chờ lấy hàng');
    const warning = edit.wayBack
      .replace('{{kind}}', words.flow.of.request)
      .replace('{{link}}', words.flow.of.order)
      .replace('{{name}}', 'Đang giao');
    expect(screen.getByText(warning)).toBeTruthy();
    await user.click(
      screen.getByRole('button', {
        name: edit.wayBackMend
          .replace('{{link}}', words.flow.of.order)
          .replace('{{name}}', 'Chờ giao'),
      }),
    );
    expect(screen.queryByText(warning)).toBeNull();
    expect(sentNow().rules.find(({ when }) => when.status === 'waiting')?.then.status).toBe(
      'confirmed',
    );
    // the later step is never warned
    await openRow('Đang giao', 1);
    expect(screen.queryByText(/vẫn đứng ở/)).toBeNull();
  });

  it('flow-ux#13: draws one name box where the company uses one language, and typing there leaves no old second name behind', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/on-the-way', languages: VI_ONLY });
    expect(screen.queryByRole('textbox', { name: words.setup.ownNameEn })).toBeNull();
    expect(nameBox().value).toBe('Đang giao');
    await user.clear(nameBox());
    await user.type(nameBox(), 'Trên đường');
    const word = sentNow().kinds.order.statuses.find(({ key }) => key === 'on-the-way')!.word;
    expect(word).toEqual({ vi: 'Trên đường', en: 'Trên đường' });
  });

  it('flow-ux#13: types into the English where the company uses English alone', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/on-the-way', languages: ['en'] });
    expect(nameBox().value).toBe('On its way');
    await user.clear(nameBox());
    await user.type(nameBox(), 'Out');
    const word = sentNow().kinds.order.statuses.find(({ key }) => key === 'on-the-way')!.word;
    expect(word).toEqual({ vi: 'Out', en: 'Out' });
  });

  it('flow-ux#13: draws both name boxes where the company uses both, with credo’s word as the placeholder of a stage’s own step, and gives it back when both are emptied', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/confirmed' });
    const vi = screen.getByRole<HTMLInputElement>('textbox', { name: words.setup.ownNameVi });
    expect(vi.value).toBe('Chờ giao');
    expect(vi.placeholder).toBe(states.confirmed);
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: words.setup.ownNameEn }).placeholder,
    ).toBe(DICTIONARIES.en.orders.state.confirmed);
    await user.clear(vi);
    await user.clear(screen.getByRole('textbox', { name: words.setup.ownNameEn }));
    expect(screen.getByRole('button', { name: pencilName(states.confirmed) })).toBeTruthy();
    expect(sentNow().kinds.order.statuses.some(({ key }) => key === 'confirmed')).toBe(false);
  });

  it('flow-ux#13: names a step by the other language where this one’s box is empty, and shows it in the one box', () => {
    const english: FlowConfig = {
      ...BARE_FLOW,
      kinds: {
        ...BARE_FLOW.kinds,
        order: {
          statuses: [{ key: 'confirmed', stage: 'confirmed', word: { vi: '', en: 'To deliver' } }],
          moves: [],
        },
      },
    };
    show(english, { open: 'order/confirmed', languages: VI_ONLY });
    expect(screen.getByRole('button', { name: pencilName('To deliver') })).toBeTruthy();
    expect(nameBox().value).toBe('To deliver');
  });

  it('flow-ux#16: says a name missing under its box once the person has left it, and a name used for two steps with the name', async () => {
    show(DEMO_OWN_STATUSES);
    await plusAfter('Chờ giao');
    const kind = edit.nameMissing.replace('{{kind}}', words.flow.kind.order);
    expect(screen.queryByText(kind)).toBeNull();
    const vi = screen.getByRole('textbox', { name: words.setup.ownNameVi });
    await user.click(vi);
    await user.tab();
    expect(screen.getByText(kind)).toBeTruthy();
    await user.type(vi, 'Chờ giao');
    expect(screen.queryByText(kind)).toBeNull();
    expect(screen.getByText(edit.nameTwice.replace('{{name}}', 'Chờ giao'))).toBeTruthy();
    await user.clear(vi);
    await user.type(vi, 'Soạn');
    expect(screen.queryByText(/dùng cho hai bước/)).toBeNull();
  });

  it('flow-ux#16: puts the cursor in the name box of the step a request names, and takes no step from a request taken back', () => {
    const open = 'order/new-1';
    const added = addStatus(FLOW_KINDS, draftOf(DEMO_OWN_STATUSES), 'order', 'confirmed');
    const bare = (request: { row: string } | null) => (
      <FlowEditor
        draft={added}
        onChange={() => undefined}
        open={open}
        onOpen={() => undefined}
        languages={VI_ONLY}
        request={request}
      />
    );
    const { rerender } = draw(bare(null), 'vi');
    expect(document.activeElement).not.toBe(nameBox());
    rerender(bare({ row: open }));
    expect(document.activeElement).toBe(nameBox());
    rerender(bare(null));
    expect(nameBox()).toBeTruthy();
  });

  it('flow-ux#16: says a name missing at once where the person has already left it, and puts the cursor in the box the save bar sent it to', () => {
    const added = addStatus(FLOW_KINDS, draftOf(DEMO_OWN_STATUSES), 'order', 'confirmed');
    show(added, { open: 'order/new-1', asked: ['order/new-1'] });
    expect(
      screen.getByText(edit.nameMissing.replace('{{kind}}', words.flow.kind.order)),
    ).toBeTruthy();
  });

  it('flow-ux#17: removes a saved step and says what went with it, the cursor going to the pencil of the step above, and a new one with its name alone', async () => {
    show(DEMO_OWN_STATUSES);
    await openRow('Đang giao');
    await user.click(screen.getByRole('button', { name: `${words.setup.remove} Đang giao` }));

    expect(
      screen.getByText(
        edit.removed
          .replace('{{name}}', 'Đang giao')
          .replace('{{kind}}', words.flow.kind.order)
          .replace('{{to}}', 'Chờ giao'),
      ),
    ).toBeTruthy();
    expect(screen.getAllByRole('button', { name: pencilName('Đang giao') })).toHaveLength(1);
    expect(keysNow()).not.toContain('on-the-way');
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: pencilName('Chờ giao') }),
    );
    await plusAfter('Chờ giao');
    await user.click(
      screen.getByRole('button', { name: `${words.setup.remove} ${edit.newStatus}` }),
    );
    expect(screen.getByText(edit.removedNew.replace('{{name}}', edit.newStatus))).toBeTruthy();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: pencilName('Chờ giao') }),
    );
    await user.click(screen.getByRole('button', { name: words.parts.close }));
    expect(screen.queryByText(/Đã xóa bước/)).toBeNull();
  });

  it('words-details#15: a removed step with no rule at it says “và quy tắc của bước này” nowhere', async () => {
    show({ ...DEMO_OWN_STATUSES, rules: [] });
    await openRow('Đang giao');
    await user.click(screen.getByRole('button', { name: `${words.setup.remove} Đang giao` }));

    expect(
      screen.getByText('Đã xóa bước “Đang giao”. Đơn hàng đang ở đây sẽ hiện là “Chờ giao”.'),
    ).toBeTruthy();
  });

  it('flow-ux#17: goes through add, name, move and remove with the keyboard, the cursor never lost to the page’s top', async () => {
    show(DEMO_OWN_STATUSES);
    screen.getAllByRole('button', { name: plusName('Chờ giao') })[0].focus();
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(
      screen.getByRole('textbox', { name: words.setup.ownNameVi }),
    );
    await user.keyboard('Soạn');
    screen.getByRole('button', { name: edit.down }).focus();
    await user.keyboard('{Enter}');
    expect(document.activeElement).not.toBe(document.body);
    screen.getByRole('button', { name: `${words.setup.remove} Soạn` }).focus();
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(
      screen.getAllByRole('button', { name: pencilName('Đang giao') })[0],
    );
  });

  it('flow-ux#9: goes back to credo’s default whole, which is offered only where the draft is not already it', async () => {
    show(DEFAULT_FLOW);
    expect(screen.queryByRole('button', { name: edit.default })).toBeNull();
    await plusAfter(states.confirmed);
    await user.click(screen.getByRole('button', { name: edit.default }));

    expect(sentNow()).toEqual(DEFAULT_FLOW);
    expect(screen.queryByRole('button', { name: edit.default })).toBeNull();
    expect(screen.queryByRole('group', { name: pencilName(edit.newStatus) })).toBeNull();
  });

  it('flow-ux#9: draws a config that holds no kind, and closes a step pressed again', async () => {
    const bare: FlowConfig = { kinds: {}, rules: DEFAULT_FLOW.rules };
    draw(<Page start={draftOf(bare)} />, 'vi');
    const name = pencilName(states.confirmed);
    await user.click(screen.getByRole('button', { name }));
    expect(screen.getByRole('group', { name })).toBeTruthy();
    await user.click(screen.getByRole('button', { name }));
    expect(screen.queryByRole('group', { name })).toBeNull();
  });

  it('flow-ux#8: draws on a phone, where a remove first asks', async () => {
    atWidth('phone');
    show(DEMO_OWN_STATUSES);
    await openRow('Đang giao');
    await user.click(screen.getByRole('button', { name: `${words.setup.remove} Đang giao` }));

    expect(screen.getByRole('button', { name: edit.remove })).toBeTruthy();
    expect(screen.queryByText(/Đã xóa bước/)).toBeNull();
    await user.click(screen.getByRole('button', { name: edit.remove }));
    expect(screen.getByText(/Đã xóa bước “Đang giao”/)).toBeTruthy();
  });

  it('flow-ux#15: keeps and deducts the order’s goods by a tick under the card’s head: on, each step takes its stage’s word; off, the table goes with one line', async () => {
    show(BARE_FLOW);
    const tick = () => screen.getByRole<HTMLInputElement>('checkbox', { name: edit.goodsKeep });
    expect(tick().checked).toBe(false);
    expect(screen.getAllByRole('checkbox', { name: edit.goodsKeep })).toHaveLength(1);
    // the tick stands in the order's card, over its steps
    expect(
      tick().compareDocumentPosition(screen.getByRole('list', { name: words.flow.kind.order })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await openRow(states.confirmed);
    expect(screen.queryByRole('radio', { name: words.flow.goods.held })).toBeNull();

    await user.click(tick());
    expect(tick().checked).toBe(true);
    expect(sentNow().kinds.order.goods).toEqual({ confirmed: 'held', fulfilled: 'out' });
    expect(
      screen.getByRole<HTMLInputElement>('radio', { name: words.flow.goods.held }).checked,
    ).toBe(true);
    expect(screen.queryByText(edit.goodsOff)).toBeNull();
    // the tick turned on over a config that kept no goods says to count the stock
    expect(screen.getByText(edit.goodsOn)).toBeTruthy();

    // a company that never kept goods is told nothing of giving them back
    await user.click(tick());
    expect(sentNow().kinds.order).not.toHaveProperty('goods');
    expect(screen.queryByText(edit.goodsOff)).toBeNull();
    expect(screen.queryByRole('radio', { name: words.flow.goods.held })).toBeNull();
    // and on again, it is asked to count the stock again, every time
    await user.click(tick());
    expect(screen.getByText(edit.goodsOn)).toBeTruthy();
    // the return to the default of a company that kept none says nothing of giving goods back
    await user.click(screen.getByRole('button', { name: edit.default }));
    expect(screen.queryByText(edit.goodsOff)).toBeNull();
  });

  it('stock-steps#2: a company that keeps no stock is asked nothing of goods: no tick under the card’s head, no goods at a step open or drawn, and what the draft holds is sent as it is', async () => {
    show(DEMO_PREPARED, { stockKept: false });
    expect(screen.queryByRole('checkbox', { name: edit.goodsKeep })).toBeNull();
    expect(screen.queryByText(words.flow.goods.held)).toBeNull();
    await openRow(states.confirmed);
    expect(screen.queryByRole('radio', { name: words.flow.goods.held })).toBeNull();
    expect(screen.queryByText(words.flow.goods.held)).toBeNull();
    expect(sentNow()).toEqual(DEMO_PREPARED);
    // the return to the default keeps no line of giving goods back
    await user.click(screen.getByRole('button', { name: edit.default }));
    expect(screen.queryByText(edit.goodsOff)).toBeNull();
    cleanup();
    show(DEMO_PREPARED, { stockKept: true });
    expect(screen.getByRole('checkbox', { name: edit.goodsKeep })).toBeTruthy();
    expect(screen.getAllByText(words.flow.goods.held).length).toBeGreaterThan(0);
  });

  it('confirm-first#3: a tick under the orders’ head turns confirming first on and off, and the deliveries have none', async () => {
    show(BARE_FLOW);
    const name = words.flow.confirmFirst;
    const tick = () => screen.getByRole<HTMLInputElement>('checkbox', { name });
    expect(screen.getAllByRole('checkbox', { name })).toHaveLength(1);
    expect(tick().checked).toBe(false);
    await user.click(tick());
    expect(tick().checked).toBe(true);
    expect(sentNow().kinds.order.confirmFirst).toBe(true);
    await user.click(tick());
    expect(sentNow().kinds.order).not.toHaveProperty('confirmFirst');
  });

  it('office-delivered#4: a switch under the orders’ head lets the office report a delivery in the driver’s place, off by default, and the deliveries have none', async () => {
    show(DEMO_OWN_STATUSES);
    const box = () =>
      screen.getByRole<HTMLInputElement>('checkbox', { name: words.flow.officeDelivered });
    expect(screen.getAllByRole('checkbox', { name: words.flow.officeDelivered })).toHaveLength(1);
    expect(box().checked).toBe(false);
    await user.click(box());
    expect(box().checked).toBe(true);
    expect(sentNow().kinds.order.officeDelivered).toBe(true);
    await user.click(box());
    expect(sentNow().kinds.order).not.toHaveProperty('officeDelivered');
  });

  it('given-status#8: a select under the orders’ head chooses the step a give moves the order to among the confirmed ones, and none takes it off; the deliveries have none', async () => {
    show(DEMO_OWN_STATUSES);
    const box = () => screen.getByRole<HTMLInputElement>('combobox', { name: words.flow.given });
    expect(screen.getAllByRole('combobox', { name: words.flow.given })).toHaveLength(1);
    expect(box().value).toBe(words.flow.givenNone);
    await choose(user, box(), 'Đang giao');
    expect(box().value).toBe('Đang giao');
    expect(sentNow().kinds.order.given).toBe('on-the-way');
    await choose(user, box(), words.flow.givenNone);
    expect(sentNow().kinds.order).not.toHaveProperty('given');
    cleanup();
    // a company with no confirmed step of its own is offered none
    show(BARE_FLOW);
    expect(screen.queryByRole('combobox', { name: words.flow.given })).toBeNull();
  });

  it('outside#10: a select under the give’s shows the step a carrier’s send holds now, gains no field until a person chooses another, and offers to keep the step', async () => {
    show(DEMO_OWN_STATUSES);
    const box = () =>
      screen.getByRole<HTMLInputElement>('combobox', { name: words.flow.carrierSent });
    expect(box().value).toBe(words.flow.givenNone);
    await choose(user, box(), words.flow.givenNone);
    expect(sentNow().kinds.order).not.toHaveProperty('carrierSent');
    // unnamed, it follows the give's step
    await choose(
      user,
      screen.getByRole<HTMLInputElement>('combobox', { name: words.flow.given }),
      'Đang giao',
    );
    expect(box().value).toBe('Đang giao');
    expect(sentNow().kinds.order).not.toHaveProperty('carrierSent');
    await choose(user, box(), words.flow.givenNone);
    expect(box().value).toBe(words.flow.givenNone);
    expect(sentNow().kinds.order.carrierSent).toBeNull();
    await choose(user, box(), 'Đang giao');
    expect(sentNow().kinds.order.carrierSent).toBe('on-the-way');
    cleanup();
    show(BARE_FLOW);
    expect(screen.queryByRole('combobox', { name: words.flow.carrierSent })).toBeNull();
  });

  it('flow-ux#15: turned off and on again in one edit says nothing of counting, and gives the company’s own table back', async () => {
    show(DEMO_OWN_STATUSES);
    const tick = () => screen.getByRole<HTMLInputElement>('checkbox', { name: edit.goodsKeep });
    const before = sentNow().kinds.order.goods;
    await user.click(tick());
    expect(screen.getByText(edit.goodsOff)).toBeTruthy();
    await user.click(tick());
    expect(screen.queryByText(edit.goodsOn)).toBeNull();
    expect(screen.queryByText(edit.goodsOff)).toBeNull();
    expect(sentNow().kinds.order.goods).toEqual(before);
  });

  it('flow-ux#12: chooses where the goods are at a step among the words its stage allows, and says the one word of a finished stage as a line', async () => {
    show(DEMO_OWN_STATUSES);
    await openRow('Đang giao');
    expect(
      screen.getByRole<HTMLInputElement>('radio', { name: words.flow.goods.held }).checked,
    ).toBe(true);
    await user.click(screen.getByRole('radio', { name: words.flow.goods.out }));
    expect(sentNow().kinds.order.goods?.['on-the-way']).toBe('out');
    expect(
      screen.getByRole<HTMLInputElement>('radio', { name: words.flow.goods.out }).checked,
    ).toBe(true);

    await openRow('Hoàn tất');
    expect(
      screen.getByText(edit.goodsFixed.replace('{{word}}', words.flow.goods.out)),
    ).toBeTruthy();
  });

  it('flow-ux#12: gives a new step its stage’s word, and a removed one leaves the table', async () => {
    show(DEMO_OWN_STATUSES);
    await plusAfter('Chờ giao');
    expect(
      screen.getByRole<HTMLInputElement>('radio', { name: words.flow.goods.held }).checked,
    ).toBe(true);
    expect(sentNow().kinds.order.goods).toMatchObject({ status: 'held' });

    await openRow('Đang giao');
    await user.click(screen.getByRole('button', { name: `${words.setup.remove} Đang giao` }));
    expect(sentNow().kinds.order.goods).not.toHaveProperty('on-the-way');
  });

  it('flow-ux#15: says the goods are no longer kept at the return to the default of a company that kept them, and nothing of it to one that kept none', async () => {
    show(DEMO_OWN_STATUSES);
    await user.click(screen.getByRole('button', { name: edit.default }));
    expect(screen.getByText(edit.goodsOff)).toBeTruthy();
    expect(screen.getByText(edit.defaultOwn)).toBeTruthy();
    expect(sentNow()).toEqual(DEFAULT_FLOW);
  });

  it('flow-ux#15: says nothing of records at steps of their own where the company has none', async () => {
    show(setRule(FLOW_KINDS, draftOf(BARE_FLOW), 'order', 'confirmed', 'waiting'));
    await user.click(screen.getByRole('button', { name: edit.default }));
    expect(screen.queryByText(edit.defaultOwn)).toBeNull();
    expect(screen.queryByText(edit.goodsOff)).toBeNull();
  });
});

describe('FlowEditor, whose turn', () => {
  const turnBox = () => screen.getByRole<HTMLInputElement>('combobox', { name: words.flow.turn });

  it('whose-turn#2: draws no choice where the page knows no department', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/on-the-way' });
    await screen.findByRole('group', { name: pencilName('Đang giao') });
    expect(screen.queryByRole('combobox', { name: words.flow.turn })).toBeNull();
  });

  it('whose-turn#2: names a department at a status of the company’s own and takes it off with “Không ai”', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/on-the-way', departments: DEPARTMENTS });
    expect(turnBox().value).toBe(words.flow.turnNone);
    await choose(user, turnBox(), DEPARTMENTS[0].name);
    expect(sentNow().kinds.order.statuses.find(({ key }) => key === 'on-the-way')?.turn).toBe(
      DEPARTMENTS[0].id,
    );
    expect(turnBox().value).toBe(DEPARTMENTS[0].name);
    // the read line under the step says it, in the department's colour
    expect(
      screen
        .getAllByText(DEPARTMENTS[0].name)
        .some((one) => one.getAttribute('style')?.includes('--credo-dept-')),
    ).toBe(true);
    await choose(user, turnBox(), words.flow.turnNone);
    expect(
      'turn' in (sentNow().kinds.order.statuses.find(({ key }) => key === 'on-the-way') ?? {}),
    ).toBe(false);
  });

  it('whose-turn#2: lists a stage’s own status that names a turn with credo’s word, unlists it when the turn is taken off, and keeps it when its boxes are emptied', async () => {
    show(BARE_FLOW, { open: 'order/confirmed', departments: DEPARTMENTS });
    await choose(user, turnBox(), DEPARTMENTS[1].name);
    const own = () => sentNow().kinds.order.statuses.find(({ key }) => key === 'confirmed');
    expect(own()).toEqual({
      key: 'confirmed',
      stage: 'confirmed',
      word: { vi: states.confirmed, en: DICTIONARIES.en.orders.state.confirmed },
      turn: DEPARTMENTS[1].id,
      colour: `hue-${DEPARTMENTS[1].colourSlot}`,
    });
    await choose(user, turnBox(), words.flow.turnNone);
    expect(own()).toBeUndefined();
    await choose(user, turnBox(), DEPARTMENTS[1].name);
    await user.clear(screen.getByRole('textbox', { name: words.setup.ownNameVi }));
    expect(own()?.turn).toBe(DEPARTMENTS[1].id);
  });

  it('whose-turn#2: a department gone reads as none in the choice, and the file keeps it until a person changes it', () => {
    const gone: FlowConfig = {
      ...DEMO_OWN_STATUSES,
      kinds: {
        ...DEMO_OWN_STATUSES.kinds,
        order: {
          ...DEMO_OWN_STATUSES.kinds.order,
          statuses: DEMO_OWN_STATUSES.kinds.order.statuses.map((one) =>
            one.key === 'on-the-way' ? { ...one, turn: '01ARZ3NDEKTSV4RRFFQ69G5FAV' } : one,
          ),
        },
      },
    };
    show(gone, { open: 'order/on-the-way', departments: DEPARTMENTS });
    expect(turnBox().value).toBe(words.flow.turnNone);
    expect(sentNow().kinds.order.statuses.find(({ key }) => key === 'on-the-way')?.turn).toBe(
      '01ARZ3NDEKTSV4RRFFQ69G5FAV',
    );
  });
});

describe('FlowEditor, a step’s colour', () => {
  const colourOf = (name: string) => edit.colourOf.replace('{{name}}', name);
  /** A step's picker, the trigger on its line (the `at`th of those named so). */
  const trigger = (name: string, at = 0) =>
    screen.getAllByRole('button', { name: colourOf(name) })[at];
  const swatches = (name: string) => within(screen.getByRole('group', { name: colourOf(name) }));
  const open = async (name: string, at = 0) => {
    await user.click(trigger(name, at));
    return screen.findByRole('group', { name: colourOf(name) });
  };
  /** Opens a step's picker and presses the swatch of `colour`. */
  const pick = async (name: string, colour: string, at = 0) => {
    await open(name, at);
    await user.click(swatches(name).getByRole('button', { name: new RegExp(`\\(${colour}\\)$`) }));
  };
  const own = (key = 'on-the-way') => sentNow().kinds.order.statuses.find((one) => one.key === key);

  it('status-colors#S3: puts a picker on the line of every step, of both kinds, each showing the colour that step is drawn in, its name and its code name', () => {
    show(DEMO_OWN_STATUSES);
    // one picker a step: the order's four steps and exit, the delivery's four
    expect(screen.getAllByRole('button', { name: /^Màu của / })).toHaveLength(9);
    // a step with none of its own reads its stage's colour; one the company coloured, its own
    expect(trigger('Chờ giao').textContent).toBe('Xanh dương' + 'info');
    expect(trigger('Đang giao', 0).textContent).toBe('Tím' + 'hue-3');
    expect(trigger(states.cancelled, 0).textContent).toBe('Đỏ' + 'danger');
    expect(trigger('Chờ giao').getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('group', { name: /^Màu của / })).toBeNull();
  });

  it('status-colors#S3: opens thirteen swatches, the step’s colour ringed and the others not, in the design’s order, each named by its colour and its code name', async () => {
    show(DEMO_OWN_STATUSES);
    await open('Đang giao', 0);
    expect(trigger('Đang giao', 0).getAttribute('aria-expanded')).toBe('true');
    expect(swatches('Đang giao')).toBeTruthy();
    const all = swatches('Đang giao').getAllByRole('button');
    expect(all).toHaveLength(13);
    expect(all.map((one) => one.getAttribute('aria-label'))).toEqual(
      [
        ['Xanh dương', 'info'],
        ['Xanh lá', 'success'],
        ['Hổ phách', 'warning'],
        ['Đỏ', 'danger'],
        ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [
          flowTone(`hue-${n}` as FlowColour)!.label.vi,
          `hue-${n}`,
        ]),
      ].map(([label, code]) => `${label} (${code})`),
    );
    expect(all.filter((one) => one.getAttribute('aria-pressed') === 'true')).toHaveLength(1);
    expect(
      swatches('Đang giao')
        .getByRole('button', { name: /\(hue-3\)$/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    // the picker is no free colour: no text box or colour field comes with it
    expect(swatches('Đang giao').queryByRole('textbox')).toBeNull();
  });

  it('status-colors#S3: the choice sets the step’s colour, sends it, closes the picker, and the path draws the step’s name as its badge in that colour', async () => {
    show(DEMO_OWN_STATUSES);
    expect(own('confirmed')).not.toHaveProperty('colour');
    await pick('Chờ giao', 'hue-4');
    expect(own('confirmed')).toMatchObject({ colour: 'hue-4' });
    expect(screen.queryByRole('group', { name: colourOf('Chờ giao') })).toBeNull();
    expect(trigger('Chờ giao').textContent).toBe('Hồng' + 'hue-4');
    const list = screen.getByRole('list', { name: words.flow.kind.order });
    const badge = within(list)
      .getAllByText('Chờ giao')
      .map((one) => one.closest('[data-status]'))
      .find((one) => one !== null);
    expect(badge?.getAttribute('style')).toContain(`--badge-bg: ${flowTone('hue-4')!.tint}`);
  });

  it('status-colors#S3: the button the step is pressed with, drawn on its line, takes the step’s colour at once', async () => {
    show(DEMO_OWN_STATUSES);
    const preview = () =>
      stepsOfOrder()
        .find((one) => one.querySelector('[data-status]')?.textContent === 'Đang giao')!
        .querySelector('[data-colour]');
    expect(preview()?.getAttribute('data-colour')).toBe('hue-3');
    await pick('Đang giao', 'hue-7');
    expect(preview()?.getAttribute('data-colour')).toBe('hue-7');
    expect(preview()?.textContent).toBe('Bắt đầu giao');
    expect(own()).toMatchObject({ colour: 'hue-7' });
  });

  it('status-colors#S5: a stage’s own step given a colour is listed with credo’s word, and a finished one may have one too', async () => {
    show(BARE_FLOW);
    await pick(states.fulfilled, 'info');
    expect(own('fulfilled')).toEqual({
      key: 'fulfilled',
      stage: 'fulfilled',
      word: { vi: states.fulfilled, en: DICTIONARIES.en.orders.state.fulfilled },
      colour: 'info',
    });
  });

  it('status-colors#S4: a department given as a step’s turn gives it the department’s hue, and a colour picked by hand stays', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/confirmed', departments: DEPARTMENTS });
    const turn = () => screen.getByRole<HTMLInputElement>('combobox', { name: words.flow.turn });
    await choose(user, turn(), DEPARTMENTS[1].name);
    expect(own('confirmed')).toMatchObject({ colour: `hue-${DEPARTMENTS[1].colourSlot}` });
    await pick('Chờ giao', 'danger');
    await choose(user, turn(), DEPARTMENTS[2].name);
    expect(own('confirmed')).toMatchObject({ turn: DEPARTMENTS[2].id, colour: 'danger' });
  });

  it('status-colors#S4: a turn given to a step whose old department is gone reads that step as having no hue of its department, and gives the new one', async () => {
    const gone: FlowConfig = {
      ...DEMO_OWN_STATUSES,
      kinds: {
        ...DEMO_OWN_STATUSES.kinds,
        order: {
          ...DEMO_OWN_STATUSES.kinds.order,
          statuses: DEMO_OWN_STATUSES.kinds.order.statuses.map(({ colour: _hue, ...one }) =>
            one.key === 'on-the-way' ? { ...one, turn: '01ARZ3NDEKTSV4RRFFQ69G5FAV' } : one,
          ),
        },
      },
    };
    show(gone, { open: 'order/on-the-way', departments: DEPARTMENTS });
    const turn = screen.getByRole<HTMLInputElement>('combobox', { name: words.flow.turn });
    await choose(user, turn, DEPARTMENTS[0].name);
    expect(own()).toMatchObject({
      turn: DEPARTMENTS[0].id,
      colour: `hue-${DEPARTMENTS[0].colourSlot}`,
    });
  });

  it('status-colors#S3: no colour is chosen from the step’s open panel: it holds no colour box and none for the button', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/on-the-way' });
    await screen.findByRole('group', { name: pencilName('Đang giao') });
    expect(panel('Đang giao').queryByRole('combobox', { name: /Màu/ })).toBeNull();
    expect(screen.queryByRole('combobox', { name: /Màu/ })).toBeNull();
  });
});

describe('FlowEditor, a step’s button name', () => {
  const box = (label: string) => screen.queryByRole<HTMLInputElement>('textbox', { name: label });
  const own = (key: string, kind: 'order' | 'request' = 'order') =>
    sentNow().kinds[kind].statuses.find((one) => one.key === key);

  it('status-colors#S13: offers the button’s name at every step a press lands on, and at no other', () => {
    // credo's presses land on the confirmed, the draft (the way back) and the cancelled order, the delivered and the cancelled delivery
    for (const open of [
      'order/confirmed',
      'order/draft',
      'order/cancelled',
      'request/delivered',
      'request/cancelled',
    ]) {
      show(BARE_FLOW, { open });
      expect(box(edit.actVi), open).not.toBeNull();
      expect(box(edit.actEn), open).not.toBeNull();
      cleanup();
    }
    // no press lands on a first step of the delivery, and no way of the company leads there; the order's finish is a rule's, and a person's by the office's press, so it has one
    show(BARE_FLOW, { open: 'request/waiting' });
    expect(box(edit.actVi)).toBeNull();
    cleanup();
    show(BARE_FLOW, { open: 'order/fulfilled' });
    expect(box(edit.actVi)).not.toBeNull();
    cleanup();
    // a step some way of the company leads to has it, and the stage's own step a way leads back to too
    show(DEMO_OWN_STATUSES, { open: 'request/waiting' });
    expect(box(edit.actVi)).not.toBeNull();
    cleanup();
    show(DEMO_OWN_STATUSES, { open: 'order/on-the-way' });
    expect(box(edit.actVi)).not.toBeNull();
  });

  it('status-colors#S13: one box where the company uses one language, “Tên nút”, and its name is what the step is sent with in both', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/on-the-way', languages: ['en'] });
    expect(box(edit.actVi)).toBeNull();
    expect(box(edit.act)?.value).toBe('Start delivery');
    await user.clear(box(edit.act)!);
    await user.type(box(edit.act)!, 'Go');
    expect(own('on-the-way')?.act).toEqual({ vi: 'Go', en: 'Go' });
    await user.clear(box(edit.act)!);
    expect(own('on-the-way')).not.toHaveProperty('act');
    expect(own('on-the-way')).toBeDefined();
  });

  it('status-colors#S13: one Vietnamese box where the company uses Vietnamese alone, and the path says an act typed only in the other language', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/on-the-way', languages: VI_ONLY });
    await user.clear(box(edit.act)!);
    await user.type(box(edit.act)!, 'Đi');
    expect(own('on-the-way')?.act).toEqual({ vi: 'Đi', en: 'Đi' });
    cleanup();
    // an act typed in English alone is said in the path by that, in the Vietnamese page
    show(DEMO_OWN_STATUSES, { open: 'order/on-the-way' });
    await user.clear(box(edit.actVi)!);
    expect(
      within(screen.getByRole('list', { name: words.flow.kind.order })).getByText(
        words.flow.path.press.replace('{{button}}', 'Start delivery'),
      ),
    ).toBeTruthy();
  });

  it('status-colors#S13: two boxes for two languages, each language its own, the one left empty taking the other’s when sent', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/on-the-way' });
    expect(box(edit.actVi)?.value).toBe('Bắt đầu giao');
    expect(box(edit.actEn)?.value).toBe('Start delivery');
    await user.clear(box(edit.actEn)!);
    expect(own('on-the-way')?.act).toEqual({ vi: 'Bắt đầu giao', en: 'Bắt đầu giao' });
    await user.type(box(edit.actEn)!, 'Set off');
    expect(own('on-the-way')?.act).toEqual({ vi: 'Bắt đầu giao', en: 'Set off' });
  });

  it('status-colors#S13: the box says what the button says while it is empty: credo’s words, or “Chuyển sang” and the step', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/confirmed' });
    expect(box(edit.actVi)?.placeholder).toBe(words.flow.button.order.confirm);
    expect(box(edit.actEn)?.placeholder).toBe(DICTIONARIES.en.flow.button.order.confirm);
    cleanup();
    show(DEMO_WAREHOUSE, { open: 'order/confirmed' });
    expect(box(edit.actVi)?.placeholder).toBe(words.orders.confirmAlone);
    cleanup();
    show(DEMO_OWN_STATUSES, { open: 'request/waiting' });
    expect(box(edit.actVi)?.placeholder).toBe(
      words.orders.nextTo.replace('{{status}}', 'Chờ lấy hàng'),
    );
    expect(box(edit.actEn)?.placeholder).toBe(
      DICTIONARIES.en.orders.nextTo.replace('{{status}}', 'To pick up'),
    );
    cleanup();
    // a step the company has not named yet reads by the name the page gives it
    show(BARE_FLOW, { open: 'request/waiting' });
    expect(box(edit.actVi)).toBeNull();
    cleanup();
    show(DEMO_OWN_STATUSES);
    await plusAfter('Chờ giao');
    expect(box(edit.actVi)?.placeholder).toBe(
      words.orders.nextTo.replace('{{status}}', edit.newStatus),
    );
  });

  it('office-act#1: the order’s finish step draws the button-name box, saying the office’s word as its placeholder, and what is typed there is the act of that step; a company’s other kinds and steps are as before', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/fulfilled' });
    expect(box(edit.actVi)?.placeholder).toBe(words.orders.outsideDone);
    expect(box(edit.actEn)?.placeholder).toBe(DICTIONARIES.en.orders.outsideDone);
    await user.type(box(edit.actVi)!, 'Đã giao tay');
    expect(own('fulfilled')).toMatchObject({
      key: 'fulfilled',
      stage: 'fulfilled',
      act: { vi: 'Đã giao tay' },
    });
    await user.clear(box(edit.actVi)!);
    expect(own('fulfilled')).not.toHaveProperty('act');
    cleanup();
    // a step no press lands on asks for none
    show(BARE_FLOW, { open: 'request/waiting' });
    expect(box(edit.actVi)).toBeNull();
  });

  it('office-act#2: a name the order’s finish step takes from another button is refused under its box', async () => {
    show(DEMO_PREPARED_OWN(), { open: 'order/fulfilled' });
    await user.type(box(edit.actVi)!, 'soạn hàng');
    expect(screen.getByText(edit.actTwice.replace('{{name}}', 'soạn hàng'))).toBeTruthy();
  });

  it('status-colors#S5: a stage’s own step given a button name is listed with credo’s word, and unlisted again once it is emptied', async () => {
    show(BARE_FLOW, { open: 'order/cancelled' });
    await user.type(box(edit.actVi)!, 'Bỏ đơn');
    expect(own('cancelled')).toEqual({
      key: 'cancelled',
      stage: 'cancelled',
      word: { vi: states.cancelled, en: DICTIONARIES.en.orders.state.cancelled },
      act: { vi: 'Bỏ đơn', en: 'Bỏ đơn' },
    });
    await user.clear(box(edit.actVi)!);
    expect(own('cancelled')).toBeUndefined();
  });

  it('status-colors#S9: says under the box that a button name is used for two steps, refuses it the same in the shown languages, and takes it back once it is changed', async () => {
    show(DEMO_PREPARED_OWN(), { open: 'order/on-the-way' });
    expect(screen.queryByText(edit.actTwice.replace('{{name}}', 'Soạn hàng'))).toBeNull();
    await user.clear(box(edit.actVi)!);
    await user.type(box(edit.actVi)!, 'soạn hàng');
    expect(screen.getByText(edit.actTwice.replace('{{name}}', 'soạn hàng'))).toBeTruthy();
    await user.type(box(edit.actVi)!, ' xong');
    expect(screen.queryByText(edit.actTwice.replace('{{name}}', 'soạn hàng xong'))).toBeNull();
  });

  it('status-colors#S9: credo’s words count as shown: a step named “Giao đơn này” is refused while the confirm keeps those words', async () => {
    show(DEMO_OWN_STATUSES, { open: 'order/on-the-way' });
    await user.clear(box(edit.actVi)!);
    await user.type(box(edit.actVi)!, words.flow.button.order.confirm);
    expect(
      screen.getByText(edit.actTwice.replace('{{name}}', words.flow.button.order.confirm)),
    ).toBeTruthy();
  });
});

/** The demo company's order with two steps of its own, the first already naming “Soạn hàng”. */
function DEMO_PREPARED_OWN(): FlowConfig {
  return {
    ...DEMO_OWN_STATUSES,
    kinds: {
      ...DEMO_OWN_STATUSES.kinds,
      order: {
        ...DEMO_OWN_STATUSES.kinds.order,
        statuses: [
          {
            key: 'prepared',
            stage: 'confirmed',
            word: { vi: 'Đã soạn', en: 'Prepared' },
            act: { vi: 'Soạn hàng', en: 'Prepare' },
          },
          ...DEMO_OWN_STATUSES.kinds.order.statuses,
        ],
        moves: [
          ...DEMO_OWN_STATUSES.kinds.order.moves,
          ['confirmed', 'prepared'],
          ['prepared', 'confirmed'],
          ['prepared', 'on-the-way'],
          ['on-the-way', 'prepared'],
        ],
        goods: { ...DEMO_OWN_STATUSES.kinds.order.goods, prepared: 'held' },
      },
    },
  };
}
