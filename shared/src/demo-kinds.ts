import type { TenantConfig } from './config';
import {
  DEMO_CONFIG,
  DEMO_CUSTOMER_FIELDS,
  DEMO_CUSTOMERS,
  DEMO_EMPLOYEES,
  DEMO_MORE_EMPLOYEES,
  DEMO_OWN_STATUSES,
  DEMO_PRODUCT_FIELDS,
  DEMO_PRODUCTS,
  DEMO_STAFF_SETUP,
  DEMO_WAREHOUSE,
  demoId,
} from './demo';
import type { CustomField } from './fields';
import type { FlowConfig } from './flow-config';
import type { Customer, Product } from './lists';
import type { PermissionLayer } from './permissions';
import type { Employee, Personal, StaffUnit } from './staff';

// The kinds of company `pnpm seed --kind <kind>` fills: a kind is what a company of that trade sets (its
// prices, its colour, what each department may do, its own fields and steps) and what it holds (people,
// customers, products). No setting of the app says "kind": a kind is one entry here, and a new kind is one
// more entry in `DEMO_KINDS`. Reached by `@credo/shared/demo-kinds`, never by the package's index.

/** A department or a position as an entry holds it: the name and what it may do. The server mints its id. */
export type DemoUnit = Pick<StaffUnit, 'name' | 'permissions' | 'extra'>;

/** A person as an entry holds them: the department and the position by name. */
export type DemoPerson = {
  code: string;
  name: string;
  department: string | null;
  position: string | null;
  extra: Record<string, unknown>;
  archived: boolean;
  shortName?: string;
  personal?: Personal;
  /** The person's own rights: the seed leaves them out and says so. */
  permissions: PermissionLayer;
};

/** The steps of a kind: the config the engine runs, where a step's turn is the department's name (by
 * `kind/status`) and not the id the server mints. */
export type DemoFlow = {
  config: FlowConfig;
  turns: Record<string, string>;
};

export type DemoKind = {
  /** What `--kind` says. */
  key: string;
  /** The question's words, one line. */
  words: string;
  /** The company's own settings a kind sets where the company has not chosen: its colour and whether a price is required. */
  settings: Required<Pick<TenantConfig, 'colour' | 'prices'>>;
  staff: {
    /** Quyền chung: what every person of the company may do, the lowest layer. */
    base: PermissionLayer;
    departments: DemoUnit[];
    positions: DemoUnit[];
    people: DemoPerson[];
  };
  customers: {
    fields: CustomField[];
    records: Pick<Customer, 'code' | 'name' | 'extra'>[];
  };
  products: {
    fields: CustomField[];
    records: Pick<Product, 'code' | 'name' | 'unit' | 'price' | 'stocked' | 'extra'>[];
  };
  /** Its own steps; none, a kind that keeps credo's. */
  flow: DemoFlow | null;
};

/** Every right named off that a new company's layer ticks and a department may not need: the company's
 * layer gives the price right on unless it names it off (`commonLayer`), so each kind names it. */
const NO_COMMON: PermissionLayer = { 'prices.canView': false };

const unit = ({ name, permissions, extra }: DemoUnit): DemoUnit => ({ name, permissions, extra });

const demoPerson = (person: Employee): DemoPerson => ({
  code: person.code,
  name: person.name,
  department: person.department?.name ?? null,
  position: person.position?.name ?? null,
  extra: person.extra,
  archived: person.archived,
  ...(person.shortName === undefined ? {} : { shortName: person.shortName }),
  ...(person.personal === undefined ? {} : { personal: person.personal }),
  permissions: person.permissions,
});

/** Today's demo data: the company the local demo and ridge's demo copies are made of (Minh Phát), as `pnpm seed` filled it before kinds. */
const DEMO: DemoKind = {
  key: 'demo',
  words: "demo: the demo's Minh Phát (three departments, 38 people, six customers, seven products)",
  settings: { colour: DEMO_CONFIG.colour, prices: true },
  staff: {
    base: NO_COMMON,
    departments: DEMO_STAFF_SETUP.departments.map(unit),
    positions: DEMO_STAFF_SETUP.positions.map(unit),
    people: [...DEMO_EMPLOYEES, ...DEMO_MORE_EMPLOYEES].map(demoPerson),
  },
  customers: { fields: DEMO_CUSTOMER_FIELDS, records: DEMO_CUSTOMERS },
  products: { fields: DEMO_PRODUCT_FIELDS, records: DEMO_PRODUCTS },
  flow: null,
};

const text = (key: string, vi: string, en: string, inList: boolean): CustomField => ({
  key,
  label: { vi, en },
  kind: 'text',
  options: [],
  inList,
});

/** A wholesale cloth shop: Nhân viên at the shop prepare the orders, Giao hàng deliver them to the customer or to a nhà xe, nobody collects cash (no prices). */
const CLOTH_NHAN_VIEN: PermissionLayer = {
  'staff.canView': true,
  'customers.canView': true,
  'customers.canCreate': true,
  'customers.canEdit': true,
  'products.canView': true,
  'products.canCreate': true,
  'products.canEdit': true,
  'orders.canView': true,
  'orders.canCreate': true,
  'orders.canEdit': true,
  'orders.canDelete': true,
  'deliveries.canView': true,
  'deliveries.canEdit': true,
  'deliveries.canDelete': true,
  'prices.canView': true,
  'payments.canEdit': true,
};

const person = (code: string, name: string, department: string, phone: string): DemoPerson => ({
  code,
  name,
  department,
  position: null,
  extra: { phone },
  archived: false,
  permissions: {},
});

/** A nhà xe in a customer's address book, its id the data set's own. */
const nhaXe = (at: number, address: string) => ({ id: demoId(700 + at), address });

const CLOTH_CUSTOMER_FIELDS: CustomField[] = [
  text('province', 'Tỉnh/Thành', 'Province/City', true),
  {
    key: 'channel',
    label: { vi: 'Kênh đặt hàng', en: 'Order channel' },
    kind: 'choice',
    options: [
      { value: 'zalo', label: { vi: 'Zalo', en: 'Zalo' } },
      { value: 'phone', label: { vi: 'Điện thoại', en: 'Phone' } },
    ],
    inList: true,
  },
];

const CLOTH: DemoKind = {
  key: 'cloth',
  words:
    'cloth: Quần áo sỉ Thanh Hằng (a wholesale cloth shop: Nhân viên and Giao hàng, no prices)',
  settings: { colour: '#484dae', prices: false },
  staff: {
    base: NO_COMMON,
    departments: [
      { name: 'Nhân viên', permissions: CLOTH_NHAN_VIEN, extra: {} },
      { name: 'Giao hàng', permissions: { 'deliveries.canDeliver': true }, extra: {} },
    ],
    positions: [],
    people: [
      person('NV-002', 'Lê Thị Mỹ Duyên', 'Nhân viên', '0907200002'),
      person('NV-003', 'Phạm Ngọc Trâm', 'Nhân viên', '0907200003'),
      person('NV-004', 'Võ Thanh Tâm', 'Nhân viên', '0907200004'),
      person('NV-005', 'Nguyễn Văn Hùng', 'Giao hàng', '0907200005'),
      person('NV-006', 'Đặng Minh Phúc', 'Giao hàng', '0907200006'),
    ],
  },
  customers: {
    fields: CLOTH_CUSTOMER_FIELDS,
    records: [
      {
        code: 'KH-001',
        name: 'Shop Minh Thư',
        extra: {
          phone: '0907300001',
          address: '45 Nguyễn Trãi, Ninh Kiều, Cần Thơ',
          addresses: [
            nhaXe(1, 'Nhà xe Hưng Phát, Bến xe Miền Tây, 395 Kinh Dương Vương, Bình Tân'),
          ],
          province: 'Cần Thơ',
          channel: 'zalo',
          note: 'Gửi qua nhà xe, báo số vé qua Zalo.',
        },
      },
      {
        code: 'KH-002',
        name: 'Shop Bảo Ngọc',
        extra: {
          phone: '0907300002',
          address: '18 Hà Huy Giáp, Biên Hòa, Đồng Nai',
          addresses: [nhaXe(2, 'Nhà xe Đồng Tâm, Bến xe Miền Đông, 292 Đinh Bộ Lĩnh, Bình Thạnh')],
          province: 'Đồng Nai',
          channel: 'zalo',
        },
      },
      {
        code: 'KH-003',
        name: 'Cửa hàng Thùy Dương',
        extra: {
          phone: '0907300003',
          address: '27 Lê Hồng Phong, Vũng Tàu',
          addresses: [nhaXe(3, 'Nhà xe Đồng Tâm, Bến xe Miền Đông, 292 Đinh Bộ Lĩnh, Bình Thạnh')],
          province: 'Bà Rịa - Vũng Tàu',
          channel: 'phone',
        },
      },
      {
        code: 'KH-004',
        name: 'Shop Kim Chi',
        extra: {
          phone: '0907300004',
          address: '9 Trần Hưng Đạo, Long Xuyên, An Giang',
          addresses: [
            nhaXe(4, 'Nhà xe Hưng Phát, Bến xe Miền Tây, 395 Kinh Dương Vương, Bình Tân'),
          ],
          province: 'An Giang',
          channel: 'phone',
        },
      },
      {
        code: 'KH-005',
        name: 'Shop Hồng Nhung',
        extra: {
          phone: '0907300005',
          address: '112 Quang Trung, Gò Vấp, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'KH-006',
        name: 'Sạp Tư Liên',
        extra: {
          phone: '0907300006',
          address: 'Sạp 214, chợ Bà Chiểu, Bình Thạnh, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
          note: 'Lấy hàng ở cửa, chiều.',
        },
      },
    ],
  },
  products: {
    fields: [text('size', 'Size', 'Size', true), text('colour', 'Màu', 'Colour', false)],
    records: [
      ['SP-001', 'Áo thun cotton cổ tròn', 'ri', 'S-M-L-XL', 'Trắng, đen, xám'],
      ['SP-002', 'Áo sơ mi nữ tay dài', 'ri', 'S-M-L-XL', 'Trắng, xanh nhạt'],
      ['SP-003', 'Quần jean nữ ống suông', 'ri', 'S-M-L-XL', 'Xanh đậm'],
      ['SP-004', 'Quần tây nam', 'ri', 'S-M-L-XL', 'Đen, xám đậm'],
      ['SP-005', 'Quần short kaki nam', 'ri', 'S-M-L-XL', 'Be, rêu'],
      ['SP-006', 'Đầm suông họa tiết', 'cái', 'Free size', 'Hoa nhí'],
      ['SP-007', 'Áo khoác dù hai lớp', 'cái', 'M-L-XL', 'Đen, xanh than'],
      ['SP-008', 'Đồ bộ mặc nhà', 'bộ', 'Free size', 'Pastel'],
    ].map(([code, name, unit, size, colour]) => ({
      code,
      name,
      unit,
      stocked: false,
      extra: { size, colour },
    })),
  },
  flow: {
    config: {
      kinds: {
        order: {
          statuses: [
            {
              key: 'confirmed',
              stage: 'confirmed',
              word: { vi: 'Chờ soạn hàng', en: 'To prepare' },
            },
            {
              key: 'prepared',
              stage: 'confirmed',
              word: { vi: 'Đã soạn hàng', en: 'Prepared' },
              act: { vi: 'Soạn xong', en: 'Prepared' },
            },
            { key: 'on-the-way', stage: 'confirmed', word: { vi: 'Đang giao', en: 'On its way' } },
            { key: 'fulfilled', stage: 'fulfilled', word: { vi: 'Hoàn tất', en: 'Done' } },
          ],
          moves: DEMO_WAREHOUSE.kinds.order.moves,
          confirmFirst: true,
        },
        request: DEMO_OWN_STATUSES.kinds.request,
      },
      rules: DEMO_WAREHOUSE.rules,
    },
    turns: {
      'order/confirmed': 'Nhân viên',
      'order/prepared': 'Nhân viên',
      'order/on-the-way': 'Giao hàng',
    },
  },
};

/** The kinds, in the order `pnpm seed` offers them: `demo` first. A new kind is one more entry. */
export const DEMO_KINDS: readonly DemoKind[] = [DEMO, CLOTH];

/** The kind a word names, none where it names none. */
export const demoKindOf = (key: string): DemoKind | undefined =>
  DEMO_KINDS.find((kind) => kind.key === key);
