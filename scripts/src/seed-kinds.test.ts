import { ALL_SHOWN, baseSetup, PERMISSIONS, SETTING_GROUP, startingConfig } from '@credo/shared';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { describe, expect, it } from 'vitest';
import { app, emptySetup, run, unit } from './seed-support';

const [DEMO, CLOTH] = DEMO_KINDS;
const EVERY_RIGHT = Object.fromEntries(PERMISSIONS.map((right) => [right, true]));
/** A company made before 2026-12-23: no department, every right ticked in the common layer. */
const madeBefore = () => app({ setup: { ...emptySetup(), base: EVERY_RIGHT }, version: 'v1' });
/** A company as the console makes it: the layer of `baseSetup`, recording payments and seeing personal items off. */
const made = () => app({ setup: { ...emptySetup(), base: baseSetup().base }, version: 'v1' });
const KIND = ['--kind', 'cloth'];

describe('seed: the settings area', () => {
  const AREAS = [...KIND, '--areas', 'settings'];

  it('sets the prices and the colour where the company chose neither, and says each', async () => {
    const state = app();
    const { status, out, err } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    expect(state.config).toMatchObject({ prices: false, colour: '#484dae', name: 'Acme' });
    expect(out.slice(1)).toEqual([
      'settings: set prices not required',
      'settings: set the colour #484dae',
    ]);
    expect(state.calls).toEqual([
      'POST /api/auth/sign-in',
      'GET /api/config',
      'GET /api/config',
      'PUT /api/config',
      'POST /api/auth/sign-out',
    ]);
  });

  it('where credo hides the colour from the company its save is refused: one line, and the prices are saved without it', async () => {
    const state = app({
      refuse: { 'PUT /api/config': { status: 403, body: { error: 'Forbidden' }, at: 1 } },
    });
    const { status, out, err } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    expect(state.config).toMatchObject({ prices: false, colour: startingConfig('Acme').colour });
    expect(out.slice(1)).toEqual([
      'settings: the colour left as credo hides it (the company may not change its colour)',
      'settings: set prices not required',
    ]);
    // only the colour to set: nothing else is saved, and the run goes on
    const only = app({
      config: { ...startingConfig('Acme'), prices: false },
      refuse: { 'PUT /api/config': { status: 403, body: { error: 'Forbidden' } } },
    });
    const next = await run(only, {}, AREAS);
    expect(next.status).toBe(0);
    expect(next.out.slice(1)).toEqual([
      'settings: the colour left as credo hides it (the company may not change its colour)',
    ]);
    expect(only.calls.filter((call) => call === 'PUT /api/config')).toHaveLength(1);
    // a refusal of a save that holds no colour is not this one's
    const other = app({
      config: { ...startingConfig('Acme'), colour: '#aa0000' },
      refuse: { 'PUT /api/config': { status: 403, body: { error: 'Forbidden' } } },
    });
    expect((await run(other, {}, AREAS)).status).toBe(1);
  });

  it('a second run sets nothing, and a choice of the company stays with one line each', async () => {
    const state = app();
    await run(state, {}, AREAS);
    const again = await run(state, {}, AREAS);
    expect(again.out.at(-1)).toBe('settings: nothing to set');
    expect(state.calls.filter((call) => call === 'PUT /api/config')).toHaveLength(1);

    // the company chose to require prices and its own colour: both stay
    const chose = app({ config: { ...startingConfig('Acme'), prices: true, colour: '#aa0000' } });
    const kept = await run(chose, {}, AREAS);
    expect(kept.out.slice(1)).toEqual([
      'settings: prices left as the company chose them (required)',
      'settings: the colour left as the company chose it (#aa0000)',
      'settings: nothing to set',
    ]);
    expect(chose.calls).not.toContain('PUT /api/config');

    // the same as the kind's, in other letters: nothing to say
    const same = app({ config: { ...startingConfig('Acme'), prices: false, colour: '#484DAE' } });
    expect((await run(same, {}, AREAS)).out.slice(1)).toEqual(['settings: nothing to set']);
  });

  it('the demo’s colour is credo’s own, so only its prices are set, and a colour the company chose is left', async () => {
    const state = app();
    const { out } = await run(state, {}, ['--kind', 'demo', '--areas', 'settings']);
    expect(out.slice(1)).toEqual(['settings: set prices required']);
    expect(state.config.colour).toBe(startingConfig('Acme').colour);
    const off = app({ config: { ...startingConfig('Acme'), prices: false } });
    expect((await run(off, {}, ['--kind', 'demo', '--areas', 'settings'])).out).toContain(
      'settings: prices left as the company chose them (not required)',
    );
    const own = app({ config: { ...startingConfig('Acme'), colour: '#aa0000' } });
    expect((await run(own, {}, ['--kind', 'demo', '--areas', 'settings'])).out).toContain(
      'settings: the colour left as the company chose it (#aa0000)',
    );
  });

  it('lays a kind’s own fields of orders and delivery notes down where the company holds none, leaves a company’s own, and says so', async () => {
    const [sportswear] = DEMO_KINDS.filter((kind) => kind.documents !== undefined);
    const argv = ['--kind', sportswear.key, '--areas', 'settings'];
    const state = app();
    const { out } = await run(state, {}, argv);
    expect(out).toContain('orders: added the own field Kênh đặt hàng');
    expect(out).toContain('deliveries: added the own field Số kiện');
    expect(state.orderFields).toEqual(sportswear.documents!.orders);
    expect(state.deliveryFields).toEqual(sportswear.documents!.deliveries);
    expect((await run(state, {}, argv)).out.slice(1)).toEqual(['settings: nothing to set']);

    const theirs = [{ ...sportswear.documents!.deliveries![0], key: 'own' }];
    const own = app({ deliveryFields: theirs });
    expect((await run(own, {}, argv)).out).toContain(
      "deliveries: the company has its own fields; the kind's are not added",
    );
    expect(own.deliveryFields).toEqual(theirs);
    expect(own.orderFields).toEqual(sportswear.documents!.orders);
  });

  it('sets the lists of reasons a kind names where the company saved none, leaves its own, and says where its root may not', async () => {
    const reasoned = DEMO_KINDS.filter((kind) => kind.settings.failReasons !== undefined);
    expect(reasoned.length).toBeGreaterThan(0);
    for (const { key, settings } of reasoned) {
      const argv = ['--kind', key, '--areas', 'settings'];
      const state = app();
      const { out } = await run(state, {}, argv);
      expect(out).toContain('settings: set the reasons for a delivery not made');
      expect(out).toContain('settings: set the reasons for a cancelled order');
      expect(state.config).toMatchObject(settings);
      expect((await run(state, {}, argv)).out.slice(1)).toEqual(['settings: nothing to set']);

      // the company's own list stays, an emptied one too; the other is still set
      const own = app({ config: { ...startingConfig('Acme'), failReasons: [] } });
      expect((await run(own, {}, argv)).out).toContain(
        'settings: the reasons for a delivery not made left as the company wrote them',
      );
      expect(own.config).toMatchObject({
        failReasons: [],
        cancelReasons: settings.cancelReasons,
      });

      const closed = app({
        config: startingConfig('Acme'),
        shown: { ...ALL_SHOWN, orders: false },
      });
      expect((await run(closed, {}, argv)).out).toContain(
        "settings: the reasons for a cancelled order left as credo's: the root may not set them (tick the section in the console, then run again)",
      );
      expect(closed.config).not.toHaveProperty('cancelReasons');
      expect(closed.config.failReasons).toEqual(settings.failReasons);
    }
  });

  it('sets the shop’s place a kind names where the company has none, leaves its own, and says where its root may not', async () => {
    const placed = DEMO_KINDS.filter((kind) => kind.settings.shopPlace !== undefined);
    expect(placed.length).toBeGreaterThan(0);
    for (const { key, settings } of placed) {
      const argv = ['--kind', key, '--areas', 'settings'];
      const state = app();
      expect((await run(state, {}, argv)).out).toContain("settings: set the shop's place");
      expect(state.config.shopPlace).toEqual(settings.shopPlace);
      expect((await run(state, {}, argv)).out.slice(1)).toEqual(['settings: nothing to set']);

      const shopPlace = { address: '1 Lê Lợi', lat: 10, lng: 106 };
      const own = app({ config: { ...startingConfig('Acme'), shopPlace } });
      expect((await run(own, {}, argv)).out).toContain(
        "settings: the shop's place left as the company set it",
      );
      expect(own.config.shopPlace).toEqual(shopPlace);

      const closed = app({
        config: startingConfig('Acme'),
        shown: { ...ALL_SHOWN, deliveries: false },
      });
      expect((await run(closed, {}, argv)).out).toContain(
        "settings: the shop's place left unset: the root may not set it (tick the section in the console, then run again)",
      );
      expect(closed.config).not.toHaveProperty('shopPlace');
    }
  });

  it('sets the ready numbers a kind names where the company has none, leaves its own, and says where its root may not', async () => {
    const named = DEMO_KINDS.filter((kind) => kind.settings.quantityPicks !== undefined);
    expect(named.length).toBeGreaterThan(0);
    for (const { key, settings } of named) {
      const argv = ['--kind', key, '--areas', 'settings'];
      const state = app();
      expect((await run(state, {}, argv)).out).toContain(
        'settings: set the ready numbers of a quantity',
      );
      expect(state.config.quantityPicks).toEqual(settings.quantityPicks);
      expect((await run(state, {}, argv)).out.slice(1)).toEqual(['settings: nothing to set']);

      const own = app({ config: { ...startingConfig('Acme'), quantityPicks: [] } });
      expect((await run(own, {}, argv)).out).toContain(
        'settings: the ready numbers of a quantity left as the company chose them',
      );
      expect(own.config.quantityPicks).toEqual([]);

      const closed = app({
        config: startingConfig('Acme'),
        shown: { ...ALL_SHOWN, orders: false },
      });
      expect((await run(closed, {}, argv)).out).toContain(
        'settings: the ready numbers of a quantity left unset: the root may not set them (tick the section in the console, then run again)',
      );
      expect(closed.config).not.toHaveProperty('quantityPicks');
    }
  });

  it.each([
    ['changeDriver', 'changing a note’s driver'],
    ['owedLate', 'late orders with no driver'],
    ['repackOnCorrect', 'the first step again after a change of products'],
    ['usualPlaces', 'usual delivery addresses'],
    ['orderMemos', 'memos on orders'],
    ['deliverTomorrow', 'new orders set to deliver tomorrow'],
    ['orderAgain', 'a customer’s last order offered on a new one'],
    ['orderByMessage', 'orders with no products'],
    ['speakMessage', 'speaking what the customer sent'],
    ['rowGoods', 'pieces and products on the orders’ list'],
    ['changedMark', 'the mark on a changed note for its driver'],
    ['placeFromPhoto', 'a place from a delivery photo'],
  ] as const)(
    'turns on %s where a kind names it and the company never chose, leaves its choice, and says where its root may not',
    async (field, words) => {
      const named = DEMO_KINDS.filter((kind) => kind.settings[field] !== undefined);
      expect(named.length).toBeGreaterThan(0);
      for (const { key } of named) {
        const argv = ['--kind', key, '--areas', 'settings'];
        const state = app();
        expect((await run(state, {}, argv)).out).toContain(`settings: set ${words}`);
        expect(state.config[field]).toBe(true);

        const own = app({ config: { ...startingConfig('Acme'), [field]: false } });
        expect((await run(own, {}, argv)).out).toContain(
          `settings: ${words} left as the company chose it`,
        );
        expect(own.config[field]).toBe(false);

        const closed = app({
          config: startingConfig('Acme'),
          shown: { ...ALL_SHOWN, [SETTING_GROUP[field]!]: false },
        });
        expect((await run(closed, {}, argv)).out).toContain(
          `settings: ${words} left off: the root may not set it (tick the section in the console, then run again)`,
        );
        expect(closed.config).not.toHaveProperty(field);
      }
    },
  );

  it('sets the customer’s link where a kind names it, though no kind does yet', async () => {
    expect(DEMO_KINDS.filter((kind) => kind.settings.customerTracking !== undefined)).toEqual([]);
    DEMO.settings.customerTracking = { on: true };
    try {
      const state = app();
      expect((await run(state, {}, ['--kind', DEMO.key, '--areas', 'settings'])).out).toContain(
        'settings: set the customer’s link to an order',
      );
      expect(state.config.customerTracking).toEqual({ on: true });
    } finally {
      delete DEMO.settings.customerTracking;
    }
  });

  it('turns on the paper slip where a kind names it and the company never chose, leaves its choice, and says where its root may not', async () => {
    const printing = DEMO_KINDS.filter((kind) => kind.settings.deliverySlip !== undefined);
    expect(printing.length).toBeGreaterThan(0);
    for (const { key, settings } of printing) {
      const argv = ['--kind', key, '--areas', 'settings'];
      const state = app();
      expect((await run(state, {}, argv)).out).toContain('settings: set the paper slip');
      expect(state.config.deliverySlip).toEqual(settings.deliverySlip);
      expect((await run(state, {}, argv)).out.slice(1)).toEqual(['settings: nothing to set']);

      const own = app({ config: { ...startingConfig('Acme'), deliverySlip: { on: false } } });
      expect((await run(own, {}, argv)).out).toContain(
        'settings: the paper slip left as the company chose it',
      );
      expect(own.config.deliverySlip).toEqual({ on: false });

      const closed = app({
        config: startingConfig('Acme'),
        shown: { ...ALL_SHOWN, deliveries: false },
      });
      expect((await run(closed, {}, argv)).out).toContain(
        'settings: the paper slip left off: the root may not set it (tick the section in the console, then run again)',
      );
      expect(closed.config).not.toHaveProperty('deliverySlip');
    }
  });

  it('turns on speaking in place of typing where a kind names it and the company never chose, leaves its choice, and says where its root may not', async () => {
    const speaking = DEMO_KINDS.filter((kind) => kind.settings.speakToType !== undefined);
    expect(speaking.length).toBeGreaterThan(0);
    for (const { key } of speaking) {
      const argv = ['--kind', key, '--areas', 'settings'];
      const state = app();
      expect((await run(state, {}, argv)).out).toContain(
        'settings: set speaking in place of typing',
      );
      expect(state.config.speakToType).toBe(true);
      expect((await run(state, {}, argv)).out.slice(1)).toEqual(['settings: nothing to set']);

      const own = app({ config: { ...startingConfig('Acme'), speakToType: false } });
      expect((await run(own, {}, argv)).out).toContain(
        'settings: speaking in place of typing left as the company chose it',
      );
      expect(own.config.speakToType).toBe(false);

      const closed = app({
        config: startingConfig('Acme'),
        shown: { ...ALL_SHOWN, deliveries: false },
      });
      expect((await run(closed, {}, argv)).out).toContain(
        'settings: speaking in place of typing left off: the root may not set it (tick the section in the console, then run again)',
      );
      expect(closed.config).not.toHaveProperty('speakToType');
    }
  });

  it('--check says what it would set and writes nothing', async () => {
    const state = app();
    const { status, out } = await run(state, {}, [...AREAS, '--check']);
    expect(status).toBe(0);
    expect(out.slice(1, 3)).toEqual([
      'would set prices not required',
      'would set the colour #484dae',
    ]);
    expect(state.calls).toEqual([
      'POST /api/auth/sign-in',
      'GET /api/config',
      'GET /api/config',
      'POST /api/auth/sign-out',
    ]);
    expect(state.config).toEqual(startingConfig('Acme'));
  });

  it('a refused save stops the run, an unreadable answer is a refusal, and the next area’s refusal says how many were set', async () => {
    const refused = app({
      refuse: { 'PUT /api/config': { status: 403, body: { error: 'Forbidden' } } },
    });
    const a = await run(refused, {}, AREAS);
    expect(a.status).toBe(1);
    expect(a.err).toEqual(['PUT /api/config was refused with 403: Forbidden']);
    const unread = app({ refuse: { 'GET /api/config': { status: 200, body: {} } } });
    expect((await run(unread, {}, AREAS)).err).toEqual([
      "the app's answer for the settings could not be read",
    ]);
    const unsaved = app({ refuse: { 'PUT /api/config': { status: 200, body: {} } } });
    expect((await run(unsaved, {}, AREAS)).err).toEqual([
      "the app's answer for the saved settings could not be read",
    ]);
    const later = app({
      refuse: { 'GET /api/staff-setup': { status: 403, body: { error: 'Forbidden' } } },
    });
    const b = await run(later, {}, [...KIND, '--areas', 'settings,staff']);
    expect(b.err).toEqual([
      'GET /api/staff-setup was refused with 403: Forbidden',
      'stopped after adding 2 settings',
    ]);
  });
});

describe('seed: the common rights (Quyền chung)', () => {
  const AREAS = [...KIND, '--areas', 'staff'];

  it('are set to the kind’s where they are a new company’s, and a person given the driver’s department holds one right', async () => {
    const state = made();
    const { status, out } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(out).toContain(
      'setup: the common rights (Quyền chung) set to the kind’s (they were as a new company starts)',
    );
    expect(state.setup.base).toEqual({ 'prices.canView': false });
    expect(state.setup.departments.map((one) => one.name)).toEqual(['Nhân viên', 'Giao hàng']);
    expect(state.employees.map((one) => [one.code, one.department?.name])).toEqual(
      CLOTH.staff.people.map((one) => [one.code, one.department]),
    );
    expect(out.at(-1)).toBe('people: 5 added, 0 already there');
    expect(out.filter((line) => line.startsWith('left out'))).toEqual([]);
    // a second run says nothing of them
    const again = await run(state, {}, AREAS);
    expect(again.out).toContain('setup: nothing to add');
    expect(again.out.some((line) => line.includes('Quyền chung'))).toBe(false);
    expect(state.calls.filter((call) => call === 'PUT /api/staff-setup')).toHaveLength(1);
  });

  it('are set to the kind’s where every right is still ticked (a company made before)', async () => {
    const state = madeBefore();
    const { out } = await run(state, {}, AREAS);
    expect(out).toContain(
      'setup: the common rights (Quyền chung) set to the kind’s (they were as a new company starts)',
    );
    expect(state.setup.base).toEqual({ 'prices.canView': false });
  });

  it('are set where a new company’s layer was saved as its ticked rights alone', async () => {
    const {
      'payments.canEdit': _payment,
      'staff.canSeePersonal': _personal,
      'deliveries.canArrange': _arrange,
      ...saved
    } = EVERY_RIGHT;
    const state = app({ setup: { ...emptySetup(), base: saved }, version: 'v1' });
    await run(state, {}, AREAS);
    expect(state.setup.base).toEqual({ 'prices.canView': false });
  });

  it('are set where the company was made while only recording payments started off', async () => {
    // a layer stored before the right to arrange does not name it
    const {
      'payments.canEdit': _payment,
      'deliveries.canArrange': _arrange,
      ...saved
    } = EVERY_RIGHT;
    for (const base of [saved, { ...saved, 'payments.canEdit': false }]) {
      const state = app({ setup: { ...emptySetup(), base }, version: 'v1' });
      await run(state, {}, AREAS);
      expect(state.setup.base).toEqual({ 'prices.canView': false });
    }
  });

  it('--check says it would set them and writes nothing', async () => {
    const state = madeBefore();
    const { out } = await run(state, {}, [...AREAS, '--check']);
    expect(out).toContain('would set the common rights (Quyền chung) to the kind’s');
    expect(state.calls).not.toContain('PUT /api/staff-setup');
    expect(state.setup.base).toEqual(EVERY_RIGHT);
  });

  it('stay as the company has them where somebody changed them, one line, and where it holds none', async () => {
    const full = {
      departments: CLOTH.staff.departments.map(unit),
      positions: [],
      extra: {},
    };
    // the page stores a layer as its ticked rights alone: a few ticked, the rest absent
    const changed = app({
      setup: { ...full, base: { 'orders.canView': true } },
      version: 'v1',
    });
    const a = await run(changed, {}, AREAS);
    expect(a.out).toContain(
      'setup: the common rights (Quyền chung) were changed by the company; left as they are',
    );
    expect(a.out).toContain('setup: nothing to add');
    expect(changed.setup.base).toEqual({ 'orders.canView': true });
    expect(changed.calls).not.toContain('PUT /api/staff-setup');

    // a layer stored before the later rights existed lacks only them: it is the starting layer
    const { 'prices.canView': _price, 'payments.canEdit': _payment, ...older } = EVERY_RIGHT;
    const old = app({ setup: { ...full, base: older }, version: 'v1' });
    expect((await run(old, {}, AREAS)).out).toContain(
      'setup: the common rights (Quyền chung) set to the kind’s (they were as a new company starts)',
    );
    // a layer that lacks an older right is changed: left as it is
    const { 'orders.canView': _view, ...lacking } = EVERY_RIGHT;
    const lacks = app({ setup: { ...full, base: lacking }, version: 'v1' });
    expect((await run(lacks, {}, AREAS)).out).toContain(
      'setup: the common rights (Quyền chung) were changed by the company; left as they are',
    );
    expect(lacks.calls).not.toContain('PUT /api/staff-setup');
    // a layer with one right ticked false is changed too
    const off = app({
      setup: { ...full, base: { ...EVERY_RIGHT, 'orders.canView': false } },
      version: 'v1',
    });
    await run(off, {}, AREAS);
    expect(off.calls).not.toContain('PUT /api/staff-setup');
    // a layer that ticks nothing is not the starting one: it is the kind's own reading, nothing to say
    const emptied = app({ setup: { ...full, base: {} }, version: 'v1' });
    const none0 = await run(emptied, {}, AREAS);
    expect(none0.out.some((line) => line.includes('Quyền chung'))).toBe(false);
    expect(emptied.calls).not.toContain('PUT /api/staff-setup');

    const same = app({ setup: { ...full, base: CLOTH.staff.base }, version: 'v1' });
    expect((await run(same, {}, AREAS)).out.some((line) => line.includes('Quyền chung'))).toBe(
      false,
    );

    // a company that holds no common layer has nothing to set and nothing to say
    const none = app({ setup: { ...full }, version: 'v1' });
    expect((await run(none, {}, AREAS)).out.some((line) => line.includes('Quyền chung'))).toBe(
      false,
    );
  });

  it('a department a person changed keeps its rights, and the kind’s other department is added', async () => {
    const own = unit({ name: 'Nhân viên', permissions: { 'orders.canView': true }, extra: {} });
    const state = app({
      setup: { departments: [own], positions: [], base: EVERY_RIGHT, extra: {} },
      version: 'v1',
    });
    await run(state, {}, AREAS);
    expect(state.setup.departments.map((one) => one.name)).toEqual(['Nhân viên', 'Giao hàng']);
    expect(state.setup.departments[0].permissions).toEqual({ 'orders.canView': true });
    expect(state.setup.departments[0].id).toBe(own.id);
  });
});

describe('seed: the steps area', () => {
  const AREAS = [...KIND, '--areas', 'staff,flow'];

  it('gives the order and the note the kind’s steps and who presses them, by the ids of its departments, and a second run sets nothing', async () => {
    const state = made();
    const { status, out, err } = await run(state, {}, AREAS);
    expect(err).toEqual([]);
    expect(status).toBe(0);
    expect(out.slice(-2)).toEqual([
      'who presses: set on 3 steps',
      'steps: set 1 of the shop’s own',
    ]);
    const [shop] = state.setup.departments;
    const line = state.flow!;
    const sellers = { departments: [shop.id], people: [], without: [] };
    expect(state.presses).toEqual({
      'order/prepared': sellers,
      'request/waiting': sellers,
      'request/delivered': sellers,
    });
    expect(line.confirmed!.colour).toBe('hue-1');
    expect(line.delivered!.order).not.toHaveProperty('colour');
    expect(line.given!.order!.colour).toBe('hue-1');
    const before = state.calls.length;
    const again = await run(state, {}, AREAS);
    expect(again.out.at(-1)).toBe('steps: the company saved its own; left as they are');
    expect(state.calls.slice(before).filter((call) => call.startsWith('PUT'))).toEqual([]);
  });

  it('leaves who presses as the company saved it, said in one line, and still gives it the steps', async () => {
    const state = made();
    const own = { 'order/draft': { departments: [], people: [], without: [] } };
    state.presses = own;
    const { out } = await run(state, {}, AREAS);
    expect(out.slice(-2)).toEqual([
      'who presses: the company saved its own; left as it is',
      'steps: set 1 of the shop’s own',
    ]);
    expect(state.presses).toBe(own);
    expect(state.calls).not.toContain('PUT /api/flow-setup/presses');
  });

  it('matches a department by its name as the settings file does, trimmed', async () => {
    const state = app({
      setup: {
        departments: CLOTH.staff.departments.map((one) => ({
          ...unit(one),
          name: ` ${one.name} `,
        })),
        positions: [],
        extra: {},
      },
      version: 'v1',
    });
    const { status } = await run(state, {}, [...KIND, '--areas', 'flow']);
    expect(status).toBe(0);
    expect(state.presses!['order/prepared'].departments).toEqual([state.setup.departments[0].id]);
  });

  it('a step that names a department the company does not hold stops the run, writing nothing', async () => {
    const state = app();
    const { status, err } = await run(state, {}, [...KIND, '--areas', 'flow']);
    expect(status).toBe(1);
    expect(err).toEqual([
      'the steps name departments the company does not hold (Nhân viên, Giao hàng); add the staff first',
    ]);
    expect(state.flow).toBeNull();
    expect(state.calls).not.toContain('PUT /api/flow-setup');
  });

  it('--check says what it would set, reading no staff setup and writing nothing', async () => {
    const state = app();
    const { status, out } = await run(state, {}, [...KIND, '--areas', 'flow', '--check']);
    expect(status).toBe(0);
    expect(out).toContain('would set the steps: 1 of the shop’s own');
    expect(out).toContain('would set who presses 3 steps');
    expect(state.calls).toEqual([
      'POST /api/auth/sign-in',
      'GET /api/config',
      'GET /api/flow-setup',
      'POST /api/auth/sign-out',
    ]);
  });

  it('a kind with no steps of its own keeps credo’s, and calls nothing about them', async () => {
    const state = app();
    const { status, out } = await run(state, {}, ['--kind', 'demo', '--areas', 'flow']);
    expect(status).toBe(0);
    expect(out).toContain('steps: this kind keeps credo’s own steps');
    expect(state.calls.filter((call) => call.includes('flow'))).toEqual([]);
    expect(DEMO.flow).toBeNull();
  });

  it('a refused or unreadable answer is a refusal, and the count of a stop says how many steps were set', async () => {
    const unread = app({ refuse: { 'GET /api/flow-setup': { status: 200, body: {} } } });
    expect((await run(unread, {}, [...KIND, '--areas', 'flow'])).err).toEqual([
      "the app's answer for the steps could not be read",
    ]);
    const unsaved = made();
    unsaved.refuse['PUT /api/flow-setup'] = { status: 200, body: {} };
    expect((await run(unsaved, {}, AREAS)).err).toEqual([
      "the app's answer for the saved steps could not be read",
      'stopped after adding 5 people and 0 steps',
    ]);
    const refused = made();
    refused.refuse['PUT /api/flow-setup'] = { status: 403, body: { error: 'Forbidden' } };
    const stopped = await run(refused, {}, AREAS);
    expect(stopped.err).toEqual([
      'PUT /api/flow-setup was refused with 403: Forbidden',
      'stopped after adding 5 people and 0 steps',
    ]);
  });
});

describe('seed: the cloth shop, whole', () => {
  it('fills a company as the console makes it: settings, staff, customers, products and steps, each said, and a second run adds nothing', async () => {
    const state = made();
    const { status, out, err } = await run(state, {}, [
      ...KIND,
      '--areas',
      'settings,staff,customers,products,flow',
    ]);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    expect(state.config).toMatchObject({ prices: false, colour: '#484dae' });
    expect(state.employees).toHaveLength(5);
    expect(state.customers).toHaveLength(100);
    expect(state.customers.slice(0, 6).map((one) => one.code)).toEqual([
      'SHOP-MINH-THU',
      'SHOP-BAO-NGOC',
      'CH-THUY-DUONG',
      'SHOP-KIM-CHI',
      'SHOP-HONG-NHUNG',
      'SAP-TU-LIEN',
    ]);
    // 47 customers hold their nhà xe beside the shop's own address, the first four of them the first four customers
    const withNhaXe = state.customers.filter((one) => Array.isArray(one.extra['addresses']));
    expect(withNhaXe).toHaveLength(47);
    expect(withNhaXe.slice(0, 4).map((one) => one.name)).toEqual([
      'Shop Minh Thư',
      'Shop Bảo Ngọc',
      'Cửa hàng Thùy Dương',
      'Shop Kim Chi',
    ]);
    expect(state.customerFields.map((field) => field.key)).toEqual(['province', 'channel']);
    expect(state.productFields.map((field) => field.key)).toEqual(['size', 'colour']);
    expect(state.products).toHaveLength(50);
    expect(state.products.every((one) => one.price === undefined && !one.stocked)).toBe(true);
    expect(state.products[0].extra).toEqual({
      size: ['S', 'M', 'L', 'XL', '2XL'],
      colour: ['Trắng', 'Đen', 'Xám'],
    });
    expect(out.at(-1)).toBe('steps: set 1 of the shop’s own');
    // the password is in no line (the helper checks), and nothing of another company is named
    const again = await run(state, {}, [
      ...KIND,
      '--areas',
      'settings,staff,customers,products,flow',
    ]);
    expect(again.out.filter((line) => /^(settings|setup|steps): /.test(line))).toEqual([
      'settings: nothing to set',
      'setup: nothing to add',
      'steps: the company saved its own; left as they are',
    ]);
    expect(again.out).toContain('nothing to add: all 5 people are there');
    expect(again.out).toContain('nothing to add: all 100 customers are there');
    expect(again.out).toContain('nothing to add: all 50 products are there');
    expect(state.calls.filter((call) => call === 'PUT /api/config')).toHaveLength(1);
    expect(state.calls.filter((call) => call === 'POST /api/employees')).toHaveLength(5);
  });

  it('--check on a made company writes nothing, and its lines are those the real run then does', async () => {
    const checked = made();
    const all = [...KIND, '--areas', 'settings,staff,customers,products,flow'];
    const a = await run(checked, {}, [...all, '--check']);
    expect(a.status).toBe(0);
    expect(
      checked.calls.filter((call) =>
        /^(PUT|DELETE)|POST \/api\/(employees|customers|products)/.test(call),
      ),
    ).toEqual([]);
    expect(a.out.at(-1)).toBe('check: nothing was added');
    expect(a.out).toContain('would add NV-002 Lê Thị Mỹ Duyên');
    expect(a.out).toContain('would add SHOP-MINH-THU Shop Minh Thư');
    expect(a.out).toContain('would add DO-BO-MAC-NHA Đồ bộ mặc nhà');
  });
});

describe('seed: the flower shop, whole', () => {
  it('fills a company with prices on, four people, five customers, priced products and four steps, and a second run adds nothing', async () => {
    const state = made();
    const all = ['--kind', 'flowers', '--areas', 'settings,staff,customers,products,flow'];
    const { status, out, err } = await run(state, {}, all);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    expect(state.config).toMatchObject({ prices: true, colour: '#863b70' });
    expect(state.employees).toHaveLength(4);
    expect(state.customers).toHaveLength(5);
    expect(state.customerFields.map((field) => field.key)).toEqual(['channel']);
    expect(state.productFields.map((field) => field.key)).toEqual(['size']);
    expect(state.products.map((one) => one.price)).toEqual([
      450_000, 850_000, 650_000, 1_800_000, 550_000, 1_200_000, 30_000,
    ]);
    expect(out.at(-1)).toBe('steps: set 1 of the shop’s own');
    const again = await run(state, {}, all);
    expect(again.out).toContain('nothing to add: all 4 people are there');
    expect(again.out).toContain('nothing to add: all 7 products are there');
  });
});

describe('seed: the hardware shop, whole', () => {
  it('fills a company with four departments, eleven people, ten stocked products with their first goods received and steps with who presses them, and a second run adds and records nothing', async () => {
    const state = made();
    const all = ['--kind', 'hardware', '--areas', 'settings,staff,customers,products,stock,flow'];
    const { status, out, err } = await run(state, {}, all);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    expect(state.config).toMatchObject({ prices: true, colour: '#854a00' });
    expect(state.setup.departments.map((one) => one.name)).toEqual([
      'Kinh doanh',
      'Kế toán',
      'Kho',
      'Giao hàng',
    ]);
    expect(state.setup.positions.map((one) => one.name)).toEqual(['Quản lý', 'Nhân viên']);
    expect(state.employees).toHaveLength(11);
    expect(state.employees.find((one) => one.code === 'NV-007')).toMatchObject({
      department: { name: 'Kho' },
      position: { name: 'Quản lý' },
    });
    expect(state.customers).toHaveLength(6);
    expect(state.stock).toHaveLength(10);
    const line = state.flow!;
    const [kinhDoanh, , kho] = state.setup.departments;
    expect(state.presses).toEqual({
      'order/prepared': { departments: [kho.id], people: [], without: [] },
      'request/waiting': { departments: [kinhDoanh.id], people: [], without: [] },
    });
    expect(line.stock).toEqual({ hold: 'confirmed', out: 'left' });
    expect(out.at(-1)).toBe('steps: set 1 of the shop’s own');
    const before = state.calls.length;
    const again = await run(state, {}, all);
    expect(again.out).toContain('nothing to add: all 11 people are there');
    expect(again.out).toContain('nothing to record: 10 products hold figures');
    expect(state.calls.slice(before).filter((call) => /^(PUT|DELETE)/.test(call))).toEqual([]);
    expect(state.calls.slice(before).filter((call) => call.endsWith('/received'))).toEqual([]);
  });
});
