import { describe, expect, it } from 'vitest';
import { CREDO_COLOUR, shopPlaceSchema, startingConfig, tenantConfigSchema } from './config';
import { DEMO_KINDS, demoKindOf, demoSteps } from './demo-kinds';
import { demoId } from './demo';
import { fieldValueIsValid, fieldValueToText } from './fields';
import { saveClientFlowRequestSchema } from './flow-setting';
import type { FlowRecord } from './flow-config';
import { movesFrom, statusColour } from './flow-read';
import { checkLine, flowOfLine, type Look } from './line';
import { mayPress, savePressesRequestSchema, stepsOf } from './presses';
import {
  addCustomerRequestSchema,
  addProductRequestSchema,
  customerPlaces,
  deliveryPlaceSchema,
  mapUrlIsValid,
  usualPlaceOf,
} from './lists';
import { saveListSetupRequestSchema } from './list-setup';
import { receiveRequestSchema } from './stock';
import { layersOf, PERMISSIONS, resolvePermissions } from './permissions';
import { normalisePhone, phoneIsValid } from './phone';
import { pointOf } from './point';
import { addEmployeeRequestSchema, assignColourSlot, saveStaffSetupRequestSchema } from './staff';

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
          const own = new Set([
            ...keys,
            'phone',
            'address',
            'lat',
            'lng',
            'addresses',
            'usualPlace',
            'mapUrl',
            'note',
          ]);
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

      it('holds steps and lists the save takes once every name is a department’s id, each naming a department and a step of the entry', () => {
        if (kind.flow === null) return;
        const departments = departmentNames.map((name, at) => ({
          name,
          id: demoId(at + 1),
          colourSlot: at + 1,
        }));
        const { line, presses, missing } = demoSteps(kind.flow, departments);
        expect(missing).toEqual([]);
        expect(saveClientFlowRequestSchema.safeParse({ line, version: null }).success).toBe(true);
        expect(savePressesRequestSchema.safeParse({ presses, version: null }).success).toBe(true);
        const steps = stepsOf(flowOfLine(line));
        for (const [step, department] of Object.entries(kind.flow.presses)) {
          expect(departmentNames, step).toContain(department);
          expect(steps.has(step), step).toBe(true);
        }
        for (const [status, department] of Object.entries(kind.flow.hues)) {
          expect(departmentNames, status).toContain(department);
          expect(steps.has(status), status).toBe(true);
        }
      });
    });
  }

  it('names the departments a company does not hold, and gives their steps no list and no hue', () => {
    const flow = demoKindOf('hardware')!.flow!;
    const { line, presses, missing } = demoSteps(flow, []);
    expect(missing).toEqual(['Kho', 'Kinh doanh', 'Giao hàng']);
    expect(presses).toEqual({});
    expect(line).toEqual(flow.line);
    // a line that leaves credo's words to the confirmed step is left so
    expect(demoSteps({ line: { steps: [] }, presses: {}, hues: {} }, []).line).toEqual({
      steps: [],
    });
  });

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

    it('prepares and delivers in the shop’s own steps, giving the order its steps and the note its own', () => {
      const flow = cloth.flow!;
      expect(flow.hues).toEqual({
        'order/confirmed': 'Nhân viên',
        'order/prepared': 'Nhân viên',
        'order/given': 'Giao hàng',
      });
      expect(flow.presses).toEqual({
        'order/prepared': 'Nhân viên',
        'request/waiting': 'Nhân viên',
        'request/delivered': 'Nhân viên',
      });
      const { draft, confirmed, steps, given, left, delivered, stock } = flow.line;
      const said = (look: Look | undefined) => [look?.word.vi, look?.word.en, look?.act?.vi];
      expect([draft, confirmed, ...steps, given?.order, delivered?.order].map(said)).toEqual([
        ['Nháp', 'Draft', undefined],
        ['Chờ soạn hàng', 'To prepare', 'Xác nhận'],
        ['Có hàng', 'Ready', 'Soạn'],
        ['Đang giao', 'On its way', undefined],
        ['Hoàn tất', 'Done', 'Đã giao'],
      ]);
      expect([given?.note, left?.note, delivered?.note].map(said)).toEqual([
        ['Nháp', 'Draft', 'Giao'],
        ['Đang giao', 'On its way', 'Bắt đầu giao'],
        ['Đã giao', 'Delivered', 'Đã giao'],
      ]);
      // the order reads "Đang giao" from the give, so it has no step of its own for the goods leaving
      expect(left).not.toHaveProperty('order');
      expect(stock).toBeUndefined();
    });

    it('passes the line check', () => {
      expect(checkLine(cloth.flow!.line)).toEqual({ line: cloth.flow!.line });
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

    it('arranges and delivers, in four steps', () => {
      const flow = flowers.flow!;
      expect(flow.hues).toEqual({
        'order/confirmed': 'Nhân viên',
        'order/prepared': 'Nhân viên',
        'order/left': 'Giao hàng',
      });
      expect(flow.presses).toEqual({
        'order/prepared': 'Nhân viên',
        'request/waiting': 'Nhân viên',
      });
      const { confirmed, steps, left, delivered } = flow.line;
      expect(
        [confirmed, ...steps, left?.order, delivered?.order].map((look) => look?.word.vi),
      ).toEqual(['Chờ cắm hoa', 'Đã cắm xong', 'Đang giao', 'Hoàn tất']);
      expect(steps[0].act?.vi).toBe('Cắm xong');
      expect(flow.line).not.toHaveProperty('stock');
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

    it('holds an order’s goods at "Chờ kho" and "Đã soạn hàng" and takes them out at "Đang giao", the warehouse preparing and sales giving, in eight steps with the note’s', () => {
      const flow = hardware.flow!;
      expect(flow.hues).toEqual({
        'order/confirmed': 'Kho',
        'order/prepared': 'Kinh doanh',
        'order/left': 'Giao hàng',
      });
      expect(flow.presses).toEqual({ 'order/prepared': 'Kho', 'request/waiting': 'Kinh doanh' });
      const { confirmed, steps, left, delivered, stock } = flow.line;
      expect(
        [confirmed, ...steps, left?.order, delivered?.order].map((look) => look?.word.vi),
      ).toEqual(['Chờ kho', 'Đã soạn hàng', 'Đang giao', 'Hoàn tất']);
      expect(steps[0].act?.vi).toBe('Soạn xong');
      // held from "Chờ kho", gone as the goods leave: by a driver or a carrier
      expect(stock).toEqual({ hold: 'confirmed', out: 'left' });
      expect(DEMO_KINDS[1].flow!.line.stock).toBeUndefined();
    });
  });

  describe('the sportswear shop', () => {
    const sportswear = DEMO_KINDS[4];

    it('is a first day’s company: no prices, credo’s colour, its own reasons for a delivery not made and a cancelled order', () => {
      expect(sportswear.settings).toEqual({
        colour: CREDO_COLOUR,
        prices: false,
        failReasons: [
          'Khách không nghe máy',
          'Khách hẹn lại',
          'Khách không nhận',
          'Sai địa chỉ',
          'Trễ giờ nhà xe',
          'Nhà xe không nhận',
        ],
        cancelReasons: [
          'Khách đổi ý',
          'Đặt trùng đơn',
          'Khách hết vốn, hẹn đợt sau',
          'Hết mẫu khách cần',
        ],
        shopPlace: {
          address: '411/70 Dương Thị Mười, Quận 12, TP. Hồ Chí Minh',
          lat: 10.86878,
          lng: 106.633831,
        },
        speakToType: true,
        changeDriver: true,
        quantityPicks: [10, 20, 50, 100, 1000],
        photoYears: 1,
        owedLate: true,
        repackOnCorrect: true,
        usualPlaces: true,
        orderMemos: true,
        deliverTomorrow: true,
        orderAgain: true,
        walkInNoName: true,
        orderByMessage: true,
        speakMessage: true,
        rowGoods: true,
        changedMark: true,
        placeFromPhoto: true,
        deliverySlip: { on: true, phone: '0907500001' },
      });
      // no other kind turns on a rule of orders
      for (const rule of [
        'owedLate',
        'repackOnCorrect',
        'usualPlaces',
        'orderMemos',
        'deliverTomorrow',
        'walkInNoName',
        'orderByMessage',
        'speakMessage',
        'rowGoods',
        'changedMark',
        'placeFromPhoto',
      ] as const) {
        expect(DEMO_KINDS.filter((kind) => kind.settings[rule] !== undefined)).toEqual([
          sportswear,
        ]);
      }
      // no other kind prints a paper slip
      expect(DEMO_KINDS.filter((kind) => kind.settings.deliverySlip !== undefined)).toEqual([
        sportswear,
      ]);
      // no other kind offers ready numbers
      expect(DEMO_KINDS.filter((kind) => kind.settings.quantityPicks !== undefined)).toEqual([
        sportswear,
      ]);
      // no other kind says words in place of typing
      expect(DEMO_KINDS.filter((kind) => kind.settings.speakToType !== undefined)).toEqual([
        sportswear,
      ]);
      // no other kind changes a note’s driver
      expect(DEMO_KINDS.filter((kind) => kind.settings.changeDriver !== undefined)).toEqual([
        sportswear,
      ]);
      expect(shopPlaceSchema.safeParse(sportswear.settings.shopPlace).success).toBe(true);
      expect(sportswear).not.toHaveProperty('reconcile');
    });

    it('goes by the shop’s own eleven names, given from "Sẵn sàng giao" alone, the rest of a part back at "Chờ hàng", no goods touched', () => {
      const flow = sportswear.flow!;
      expect(checkLine(flow.line)).toEqual({ line: flow.line });
      const { draft, confirmed, steps, given, left, delivered, cancelled, stock } = flow.line;
      expect([draft, confirmed, ...steps].map((look) => [look?.word.vi, look?.act?.vi])).toEqual([
        ['Nháp', undefined],
        ['Chờ kiểm hàng', 'Xác nhận'],
        ['Chờ hàng', 'Chờ hàng'],
        ['Có hàng, chưa kiểm', 'Có hàng'],
        ['Thiếu hàng', 'Thiếu hàng'],
        ['Chờ đóng gói', 'Đã kiểm đủ'],
        ['Sẵn sàng giao', 'Đã đóng gói xong'],
      ]);
      expect(steps.map(({ key, aside }) => [key, aside])).toEqual([
        ['awaited', true],
        ['found', undefined],
        ['short', true],
        ['counted', undefined],
        ['prepared', undefined],
      ]);
      expect(confirmed?.ask?.vi).toBe('Có hàng cho đơn này không?');
      expect(steps.find(({ key }) => key === 'found')?.ask?.vi).toBe('Hàng có đủ số lượng không?');
      expect([flow.line.giveFrom, flow.line.rest, flow.line.parted?.word.vi]).toEqual([
        'prepared',
        'awaited',
        'Giao 1 phần',
      ]);
      expect([given?.order?.word.vi, given?.note?.word.vi, given?.note?.act?.vi]).toEqual([
        'Chờ lấy hàng',
        'Chờ lấy hàng',
        'Giao',
      ]);
      expect([left?.note.word.vi, left?.note.act?.vi, left?.order?.word.vi]).toEqual([
        'Đang giao',
        'Đã lấy hàng',
        'Đang giao',
      ]);
      // its driver takes the goods first, then reports
      expect(left?.first).toBe(true);
      expect([
        delivered?.order?.word.vi,
        delivered?.note?.word.vi,
        delivered?.note?.act?.vi,
        cancelled?.order?.word.vi,
        cancelled?.order?.act?.vi,
      ]).toEqual(['Đã giao', 'Đã giao', 'Đã giao', 'Đã hủy', 'Hủy đơn']);
      expect(stock).toBeUndefined();
      // the staff take the order's own steps, give and report a delivery in a driver's place
      expect(flow.presses).toEqual({
        'order/awaited': 'Nhân viên',
        'order/found': 'Nhân viên',
        'order/short': 'Nhân viên',
        'order/counted': 'Nhân viên',
        'order/prepared': 'Nhân viên',
        'request/waiting': 'Nhân viên',
        'request/left': 'Giao hàng',
        'request/delivered': 'Nhân viên',
      });
    });

    it('reads by colour: one for "Đang giao" on the order and its note, no two steps alike, whatever its departments’ hues', () => {
      // the server gives a department its hue by its name: here the staff's is the purple of "Đang giao"
      const departments = sportswear.staff.departments.map((unit, at) => ({
        ...unit,
        id: demoId(at + 1),
        colourSlot: assignColourSlot(unit.name, []),
      }));
      const config = flowOfLine(demoSteps(sportswear.flow!, departments).line);
      const of = (kind: string, status: string) => statusColour(config, kind, status);

      expect(of('order', 'left')).toBe(of('request', 'left'));
      const steps = [
        of('order', 'draft'),
        of('order', 'confirmed'),
        of('order', 'awaited'),
        of('order', 'found'),
        of('order', 'short'),
        of('order', 'counted'),
        of('order', 'prepared'),
        of('request', 'waiting'),
        of('order', 'left'),
        of('order', 'parted'),
        of('request', 'delivered'),
        of('order', 'cancelled'),
      ];
      expect(new Set(steps).size).toBe(steps.length);
    });

    it('leaves "Đã lấy hàng" to the driver: the office is not offered it, nor a carrier’s send, the owner is, and the counter stays the staff’s', () => {
      const departments = sportswear.staff.departments.map((unit, at) => ({
        ...unit,
        id: demoId(at + 1),
        colourSlot: at + 1,
      }));
      const setup = { departments, positions: [], base: sportswear.staff.base };
      const { line, presses } = demoSteps(sportswear.flow!, departments);
      const flow = flowOfLine(line);
      const of = (name: string, employeeId = 'p') => {
        const unit = departments.find((one) => one.name === name)!;
        const permissions = resolvePermissions(
          layersOf(setup, { departmentId: unit.id, positionId: undefined, own: {} }),
        );
        return { root: false, permissions, employeeId, department: unit.id };
      };
      const owner = { root: true, permissions: {}, employeeId: 'own' };
      const note = { id: 'n', state: 'waiting', driver: { id: 'driver' } };
      const offered = (who: Parameters<typeof movesFrom>[3]) =>
        movesFrom(flow, 'request', note, who, 'vi', presses).map(({ key }) => key);

      expect(offered(of('Nhân viên'))).toEqual([]);
      expect(offered(owner)).toEqual(['left']);
      // the note's own driver is never asked a list
      expect(offered(of('Giao hàng', 'driver'))).toEqual(['left']);

      const order = { id: 'o', state: 'confirmed', request: null } as unknown as FlowRecord;
      const sends = (who: ReturnType<typeof of>, how: 'carrier' | 'counter') =>
        mayPress(presses, flow, who, { press: 'outside', how }, order);
      expect(sends(of('Nhân viên'), 'carrier')).toBe(false);
      expect(sends(owner as ReturnType<typeof of>, 'carrier')).toBe(true);
      // at the counter the goods pass the prepared step, the staff's
      expect(sends(of('Nhân viên'), 'counter')).toBe(true);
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
        'deliveries.canArrange',
        'prices.canView',
      ]);
      expect(driver).toEqual({ 'deliveries.canDeliver': true });
    });

    it('keeps two fields of its own, one of its orders read on their delivery notes, one of the notes, neither required', () => {
      const { orders, deliveries } = sportswear.documents!;
      for (const fields of [orders!, deliveries!]) {
        expect(
          saveListSetupRequestSchema.safeParse({ setup: { customFields: fields }, version: '' })
            .success,
        ).toBe(true);
      }
      expect(orders!.map((one) => [one.key, one.label.vi, one.onNote])).toEqual([
        ['channel', 'Kênh đặt hàng', true],
      ]);
      expect(orders![0].options.map((one) => one.label.vi)).toEqual([
        'Zalo',
        'Điện thoại',
        'Tại cửa hàng',
      ]);
      expect(deliveries!.map((one) => [one.key, one.label.vi, one.kind])).toEqual([
        ['parcels', 'Số kiện', 'number'],
      ]);
      expect(DEMO_KINDS.filter((kind) => kind.documents !== undefined)).toEqual([sportswear]);
    });

    it('has ready orders for today and the next day beside its accepted month, one of its own customer with no point, each value one its field takes', () => {
      const { customer, today, next, carried } = sportswear.days!.ready!;
      const known = [...sportswear.customers.records, ...sportswear.days!.customers];
      expect(known.map((one) => one.code)).not.toContain(customer.code);
      expect(customer.code).toBe('KH-041');
      expect(addCustomerRequestSchema.safeParse(customer).success).toBe(true);
      expect(pointOf(customer.extra)).toBeUndefined();
      expect(customer.extra).not.toHaveProperty('addresses');
      expect(today.map((one) => one.customer)).toEqual([
        'KH-012',
        'KH-014',
        'KH-017',
        'KH-005',
        'KH-041',
      ]);
      expect(next.map((one) => one.customer)).toEqual([
        'KH-010',
        'KH-013',
        'KH-018',
        'KH-007',
        'KH-041',
      ]);
      // an urgent order goes the next day at the latest, and one written yesterday for tomorrow would not
      expect(today.filter((one) => one.urgent)).toHaveLength(1);
      expect(next.filter((one) => one.urgent)).toHaveLength(0);
      expect(today.flatMap((one) => one.driverNote ?? [])).toEqual([
        'Gọi trước 15 phút',
        'Giao cửa sau',
      ]);
      expect(known.map((one) => one.code)).toContain(carried!.customer);
      expect(carried).toMatchObject({ carrier: 'Viettel Post' });
      const { orders, deliveries } = sportswear.documents!;
      for (const one of [...today, ...next]) {
        expect(
          fieldValueIsValid(orders![0], String(one.order!['channel']), 'vi'),
          one.customer,
        ).toBe(true);
        // the parcels are worked from the pieces, as every note's
        expect(one.delivery).toBeUndefined();
      }
      expect(deliveries![0].key).toBe(sportswear.days!.parcels!.field);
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

    it('names each far one’s nhà xe as the usual place of its deliveries, no near one any, and no other kind does', () => {
      const all = [...sportswear.customers.records, ...sportswear.days!.customers];
      for (const { code, extra } of all) {
        const [, depot] = customerPlaces({ extra });
        expect(usualPlaceOf({ extra }), code).toEqual(depot);
        expect('usualPlace' in extra, code).toBe(pointOf(extra) === undefined);
      }
      for (const kind of DEMO_KINDS.filter((one) => one.key !== 'sportswear')) {
        const theirs = [...kind.customers.records, ...(kind.days?.customers ?? [])];
        expect(
          theirs.filter((one) => 'usualPlace' in one.extra),
          kind.key,
        ).toEqual([]);
      }
    });

    it('stands its shops near at real addresses with their point, and sends every far one’s goods to a nhà xe that suits its road', () => {
      const all = [...sportswear.customers.records, ...sportswear.days!.customers];
      const near = all.filter((one) => pointOf(one.extra) !== undefined);
      const far = all.filter((one) => pointOf(one.extra) === undefined);
      expect([near.length, far.length]).toEqual([24, all.length - 24]);
      for (const { code, extra } of near) {
        expect(extra.address, code).toMatch(/Quận 12|Bình Dương/);
        expect(extra, code).not.toHaveProperty('addresses');
      }
      const depots = new Map<string, string[]>();
      for (const { code, extra } of far) {
        const [, depot, ...more] = customerPlaces({ extra });
        expect(more, code).toEqual([]);
        expect(pointOf(depot), code).toBeDefined();
        const [name] = depot.address.split(',');
        depots.set(name, [...(depots.get(name) ?? []), extra.address as string]);
      }
      const towns = (name: string) =>
        depots.get(name)!.map((address) =>
          address
            .split(', ')
            .filter((part) => !part.startsWith('TP. Hồ'))
            .at(-1),
        );
      expect(towns('Nhà xe Đông Hải')).toEqual(['Khánh Hòa', 'Bình Định', 'Bình Thuận']);
      expect(towns('Nhà xe Kim Long')).toEqual(['Lâm Đồng', 'Đắk Lắk', 'Gia Lai', 'Đắk Nông']);
      expect(towns('Nhà xe Thành Đạt')).toEqual(['Vũng Tàu']);
      // each nhà xe says where the goods go on to: a town the customer's own address names, within an address's length
      for (const { code, extra } of far) {
        const [, depot] = customerPlaces({ extra });
        const town = / \(gửi đi ([^)]+)\)$/.exec(depot.address)?.[1];
        expect(String(extra.address).split(', '), code).toContain(town);
        expect(deliveryPlaceSchema.safeParse(depot).success, code).toBe(true);
      }
      expect([...towns('Nhà xe An Phú'), ...towns('Nhà xe Tiến Phát')]).toHaveLength(8);
      expect(depots.size).toBe(5);
    });

    it('says its days’ quantities, best sellers, buyers, fields, parcels and remarks, each naming what the shop holds', () => {
      const days = sportswear.days!;
      expect(days.quantities!.map(([quantity]) => quantity)).toEqual([10, 20, 30, 50, 100]);
      const codes = sportswear.products.records.map((one) => one.code);
      for (const code of Object.keys(days.popular!)) expect(codes).toContain(code);
      const known = [...sportswear.customers.records, ...days.customers].map((one) => one.code);
      const { often, every } = days.buyers!;
      for (const code of [...Object.keys(often), ...Object.keys(every)]) {
        expect(known).toContain(code);
      }
      for (const [key, values] of Object.entries(days.orderFields!)) {
        const field = sportswear.documents!.orders!.find((one) => one.key === key)!;
        for (const [value] of values) expect(fieldValueIsValid(field, value, 'vi')).toBe(true);
      }
      expect(days.parcels).toEqual({ field: 'parcels', pieces: 60 });
      expect([days.promised, days.urgentNextDay]).toEqual([true, true]);
      for (const reason of days.placeReasons!) {
        expect(sportswear.settings.failReasons).toContain(reason);
      }
      expect(DEMO_KINDS.filter((kind) => kind.days !== undefined)).toEqual([sportswear]);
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
      // both are picked on an order's line; no other kind ticks a field
      expect(fields.map((field) => field.pickedOnOrder)).toEqual([true, true]);
      expect(
        DEMO_KINDS.filter((kind) =>
          [kind.customers, kind.products].some((list) =>
            list.fields.some((field) => field.pickedOnOrder),
          ),
        ),
      ).toEqual([sportswear]);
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
