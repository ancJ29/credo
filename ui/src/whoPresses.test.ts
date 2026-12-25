import { BARE_FLOW, DEFAULT_FLOW, type FlowConfig } from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { demoKindOf } from '@credo/shared/demo-kinds';
import { describe, expect, it } from 'vitest';
import type { FlowStep } from './flowView';
import i18next from 'i18next';
import { DICTIONARIES } from './i18n';
import { blocked, pressPeople, pressWords, stepAsk, stepsOfPerson, whoCounted } from './whoPresses';

const step = (over: Partial<FlowStep> = {}): FlowStep => ({
  key: 'x',
  pressed: false,
  ...over,
});
const flow = (order: object = {}): FlowConfig => ({
  ...DEFAULT_FLOW,
  kinds: { ...DEFAULT_FLOW.kinds, order: { statuses: [], moves: [], ...order } },
});

describe('which list a step shows', () => {
  it('none for a step nobody presses and no rule reaches; the list of its move for one a way leads to', () => {
    expect(stepAsk(DEFAULT_FLOW, 'order', step())).toBeNull();
    expect(stepAsk(DEFAULT_FLOW, 'request', step())).toBeNull();
    expect(stepAsk(DEFAULT_FLOW, 'order', step({ pressed: true }))).toEqual({
      key: 'order/x',
      press: { press: 'move', kind: 'order', to: 'x' },
    });
    expect(stepAsk(DEFAULT_FLOW, 'request', step({ pressed: true }))).toEqual({
      key: 'request/x',
      press: { press: 'move', kind: 'request', to: 'x' },
      driver: true,
    });
    expect(stepAsk(flow({ carrierSent: 'x' }), 'order', step())).toMatchObject({ key: 'order/x' });
  });

  it('the give’s on the given step, so none on the note’s first; the office’s at the note’s “delivered”', () => {
    const given = flow({ given: 'x' });
    expect(stepAsk(given, 'order', step())).toEqual({
      key: 'request/waiting',
      press: { press: 'send' },
    });
    expect(stepAsk(given, 'request', step({ key: 'waiting' }))).toBeNull();
    expect(stepAsk(given, 'request', step({ key: 'delivered' }))).toMatchObject({
      key: 'request/delivered',
      driver: true,
    });
    expect(stepAsk(DEFAULT_FLOW, 'request', step({ key: 'delivered' }))).toMatchObject({
      key: 'request/delivered',
      press: { press: 'delivered' },
    });
  });

  it('says each press by its button: the company’s own word, else credo’s', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({ lng: 'en', resources: { en: { translation: DICTIONARIES.en } } });
    const context = { t: i18n.t, language: 'en' as const, name: 'Packed' };
    const own = flow({
      given: 'g',
      statuses: [
        {
          key: 'g',
          stage: 'confirmed',
          word: { vi: 'G', en: 'G' },
          act: { vi: 'Đưa', en: 'Hand over' },
        },
      ],
    });
    const say = (config: FlowConfig, press: Parameters<typeof pressWords>[3], key = 'x') =>
      pressWords(config, 'order', step({ key }), press, context);

    expect(say(own, { press: 'send' })).toBe('Hand over');
    expect(say(DEFAULT_FLOW, { press: 'send' })).toBe(DICTIONARIES.en.orders.confirm);
    expect(say(flow(), { press: 'confirm' })).toBe(DICTIONARIES.en.orders.confirmAlone);
    expect(say(DEFAULT_FLOW, { press: 'reopen' })).toBe(DICTIONARIES.en.flow.button.order.reopen);
    expect(say(DEFAULT_FLOW, { press: 'cancel' })).toBe(DICTIONARIES.en.flow.button.order.cancel);
    expect(say(DEFAULT_FLOW, { press: 'cancelNote' })).toBe(
      DICTIONARIES.en.flow.button.request.cancel,
    );
    expect(say(DEFAULT_FLOW, { press: 'delivered' })).toBe(
      DICTIONARIES.en.flow.button.request.deliver,
    );
    expect(say(DEFAULT_FLOW, { press: 'outsideDone' })).toBe(DICTIONARIES.en.orders.outsideDone);
    expect(say(DEFAULT_FLOW, { press: 'move', kind: 'order', to: 'x' })).toContain('Packed');
  });
});

describe('the steps that name a person', () => {
  it('reads a company’s own path, a step nobody presses and one with no word of its own left as they are', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({ lng: 'en', resources: { en: { translation: DICTIONARIES.en } } });
    const person = { ...DEMO_EMPLOYEES[3], permissions: { 'orders.canView': true } };
    const named = { departments: [], people: [person.id], without: [] };
    const words = { t: i18n.t, language: 'en' as const, stateWord: (key: string) => key };
    const presses = { 'order/draft': named, 'request/waiting': named };
    const steps = (config: FlowConfig) =>
      stepsOfPerson(config, presses, person, DEMO_STAFF_SETUP, words);
    const given: FlowConfig = {
      ...BARE_FLOW,
      kinds: { ...BARE_FLOW.kinds, order: { statuses: [], moves: [], given: 'confirmed' } },
    };

    expect(steps(BARE_FLOW)).toEqual([
      DICTIONARIES.en.flow.button.order.reopen,
      DICTIONARIES.en.orders.confirm,
    ]);
    // the give's list stands on the given step, so none on the note's first
    expect(steps(given)).toEqual([
      DICTIONARIES.en.flow.button.order.reopen,
      DICTIONARIES.en.orders.confirm,
    ]);
  });

  it('leaves out of a person’s steps those of records they cannot see, named though they are', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({ lng: 'en', resources: { en: { translation: DICTIONARIES.en } } });
    const words = { t: i18n.t, language: 'en' as const, stateWord: (key: string) => key };
    const person = DEMO_EMPLOYEES[0];
    const named = { departments: [], people: [person.id], without: [] };
    const steps = (seen: boolean) =>
      stepsOfPerson(
        BARE_FLOW,
        { 'order/draft': named },
        { ...person, permissions: { 'orders.canView': seen } },
        DEMO_STAFF_SETUP,
        words,
      );

    expect(steps(true)).toEqual([DICTIONARIES.en.flow.button.order.reopen]);
    expect(steps(false)).toEqual([]);
  });
});

describe('the console’s line of a step', () => {
  it('says who is left out only of a department it names', async () => {
    const i18n = i18next.createInstance();
    await i18n.init({ lng: 'en', resources: { en: { translation: DICTIONARIES.en } } });
    const units = [{ id: 'kho', name: 'Kho' }];
    const said = (departments: string[], people: number, without: number) =>
      whoCounted({ departments, people, without }, units, i18n.t, 'all').who;

    expect(said([], 2, 1)).toBe('2 people');
    expect(said(['kho'], 0, 1)).toContain('Kho, ');
    expect(said(['kho'], 0, 0)).toBe('Kho');
  });
});

describe('the order’s step "the goods left"', () => {
  it('shows no list of its own: the note’s step holds it', () => {
    const left = step({ key: 'left' });
    expect(stepAsk(flow({ carrierSent: 'left' }), 'order', left)).toBeNull();
  });
});

describe('who a list names that cannot press, on the sportswear shop', () => {
  const { staff: shop } = demoKindOf('sportswear')!;
  const departments = shop.departments.map((department, at) => ({ id: `d${at}`, ...department }));
  const [, , drivers] = departments;
  const setup = { ...DEMO_STAFF_SETUP, base: shop.base, departments, positions: [] };
  const staff = {
    setup,
    people: shop.people.map((one, at) => ({
      employee: {
        id: `p${at}`,
        name: one.name,
        permissions: {},
        archived: false,
        owner: false,
        department: departments.find(({ name }) => name === one.department),
      },
    })),
  } as unknown as Parameters<typeof blocked>[1];
  const list = { departments: [drivers.id], people: [], without: [] };
  const left = { press: 'move', kind: 'request', to: 'left' } as const;

  it('names none of its drivers at the step the note’s driver presses, and all of them at another', () => {
    expect(blocked(list, staff, left, true)).toEqual([]);
    expect(
      pressPeople(staff, 'deliveries.canView', true)
        .filter(({ department }) => department === drivers.id)
        .every(({ sees }) => sees),
    ).toBe(true);
    expect(blocked(list, staff, left)).toHaveLength(3);
  });
});
