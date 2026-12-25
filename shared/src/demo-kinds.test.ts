import { describe, expect, it } from 'vitest';
import { CREDO_COLOUR, startingConfig, tenantConfigSchema } from './config';
import { DEMO_KINDS, demoKindOf } from './demo-kinds';
import { DEMO_WAREHOUSE, demoId } from './demo';
import { fieldValueIsValid, fieldValueToText } from './fields';
import { checkFlow } from './flow-config';
import { FLOW_KINDS } from './kinds';
import { saveClientFlowRequestSchema } from './flow-setting';
import {
  addCustomerRequestSchema,
  addProductRequestSchema,
  customerPlaces,
  deliveryPlaceSchema,
  mapUrlIsValid,
} from './lists';
import { saveListSetupRequestSchema } from './list-setup';
import { receiveRequestSchema } from './stock';
import { layersOf, PERMISSIONS, resolvePermissions } from './permissions';
import { normalisePhone, phoneIsValid } from './phone';
import { addEmployeeRequestSchema, saveStaffSetupRequestSchema } from './staff';

describe('the kinds of company a seed fills', () => {
  it('are named once each, the first being today’s demo, and one is found by its word alone', () => {
    const keys = DEMO_KINDS.map((kind) => kind.key);
    expect(keys).toEqual(['demo', 'cloth', 'flowers', 'hardware', 'sportswear']);
    expect(new Set(keys).size).toBe(keys.length);
    expect(demoKindOf('cloth')).toBe(DEMO_KINDS[1]);
    expect(demoKindOf('toString')).toBeUndefined();
    expect(demoKindOf('')).toBeUndefined();
  });

  for (const kind of DEMO_KINDS) {
    describe(`the entry ${kind.key}`, () => {
      const departmentNames = kind.staff.departments.map((unit) => unit.name);

      it('holds settings the BFF would take, and a layer of common rights that names the price right off', () => {
        const config = { ...startingConfig('Test'), ...kind.settings };
        expect(tenantConfigSchema.safeParse(config).success).toBe(true);
        expect(kind.staff.base).toEqual({ 'prices.canView': false });
      });

      it('holds a staff setup the BFF would take, each unit once, and every right it names a right of the catalogue', () => {
        const parsed = saveStaffSetupRequestSchema.safeParse({
          setup: {
            departments: kind.staff.departments,
            positions: kind.staff.positions,
            base: kind.staff.base,
            extra: {},
          },
          version: '',
        });
        expect(parsed.success).toBe(true);
        for (const unit of [...kind.staff.departments, ...kind.staff.positions]) {
          for (const right of Object.keys(unit.permissions)) {
            expect(PERMISSIONS as readonly string[], `${unit.name} ${right}`).toContain(right);
          }
        }
      });

      it('holds people the BFF would take, each code once, each in a department and a position the entry holds', () => {
        const codes = kind.staff.people.map((one) => one.code);
        expect(new Set(codes).size).toBe(codes.length);
        const positionNames = kind.staff.positions.map((unit) => unit.name);
        for (const one of kind.staff.people) {
          expect(
            addEmployeeRequestSchema.safeParse({
              name: one.name,
              code: one.code,
              extra: one.extra,
              ...(one.shortName === undefined ? {} : { shortName: one.shortName }),
              ...(one.personal === undefined ? {} : { personal: one.personal }),
            }).success,
            one.code,
          ).toBe(true);
          if (one.department !== null) expect(departmentNames, one.code).toContain(one.department);
          if (one.position !== null) expect(positionNames, one.code).toContain(one.position);
        }
      });

      it('holds own fields of customers and of products the BFF would take, and every value its records hold is one its field takes', () => {
        for (const list of ['customers', 'products'] as const) {
          expect(
            saveListSetupRequestSchema.safeParse({
              setup: { customFields: kind[list].fields },
              version: '',
            }).success,
            list,
          ).toBe(true);
          const keys = kind[list].fields.map((field) => field.key);
          const own = new Set([...keys, 'phone', 'address', 'addresses', 'mapUrl', 'note']);
          for (const record of kind[list].records) {
            for (const [key, value] of Object.entries(record.extra)) {
              expect(own.has(key), `${record.code} ${key}`).toBe(true);
              const field = kind[list].fields.find((one) => one.key === key);
              if (field) {
                expect(
                  fieldValueIsValid(field, fieldValueToText(value, 'en'), 'en'),
                  record.code,
                ).toBe(true);
              }
            }
          }
        }
      });

      it('holds customers the BFF would take, each code once, a phone that can be called and an address book of places the app reads', () => {
        const codes = kind.customers.records.map((one) => one.code);
        expect(new Set(codes).size).toBe(codes.length);
        for (const one of kind.customers.records) {
          expect(addCustomerRequestSchema.safeParse(one).success, one.code).toBe(true);
          expect(phoneIsValid(normalisePhone(`${one.extra['phone'] as string}`)), one.code).toBe(
            true,
          );
          const book = (one.extra['addresses'] ?? []) as unknown[];
          const places = book.map((place) => deliveryPlaceSchema.parse(place));
          expect(new Set(places.map((place) => place.id)).size, one.code).toBe(places.length);
          for (const place of places) {
            if (place.mapUrl !== undefined) expect(mapUrlIsValid(place.mapUrl)).toBe(true);
          }
        }
      });

      it('holds products the BFF would take, each code once, and a price exactly where the entry keeps prices', () => {
        const codes = kind.products.records.map((one) => one.code);
        expect(new Set(codes).size).toBe(codes.length);
        for (const one of kind.products.records) {
          expect(addProductRequestSchema.safeParse(one).success, one.code).toBe(true);
          expect(one.price !== undefined, one.code).toBe(kind.settings.prices);
        }
        // a first "Nhập hàng" only for a product whose stock is kept, in whole units the route takes
        for (const [code, units] of Object.entries(kind.products.start)) {
          const product = kind.products.records.find((one) => one.code === code);
          expect(product?.stocked, code).toBe(true);
          expect(
            receiveRequestSchema.safeParse({ received: units * 1000, version: '' }).success,
            code,
          ).toBe(true);
        }
      });

      it('holds steps the check passes once every turn is a department’s id, each turn naming a department and a step of the entry', () => {
        if (kind.flow === null) return;
        const ids = Object.fromEntries(departmentNames.map((name, at) => [name, demoId(at + 1)]));
        const config = {
          ...kind.flow.config,
          kinds: Object.fromEntries(
            Object.entries(kind.flow.config.kinds).map(([name, one]) => [
              name,
              {
                ...one,
                statuses: one.statuses.map((status) => {
                  const turn = kind.flow?.turns[`${name}/${status.key}`];
                  return turn === undefined ? status : { ...status, turn: ids[turn] };
                }),
              },
            ]),
          ),
        };
        expect(saveClientFlowRequestSchema.safeParse({ flow: config, version: null }).success).toBe(
          true,
        );
        for (const [turn, department] of Object.entries(kind.flow.turns)) {
          const [name, key] = turn.split('/');
          expect(departmentNames, turn).toContain(department);
          expect(
            kind.flow.config.kinds[name].statuses.some((status) => status.key === key),
            turn,
          ).toBe(true);
        }
      });
    });
  }

  it('the demo keeps credo’s own steps, and its departments and people are today’s', () => {
    const demo = DEMO_KINDS[0];
    expect(demo.flow).toBeNull();
    expect(demo.staff.departments.map((unit) => unit.name)).toEqual([
      'Kho',
      'Văn phòng',
      'Giao hàng',
    ]);
    expect(demo.staff.people).toHaveLength(38);
    expect(demo.staff.people.filter((one) => one.archived)).toHaveLength(5);
    expect(demo.staff.people[0]).toMatchObject({
      code: 'EMP-0001',
      department: 'Văn phòng',
      position: 'Quản lý',
      shortName: 'Lan',
    });
    expect(demo.staff.people[7]).not.toHaveProperty('shortName');
    expect(demo.staff.people.find((one) => one.department === null)).toBeDefined();
    expect(demo.settings.prices).toBe(true);
  });

  describe('the cloth shop', () => {
    const cloth = DEMO_KINDS[1];
    const setup = {
      departments: cloth.staff.departments.map((unit, at) => ({ ...unit, id: demoId(at + 1) })),
      positions: [],
      base: cloth.staff.base,
    };
    const rights = (code: string) => {
      const one = cloth.staff.people.find((person) => person.code === code)!;
      const unit = setup.departments.find((department) => department.name === one.department)!;
      return resolvePermissions(
        layersOf(setup, { departmentId: unit.id, positionId: null, own: {} }),
      );
    };

    it('sells without prices, in its own colour, with two groups and five people, numbered after the owner', () => {
      expect(cloth.settings).toEqual({ colour: '#484dae', prices: false });
      expect(cloth.staff.departments.map((unit) => unit.name)).toEqual(['Nhân viên', 'Giao hàng']);
      expect(cloth.staff.people.map((one) => one.code)).toEqual([
        'NV-002',
        'NV-003',
        'NV-004',
        'NV-005',
        'NV-006',
      ]);
      expect(cloth.staff.people.map((one) => one.department)).toEqual([
        'Nhân viên',
        'Nhân viên',
        'Nhân viên',
        'Giao hàng',
        'Giao hàng',
      ]);
    });

    it('lets a driver deliver and do nothing else, and a person at the shop prepare, add and cancel orders', () => {
      const driver = rights('NV-005');
      expect(PERMISSIONS.filter((right) => driver[right])).toEqual(['deliveries.canDeliver']);
      const clerk = rights('NV-002');
      for (const right of [
        'orders.canView',
        'orders.canCreate',
        'orders.canEdit',
        'orders.canDelete',
        'deliveries.canEdit',
        'payments.canEdit',
      ] as const) {
        expect(clerk[right], right).toBe(true);
      }
      expect(clerk['settings.canEdit']).toBe(false);
      expect(clerk['staff.canCreate']).toBe(false);
    });

    it('holds a hundred customers, 47 of them with a nhà xe in the address book, and fifty products by the piece, the set and the pair, none with a price or a stock kept', () => {
      const customerCodes = cloth.customers.records.map((one) => one.code);
      expect(customerCodes).toHaveLength(100);
      expect(customerCodes.slice(0, 6)).toEqual([
        'SHOP-MINH-THU',
        'SHOP-BAO-NGOC',
        'CH-THUY-DUONG',
        'SHOP-KIM-CHI',
        'SHOP-HONG-NHUNG',
        'SAP-TU-LIEN',
      ]);
      expect(new Set(customerCodes).size).toBe(100);
      expect(new Set(cloth.customers.records.map((one) => one.name)).size).toBe(100);
      expect(
        cloth.customers.records.filter((one) => one.extra['addresses'] !== undefined),
      ).toHaveLength(47);
      expect(cloth.customers.fields.map((field) => field.label.vi)).toEqual([
        'Tỉnh/Thành',
        'Kênh đặt hàng',
      ]);
      expect(cloth.products.records).toHaveLength(50);
      expect(new Set(cloth.products.records.map((one) => one.code)).size).toBe(50);
      expect(new Set(cloth.products.records.map((one) => one.unit))).toEqual(
        new Set(['cái', 'bộ', 'đôi']),
      );
      expect(cloth.products.records.some((one) => one.stocked)).toBe(false);
      expect(cloth.products.fields.map((field) => field.label.vi)).toEqual(['Size', 'Màu']);
      expect(cloth.products.fields.map((field) => [field.kind, field.inList])).toEqual([
        ['choices', true],
        ['words', false],
      ]);
      expect(cloth.products.fields[0].options.map((option) => option.value)).toEqual([
        'S',
        'M',
        'L',
        'XL',
        '2XL',
        '29',
        '30',
        '31',
        '32',
        '34',
        '80',
        '90',
        '100',
        '110',
        '120',
        'FreeSize',
      ]);
      expect(cloth.products.records[0].extra).toEqual({
        size: ['S', 'M', 'L', 'XL', '2XL'],
        colour: ['Trắng', 'Đen', 'Xám'],
      });
      expect(cloth.products.records[7].extra).toEqual({
        size: ['L', 'XL', '2XL'],
        colour: ['Hồng', 'Xanh mint', 'Vàng'],
      });
    });

    it('prepares in the shop’s turn and delivers in the drivers’, giving the order its steps and the note its own', () => {
      const flow = cloth.flow!;
      expect(flow.turns).toEqual({
        'order/confirmed': 'Nhân viên',
        'order/prepared': 'Nhân viên',
        'order/on-the-way': 'Giao hàng',
      });
      expect(
        flow.config.kinds['order'].statuses.map((status) => [
          status.key,
          status.stage,
          status.word.vi,
          status.act?.vi,
        ]),
      ).toEqual([
        ['draft', 'draft', 'Nháp', undefined],
        ['confirmed', 'confirmed', 'Chờ soạn hàng', 'Xác nhận'],
        ['prepared', 'confirmed', 'Có hàng', 'Soạn'],
        ['on-the-way', 'confirmed', 'Đang giao', 'Giao'],
        ['fulfilled', 'fulfilled', 'Hoàn tất', 'Đã giao'],
      ]);
      expect(flow.config.kinds['order'].statuses.map((status) => status.word.en)).toEqual([
        'Draft',
        'To prepare',
        'Ready',
        'On its way',
        'Done',
      ]);
      expect(flow.config.kinds['order'].moves).toEqual([
        ['confirmed', 'prepared'],
        ['prepared', 'on-the-way'],
        ['on-the-way', 'prepared'],
      ]);
      expect(flow.config.kinds['order'].given).toBe('on-the-way');
      expect(flow.config.kinds['order'].officeDelivered).toBe(true);
      expect(flow.config.kinds['order'].goods).toBeUndefined();
      expect(flow.config.kinds['order'].confirmFirst).toBe(true);
      expect(
        flow.config.kinds['request'].statuses.map((status) => [
          status.key,
          status.stage,
          status.word.vi,
          status.act?.vi,
        ]),
      ).toEqual([
        ['waiting', 'waiting', 'Nháp', undefined],
        ['picked-up', 'waiting', 'Đang giao', 'Bắt đầu giao'],
        ['delivered', 'delivered', 'Đã giao', 'Đã giao'],
      ]);
      expect(flow.config.kinds['request'].moves).toEqual([['waiting', 'picked-up']]);
      expect(flow.config.rules.map((rule) => [rule.key, rule.then.status])).toEqual([
        ['delivered-fulfils', 'fulfilled'],
        ['cancelled-frees', 'prepared'],
      ]);
    });

    it('passes the flow check', () => {
      expect(checkFlow(FLOW_KINDS, cloth.flow!.config)).toEqual({ flow: cloth.flow!.config });
    });
  });

  describe('the flower shop', () => {
    const flowers = DEMO_KINDS[2];
    const setup = {
      departments: flowers.staff.departments.map((unit, at) => ({ ...unit, id: demoId(at + 1) })),
      positions: [],
      base: flowers.staff.base,
    };
    const rights = (code: string) => {
      const one = flowers.staff.people.find((person) => person.code === code)!;
      const unit = setup.departments.find((department) => department.name === one.department)!;
      return resolvePermissions(
        layersOf(setup, { departmentId: unit.id, positionId: null, own: {} }),
      );
    };

    it('sells with prices, in its own colour, with two groups and four people', () => {
      expect(flowers.settings).toEqual({ colour: '#863b70', prices: true });
      expect(flowers.staff.people.map((one) => [one.code, one.department])).toEqual([
        ['NV-002', 'Nhân viên'],
        ['NV-003', 'Nhân viên'],
        ['NV-004', 'Giao hàng'],
        ['NV-005', 'Giao hàng'],
      ]);
    });

    it('lets nobody but the owner close a driver’s day or record a payment, and a driver deliver and nothing else', () => {
      for (const code of ['NV-002', 'NV-003', 'NV-004', 'NV-005']) {
        const mine = rights(code);
        expect(mine['deliveries.canEdit'], code).toBe(false);
        expect(mine['payments.canEdit'], code).toBe(false);
      }
      expect(PERMISSIONS.filter((right) => rights('NV-004')[right])).toEqual([
        'deliveries.canDeliver',
      ]);
      const clerk = rights('NV-002');
      for (const right of [
        'orders.canView',
        'orders.canCreate',
        'orders.canEdit',
        'orders.canDelete',
        'deliveries.canView',
        'deliveries.canDelete',
        'prices.canView',
      ] as const) {
        expect(clerk[right], right).toBe(true);
      }
      expect(clerk['staff.canView']).toBe(false);
    });

    it('holds five customers, and six arrangements and a delivery fee, each with a price and no stock kept', () => {
      expect(flowers.customers.records.map((one) => one.code)).toEqual([
        'KH-001',
        'KH-002',
        'KH-003',
        'KH-004',
        'KH-005',
      ]);
      expect(flowers.customers.fields.map((field) => field.label.vi)).toEqual(['Kênh']);
      expect(flowers.products.fields.map((field) => field.label.vi)).toEqual(['Kích cỡ']);
      expect(flowers.products.records.map((one) => one.code)).toEqual([
        'SP-001',
        'SP-002',
        'SP-003',
        'SP-004',
        'SP-005',
        'SP-006',
        'DV-001',
      ]);
      expect(flowers.products.records.every((one) => one.price !== undefined && !one.stocked)).toBe(
        true,
      );
      expect(flowers.products.records[6].extra).toEqual({});
    });

    it('arranges in the shop’s turn and delivers in the drivers’, in four steps', () => {
      const flow = flowers.flow!;
      expect(flow.turns).toEqual(DEMO_KINDS[1].flow!.turns);
      expect(flow.config.kinds['order'].statuses.map((status) => status.word.vi)).toEqual([
        'Chờ cắm hoa',
        'Đã cắm xong',
        'Đang giao',
        'Hoàn tất',
      ]);
      expect(flow.config.kinds['order'].statuses[1].act?.vi).toBe('Cắm xong');
      expect(flow.config.rules).toEqual(DEMO_WAREHOUSE.rules);
    });
  });

  describe('the hardware shop', () => {
    const hardware = DEMO_KINDS[3];
    const setup = {
      departments: hardware.staff.departments.map((unit, at) => ({ ...unit, id: demoId(at + 1) })),
      positions: hardware.staff.positions.map((unit, at) => ({ ...unit, id: demoId(at + 20) })),
      base: hardware.staff.base,
    };
    const rights = (code: string) => {
      const one = hardware.staff.people.find((person) => person.code === code)!;
      const department = setup.departments.find((unit) => unit.name === one.department)!;
      const position = setup.positions.find((unit) => unit.name === one.position)!;
      return resolvePermissions(
        layersOf(setup, { departmentId: department.id, positionId: position.id, own: {} }),
      );
    };
    const allowed = (code: string) => {
      const mine = rights(code);
      return PERMISSIONS.filter((right) => mine[right]);
    };

    it('sells with prices, in its own colour, with four departments, two positions and eleven people numbered after the owner', () => {
      expect(hardware.settings).toEqual({ colour: '#854a00', prices: true });
      expect(hardware.staff.departments.map((unit) => unit.name)).toEqual([
        'Kinh doanh',
        'Kế toán',
        'Kho',
        'Giao hàng',
      ]);
      expect(hardware.staff.positions.map((unit) => unit.name)).toEqual(['Quản lý', 'Nhân viên']);
      expect(hardware.staff.people.map((one) => one.code)).toEqual(
        Array.from({ length: 11 }, (_, at) => `NV-${String(at + 2).padStart(3, '0')}`),
      );
      expect(
        hardware.staff.people.filter((one) => one.position === 'Quản lý').map((one) => one.name),
      ).toEqual(['Bùi Thị Hồng', 'Mai Thu Hà', 'Hồ Văn Sang']);
    });

    it('gives each department its own rights: Kế toán records payments and closes the days, Kho keeps the goods, a driver delivers and nothing else', () => {
      expect(allowed('NV-010')).toEqual(['deliveries.canDeliver']);
      const accountant = rights('NV-006');
      expect(accountant['payments.canEdit']).toBe(true);
      expect(accountant['deliveries.canEdit']).toBe(true);
      expect(accountant['orders.canEdit']).toBe(false);
      expect(accountant['staff.canView']).toBe(false);
      const store = rights('NV-008');
      expect(store['products.canEdit']).toBe(true);
      expect(store['orders.canEdit']).toBe(true);
      expect(store['orders.canCreate']).toBe(false);
      expect(store['prices.canView']).toBe(false);
      expect(store['payments.canEdit']).toBe(false);
      const sales = rights('NV-003');
      expect(sales['orders.canCreate']).toBe(true);
      expect(sales['orders.canDelete']).toBe(true);
      expect(sales['products.canEdit']).toBe(false);
      expect(sales['payments.canEdit']).toBe(false);
      expect(sales['deliveries.canEdit']).toBe(false);
    });

    it('lets a Quản lý keep the staff and a Nhân viên not', () => {
      expect(rights('NV-002')['staff.canEdit']).toBe(true);
      expect(rights('NV-007')['staff.canCreate']).toBe(true);
      expect(rights('NV-003')['staff.canView']).toBe(false);
    });

    it('holds six customers and eleven products, ten of them priced with their stock kept and each with a first "Nhập hàng", the delivery fee not', () => {
      expect(hardware.customers.records).toHaveLength(6);
      expect(hardware.customers.fields.map((field) => field.label.vi)).toEqual([
        'Nhóm khách hàng',
        'Mã số thuế',
      ]);
      expect(hardware.products.fields.map((field) => field.label.vi)).toEqual([
        'Thương hiệu',
        'Quy cách',
      ]);
      const [fee] = hardware.products.records.filter((one) => !one.stocked);
      expect(fee).toMatchObject({ code: 'DV-001', price: 100_000, unit: 'chuyến' });
      expect(hardware.products.records.filter((one) => one.stocked)).toHaveLength(10);
      expect(Object.keys(hardware.products.start)).toEqual(
        hardware.products.records.filter((one) => one.stocked).map((one) => one.code),
      );
      expect(hardware.products.start['SP-006']).toBe(25);
    });

    it('holds an order’s goods at "Chờ kho" and "Đã soạn hàng" and takes them out at "Đang giao", each step in its department’s turn, in eight steps with the note’s', () => {
      const flow = hardware.flow!;
      expect(flow.turns).toEqual({
        'order/confirmed': 'Kho',
        'order/prepared': 'Kinh doanh',
        'order/on-the-way': 'Giao hàng',
      });
      const order = flow.config.kinds['order'];
      expect(order.statuses.map((status) => status.word.vi)).toEqual([
        'Chờ kho',
        'Đã soạn hàng',
        'Đang giao',
        'Hoàn tất',
      ]);
      expect(order.statuses[1].act?.vi).toBe('Soạn xong');
      expect(order.goods).toEqual({
        confirmed: 'held',
        prepared: 'held',
        'on-the-way': 'out',
        fulfilled: 'out',
      });
      expect(flow.config.rules).toEqual(DEMO_WAREHOUSE.rules);
      expect(DEMO_KINDS[1].flow!.config.kinds['order'].goods).toBeUndefined();
      // a carrier's send leaves the warehouse as a driver's give does; the other shops name no such step
      expect(order.carrierSent).toBe('on-the-way');
      for (const other of DEMO_KINDS.slice(1, 3)) {
        expect(other.flow!.config.kinds['order']).not.toHaveProperty('carrierSent');
      }
    });
  });

  describe('the sportswear shop', () => {
    const sportswear = DEMO_KINDS[4];

    it('is a first day’s company: no prices, credo’s colour, no steps of its own', () => {
      expect(sportswear.settings).toEqual({ colour: CREDO_COLOUR, prices: false });
      expect(sportswear.flow).toBeNull();
      expect(sportswear).not.toHaveProperty('reconcile');
    });

    it('has three departments, the owner’s with every right but delivering, the drivers’ with delivering alone', () => {
      const { departments, positions, owner } = sportswear.staff;
      expect(departments.map((unit) => unit.name)).toEqual([
        'Chủ cửa hàng',
        'Nhân viên',
        'Giao hàng',
      ]);
      expect(positions).toEqual([]);
      expect(owner).toBe('Chủ cửa hàng');
      const [boss, clerk, driver] = departments.map((unit) => unit.permissions);
      expect(PERMISSIONS.filter((right) => boss[right] !== true)).toEqual([
        'deliveries.canDeliver',
      ]);
      // the staff see orders and delivery notes alone
      expect(PERMISSIONS.filter((right) => clerk[right] === true)).toEqual([
        'orders.canView',
        'orders.canCreate',
        'orders.canEdit',
        'orders.canDelete',
        'deliveries.canView',
        'deliveries.canEdit',
        'deliveries.canDelete',
        'prices.canView',
      ]);
      expect(driver).toEqual({ 'deliveries.canDeliver': true });
    });

    it('has five invented people, two on the staff and three drivers, none with the owner’s first code', () => {
      expect(
        sportswear.staff.people.map((one) => [one.code, one.name, one.department, one.extra]),
      ).toEqual([
        ['NV-002', 'Trần Thị Thu Hà', 'Nhân viên', { phone: '0907500002' }],
        ['NV-003', 'Lê Quốc Bảo', 'Nhân viên', { phone: '0907500003' }],
        ['NV-004', 'Nguyễn Văn Tài', 'Giao hàng', { phone: '0907500004' }],
        ['NV-005', 'Phạm Minh Đức', 'Giao hàng', { phone: '0907500005' }],
        ['NV-006', 'Huỳnh Thanh Sơn', 'Giao hàng', { phone: '0907500006' }],
      ]);
    });

    it('has eight invented customers with no own fields, a phone and a shop’s address each, four of them with one nhà xe besides', () => {
      const { fields, records } = sportswear.customers;
      expect(fields).toEqual([]);
      expect(records.map((one) => one.code)).toEqual(
        [1, 2, 3, 4, 5, 6, 7, 8].map((at) => `KH-00${at}`),
      );
      for (const { code, extra } of records) {
        expect(extra.phone, code).toBe(`090850000${code.slice(-1)}`);
        expect(extra.address, code).toEqual(expect.stringContaining(', '));
        const places = customerPlaces({ extra });
        expect(places.length, code).toBe(code > 'KH-004' ? 2 : 1);
        for (const place of places) {
          expect(place.mapUrl, code).toBe('https://maps.app.goo.gl/GwqtFBjJw6jmtRHLA');
          expect(mapUrlIsValid(place.mapUrl!), code).toBe(true);
        }
      }
      expect(
        records.flatMap((one) =>
          ((one.extra.addresses ?? []) as { address: string }[]).map(({ address }) => [
            one.code,
            address.split(',')[0],
          ]),
        ),
      ).toEqual([
        ['KH-005', 'Nhà xe An Phú'],
        ['KH-006', 'Nhà xe Thành Đạt'],
        ['KH-007', 'Nhà xe Kim Long'],
        ['KH-008', 'Nhà xe Tiến Phát'],
      ]);
    });

    it('holds twenty products with their sizes and colours, both fields in the list, no stock kept', () => {
      const { fields, records, start } = sportswear.products;
      expect(fields.map((field) => [field.label.vi, field.kind, field.inList])).toEqual([
        ['Size', 'choices', true],
        ['Màu', 'words', true],
      ]);
      expect(fields[0].options.map((option) => option.value)).toEqual([
        'S',
        'M',
        'L',
        'XL',
        '2XL',
        '3XL',
        'FreeSize',
      ]);
      expect(records).toHaveLength(20);
      expect(records.some((one) => one.stocked)).toBe(false);
      expect(start).toEqual({});
      expect(new Set(records.map((one) => one.unit))).toEqual(new Set(['cái', 'bộ', 'đôi']));
      expect(records.find((one) => one.code === 'AK-01')).toMatchObject({
        name: 'Áo khoác gió hai lớp',
        extra: { size: ['M', 'L', 'XL', '2XL', '3XL'], colour: ['Đen', 'Xanh navy'] },
      });
      expect(records.find((one) => one.code === 'VO-01')).toMatchObject({
        unit: 'đôi',
        extra: { size: ['FreeSize'], colour: ['Trắng', 'Đen'] },
      });
    });
  });
});
