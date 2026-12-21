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
    /** The first "Nhập hàng" of a stocked product, by its code: whole units in the product's own unit. A product not named holds no figures. */
    start: Record<string, number>;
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
  products: { fields: DEMO_PRODUCT_FIELDS, records: DEMO_PRODUCTS, start: {} },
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

const person = (
  code: string,
  name: string,
  department: string,
  phone: string,
  position: string | null = null,
): DemoPerson => ({
  code,
  name,
  department,
  position,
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

/** The steps of a shop that prepares an order, then hands it to the drivers: the preparing step, the prepared one and the press that
 * makes it, in the shop's words. The turns and the note's steps are the same in every such shop. */
type Word = { vi: string; en: string };

const shopFlow = (
  preparing: Word,
  prepared: Word,
  act: Word,
  /** Whose turn each step is, by department, and where the order's goods are at each step (none: the shop keeps no stock). */
  own: { turns?: Record<string, string>; goods?: Record<string, string> } = {},
): DemoFlow => ({
  config: {
    kinds: {
      order: {
        statuses: [
          { key: 'confirmed', stage: 'confirmed', word: preparing },
          { key: 'prepared', stage: 'confirmed', word: prepared, act },
          { key: 'on-the-way', stage: 'confirmed', word: { vi: 'Đang giao', en: 'On its way' } },
          { key: 'fulfilled', stage: 'fulfilled', word: { vi: 'Hoàn tất', en: 'Done' } },
        ],
        moves: DEMO_WAREHOUSE.kinds.order.moves,
        ...(own.goods === undefined ? {} : { goods: own.goods }),
        confirmFirst: true,
      },
      request: DEMO_OWN_STATUSES.kinds.request,
    },
    rules: DEMO_WAREHOUSE.rules,
  },
  turns: own.turns ?? {
    'order/confirmed': 'Nhân viên',
    'order/prepared': 'Nhân viên',
    'order/on-the-way': 'Giao hàng',
  },
});

/** The cloth shop's steps, in its own words: an order is a draft, confirmed ("Xác nhận") into "Chờ soạn hàng", prepared ("Soạn")
 * into "Có hàng", then given ("Giao") to a driver, which is "Đang giao"; a note is a draft, started ("Bắt đầu giao") into "Đang giao", then delivered ("Đã giao"). */
const CLOTH_FLOW: DemoFlow = {
  config: {
    kinds: {
      order: {
        statuses: [
          { key: 'draft', stage: 'draft', word: { vi: 'Nháp', en: 'Draft' } },
          {
            key: 'confirmed',
            stage: 'confirmed',
            word: { vi: 'Chờ soạn hàng', en: 'To prepare' },
            act: { vi: 'Xác nhận', en: 'Confirm' },
          },
          {
            key: 'prepared',
            stage: 'confirmed',
            word: { vi: 'Có hàng', en: 'Ready' },
            act: { vi: 'Soạn', en: 'Prepare' },
          },
          {
            key: 'on-the-way',
            stage: 'confirmed',
            word: { vi: 'Đang giao', en: 'On its way' },
            act: { vi: 'Giao', en: 'Deliver' },
          },
          {
            key: 'fulfilled',
            stage: 'fulfilled',
            word: { vi: 'Hoàn tất', en: 'Done' },
            act: { vi: 'Đã giao', en: 'Delivered' },
          },
        ],
        moves: [
          ['confirmed', 'prepared'],
          ['prepared', 'on-the-way'],
          ['on-the-way', 'prepared'],
        ],
        confirmFirst: true,
        given: 'on-the-way',
        officeDelivered: true,
      },
      request: {
        statuses: [
          { key: 'waiting', stage: 'waiting', word: { vi: 'Nháp', en: 'Draft' } },
          {
            key: 'picked-up',
            stage: 'waiting',
            word: { vi: 'Đang giao', en: 'On its way' },
            colour: 'hue-3',
            act: { vi: 'Bắt đầu giao', en: 'Start delivery' },
            actColour: 'hue-3',
          },
          {
            key: 'delivered',
            stage: 'delivered',
            word: { vi: 'Đã giao', en: 'Delivered' },
            act: { vi: 'Đã giao', en: 'Delivered' },
          },
        ],
        moves: [['waiting', 'picked-up']],
      },
    },
    rules: DEMO_OWN_STATUSES.rules
      .filter((rule) => rule.key !== 'back-to-wait' && rule.key !== 'on-its-way')
      .map((rule) =>
        rule.key === 'cancelled-frees'
          ? { ...rule, then: { link: 'order', status: 'prepared' } }
          : rule,
      ),
  },
  turns: {
    'order/confirmed': 'Nhân viên',
    'order/prepared': 'Nhân viên',
    'order/on-the-way': 'Giao hàng',
  },
};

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
    fields: [
      {
        key: 'size',
        label: { vi: 'Size', en: 'Size' },
        kind: 'choices',
        options: ['S', 'M', 'L', 'XL', '2XL'].map((size) => ({
          value: size,
          label: { vi: size, en: size },
        })),
        inList: true,
      },
      {
        key: 'colour',
        label: { vi: 'Màu', en: 'Colour' },
        kind: 'words',
        options: [],
        inList: false,
      },
    ],
    records: [
      [
        'SP-001',
        'Áo thun cotton cổ tròn',
        'ri',
        ['S', 'M', 'L', 'XL', '2XL'],
        ['Trắng', 'Đen', 'Xám'],
      ],
      ['SP-002', 'Áo sơ mi nữ tay dài', 'ri', ['S', 'M', 'L', 'XL'], ['Trắng', 'Xanh nhạt']],
      ['SP-003', 'Quần jean nữ ống suông', 'ri', ['S', 'M', 'L', 'XL'], ['Xanh đậm', 'Xanh nhạt']],
      ['SP-004', 'Quần tây nam', 'ri', ['S', 'M', 'L', 'XL'], ['Đen', 'Xám đậm']],
      ['SP-005', 'Quần short kaki nam', 'ri', ['S', 'M', 'L', 'XL'], ['Be', 'Rêu']],
      ['SP-006', 'Đầm suông họa tiết', 'cái', ['M', 'L'], ['Hoa nhí xanh', 'Hoa nhí đỏ']],
      ['SP-007', 'Áo khoác dù hai lớp', 'cái', ['M', 'L', 'XL', '2XL'], ['Đen', 'Xanh than']],
      ['SP-008', 'Đồ bộ mặc nhà', 'bộ', ['L', 'XL', '2XL'], ['Hồng', 'Xanh mint', 'Vàng']],
    ].map(([code, name, unit, size, colour]) => ({
      code: code as string,
      name: name as string,
      unit: unit as string,
      stocked: false,
      extra: { size, colour },
    })),
    start: {},
  },
  flow: CLOTH_FLOW,
};

/** A flower shop: Nhân viên arrange and take the orders, Giao hàng deliver and collect the cash; only the owner closes a driver's day and records a payment. */
const FLOWERS_NHAN_VIEN: PermissionLayer = {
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
  'deliveries.canDelete': true,
  'prices.canView': true,
};

const priced = (code: string, name: string, unit: string, price: number, size?: string) => ({
  code,
  name,
  unit,
  price,
  stocked: false,
  extra: size === undefined ? {} : { size },
});

const FLOWERS: DemoKind = {
  key: 'flowers',
  words:
    'flowers: Tiệm hoa Mộc Lan (a flower shop: Nhân viên and Giao hàng, prices on, drivers collect the cash)',
  settings: { colour: '#863b70', prices: true },
  staff: {
    base: NO_COMMON,
    departments: [
      { name: 'Nhân viên', permissions: FLOWERS_NHAN_VIEN, extra: {} },
      { name: 'Giao hàng', permissions: { 'deliveries.canDeliver': true }, extra: {} },
    ],
    positions: [],
    people: [
      person('NV-002', 'Huỳnh Kim Ngân', 'Nhân viên', '0908200002'),
      person('NV-003', 'Trương Bảo Vy', 'Nhân viên', '0908200003'),
      person('NV-004', 'Lý Quốc Bảo', 'Giao hàng', '0908200004'),
      person('NV-005', 'Phan Văn Tài', 'Giao hàng', '0908200005'),
    ],
  },
  customers: {
    fields: [
      {
        key: 'channel',
        label: { vi: 'Kênh', en: 'Channel' },
        kind: 'choice',
        options: [
          { value: 'facebook', label: { vi: 'Facebook', en: 'Facebook' } },
          { value: 'tiktok', label: { vi: 'TikTok', en: 'TikTok' } },
          { value: 'zalo', label: { vi: 'Zalo', en: 'Zalo' } },
          { value: 'phone', label: { vi: 'Điện thoại', en: 'Phone' } },
        ],
        inList: true,
      },
    ],
    records: [
      {
        code: 'KH-001',
        name: 'Công ty TNHH Sao Việt',
        extra: {
          phone: '0908300001',
          address: '72 Lê Thánh Tôn, Bến Nghé, Quận 1, TP. Hồ Chí Minh',
          channel: 'phone',
          note: 'Hoa lễ tân mỗi tuần, nhận trước 9 giờ.',
        },
      },
      {
        code: 'KH-002',
        name: 'Nhà hàng Hương Sen',
        extra: {
          phone: '0908300002',
          address: '15 Nguyễn Văn Trỗi, Phú Nhuận, TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'KH-003',
        name: 'Quán cà phê Mộc',
        extra: {
          phone: '0908300003',
          address: '203 Phan Xích Long, Phú Nhuận, TP. Hồ Chí Minh',
          channel: 'facebook',
        },
      },
      {
        code: 'KH-004',
        name: 'Spa Ngọc Bích',
        extra: {
          phone: '0908300004',
          address: '88 Trần Não, Bình An, Thủ Đức, TP. Hồ Chí Minh',
          channel: 'tiktok',
        },
      },
      {
        code: 'KH-005',
        name: 'Chị Thảo (khách quen)',
        extra: {
          phone: '0908300005',
          address: '31/4 Bùi Viện, Phạm Ngũ Lão, Quận 1, TP. Hồ Chí Minh',
          channel: 'facebook',
          note: 'Hay đặt hoa sinh nhật, gọi trước khi giao.',
        },
      },
    ],
  },
  products: {
    fields: [
      {
        key: 'size',
        label: { vi: 'Kích cỡ', en: 'Size' },
        kind: 'choice',
        options: [
          { value: 'small', label: { vi: 'Nhỏ', en: 'Small' } },
          { value: 'medium', label: { vi: 'Vừa', en: 'Medium' } },
          { value: 'large', label: { vi: 'Lớn', en: 'Large' } },
        ],
        inList: true,
      },
    ],
    records: [
      priced('SP-001', 'Bó hồng đỏ 20 bông', 'bó', 450_000, 'medium'),
      priced('SP-002', 'Bó tulip 10 bông', 'bó', 850_000, 'medium'),
      priced('SP-003', 'Giỏ hoa sinh nhật', 'giỏ', 650_000, 'medium'),
      priced('SP-004', 'Lẵng hoa khai trương hai tầng', 'lẵng', 1_800_000, 'large'),
      priced('SP-005', 'Bình hoa để bàn', 'bình', 550_000, 'small'),
      priced('SP-006', 'Hoa cưới cầm tay', 'bó', 1_200_000, 'small'),
      priced('DV-001', 'Phí giao hàng nội thành', 'chuyến', 30_000),
    ],
    start: {},
  },
  flow: shopFlow(
    { vi: 'Chờ cắm hoa', en: 'To arrange' },
    { vi: 'Đã cắm xong', en: 'Arranged' },
    { vi: 'Cắm xong', en: 'Arranged' },
  ),
};

/** A hardware shop: four departments (Kinh doanh sells, Kế toán takes the money, Kho keeps the goods, Giao hàng delivers), a position Quản lý in each, stock kept, an order's goods held at "Chờ kho" and out at "Đang giao". */
const HARDWARE_KINH_DOANH: PermissionLayer = {
  'customers.canView': true,
  'customers.canCreate': true,
  'customers.canEdit': true,
  'products.canView': true,
  'orders.canView': true,
  'orders.canCreate': true,
  'orders.canEdit': true,
  'orders.canDelete': true,
  'deliveries.canView': true,
  'deliveries.canDelete': true,
  'prices.canView': true,
};

const HARDWARE_KE_TOAN: PermissionLayer = {
  'customers.canView': true,
  'products.canView': true,
  'orders.canView': true,
  'deliveries.canView': true,
  'deliveries.canEdit': true,
  'prices.canView': true,
  'payments.canEdit': true,
};

const HARDWARE_KHO: PermissionLayer = {
  'products.canView': true,
  'products.canEdit': true,
  'orders.canView': true,
  'orders.canEdit': true,
  'deliveries.canView': true,
};

/** A stocked, priced product: its starting stock is in `HARDWARE_START`. */
const stocked = (
  code: string,
  name: string,
  unit: string,
  price: number,
  brand: string,
  spec: string,
) => ({ code, name, unit, price, stocked: true, extra: { brand, spec } });

const HARDWARE_PRODUCTS = [
  stocked('SP-001', 'Ống nhựa PVC phi 21', 'cây', 28_000, 'Bình Minh', 'Dài 4 m, dày 1,6 mm'),
  stocked('SP-002', 'Co nhựa PVC phi 21', 'cái', 3_000, 'Bình Minh', 'Co 90 độ'),
  stocked(
    'SP-003',
    'Dây điện đôi 2 x 1,5 mm²',
    'cuộn 100 m',
    850_000,
    'Cadivi',
    'Ruột đồng, bọc PVC',
  ),
  stocked('SP-004', 'Ổ cắm ba lỗ', 'cái', 45_000, 'Điện Quang', '10 A, có dây nối đất'),
  stocked('SP-005', 'Bóng đèn LED 12 W', 'cái', 39_000, 'Rạng Đông', 'Ánh sáng trắng, đui E27'),
  stocked('SP-006', 'Sơn nước nội thất 18 L', 'thùng', 1_450_000, 'Dulux', 'Màu trắng mờ'),
  stocked('SP-007', 'Vít bắn tôn 5 cm', 'hộp', 65_000, 'Tân Phát', 'Hộp 500 con'),
  stocked('SP-008', 'Băng keo điện', 'cuộn', 8_000, 'Nano', 'Rộng 1,9 cm, đen'),
  stocked('SP-009', 'Kìm điện', 'cái', 120_000, 'Asaki', 'Cán bọc cao su, 8 inch'),
  stocked('SP-010', 'Búa đinh', 'cái', 95_000, 'Stanley', 'Cán gỗ, 500 g'),
];

const HARDWARE: DemoKind = {
  key: 'hardware',
  words:
    'hardware: Vật tư Kim khí Tân Phát (a hardware shop: Kinh doanh, Kế toán, Kho and Giao hàng, prices on, stock kept)',
  settings: { colour: '#854a00', prices: true },
  staff: {
    base: NO_COMMON,
    departments: [
      { name: 'Kinh doanh', permissions: HARDWARE_KINH_DOANH, extra: {} },
      { name: 'Kế toán', permissions: HARDWARE_KE_TOAN, extra: {} },
      { name: 'Kho', permissions: HARDWARE_KHO, extra: {} },
      { name: 'Giao hàng', permissions: { 'deliveries.canDeliver': true }, extra: {} },
    ],
    positions: [
      {
        name: 'Quản lý',
        permissions: { 'staff.canView': true, 'staff.canCreate': true, 'staff.canEdit': true },
        extra: {},
      },
      { name: 'Nhân viên', permissions: {}, extra: {} },
    ],
    people: [
      person('NV-002', 'Bùi Thị Hồng', 'Kinh doanh', '0909200002', 'Quản lý'),
      person('NV-003', 'Ngô Văn Lợi', 'Kinh doanh', '0909200003', 'Nhân viên'),
      person('NV-004', 'Tạ Thu Trang', 'Kinh doanh', '0909200004', 'Nhân viên'),
      person('NV-005', 'Mai Thu Hà', 'Kế toán', '0909200005', 'Quản lý'),
      person('NV-006', 'Đinh Ngọc Ánh', 'Kế toán', '0909200006', 'Nhân viên'),
      person('NV-007', 'Hồ Văn Sang', 'Kho', '0909200007', 'Quản lý'),
      person('NV-008', 'Lâm Văn Tú', 'Kho', '0909200008', 'Nhân viên'),
      person('NV-009', 'Châu Minh Khoa', 'Kho', '0909200009', 'Nhân viên'),
      person('NV-010', 'Dương Văn Tấn', 'Giao hàng', '0909200010', 'Nhân viên'),
      person('NV-011', 'Cao Văn Lực', 'Giao hàng', '0909200011', 'Nhân viên'),
      person('NV-012', 'Triệu Quang Huy', 'Giao hàng', '0909200012', 'Nhân viên'),
    ],
  },
  customers: {
    fields: [
      {
        key: 'group',
        label: { vi: 'Nhóm khách hàng', en: 'Customer group' },
        kind: 'choice',
        options: [
          { value: 'tradesman', label: { vi: 'Thợ', en: 'Tradesman' } },
          { value: 'contractor', label: { vi: 'Nhà thầu', en: 'Contractor' } },
          { value: 'dealer', label: { vi: 'Đại lý', en: 'Dealer' } },
          { value: 'retail', label: { vi: 'Khách lẻ', en: 'Retail' } },
        ],
        inList: true,
      },
      text('taxCode', 'Mã số thuế', 'Tax code', false),
    ],
    records: [
      {
        code: 'KH-001',
        name: 'Anh Tư thợ điện',
        extra: {
          phone: '0909300001',
          address: '56 Lê Văn Việt, Hiệp Phú, Thủ Đức, TP. Hồ Chí Minh',
          group: 'tradesman',
          note: 'Lấy hàng buổi sáng, hay mua dây điện và ổ cắm.',
        },
      },
      {
        code: 'KH-002',
        name: 'Công ty Xây dựng Phú Hưng',
        extra: {
          phone: '0909300002',
          address: '120 Nguyễn Duy Trinh, Bình Trưng Tây, Thủ Đức, TP. Hồ Chí Minh',
          group: 'contractor',
          taxCode: '0312345678',
          note: 'Giao tới công trình, gọi thủ kho trước.',
        },
      },
      {
        code: 'KH-003',
        name: 'Nhà thầu Minh Khang',
        extra: {
          phone: '0909300003',
          address: '34 Quang Trung, Gò Vấp, TP. Hồ Chí Minh',
          group: 'contractor',
          taxCode: '0313456789',
        },
      },
      {
        code: 'KH-004',
        name: 'Đại lý Điện nước Tấn Lộc',
        extra: {
          phone: '0909300004',
          address: '210 Quốc lộ 1A, Bình Hưng Hòa, Bình Tân, TP. Hồ Chí Minh',
          group: 'dealer',
          taxCode: '0314567890',
          note: 'Lấy số lượng lớn, thanh toán chuyển khoản.',
        },
      },
      {
        code: 'KH-005',
        name: 'Cô Ba sửa nhà',
        extra: {
          phone: '0909300005',
          address: '15/2 Phan Văn Trị, Gò Vấp, TP. Hồ Chí Minh',
          group: 'retail',
        },
      },
      {
        code: 'KH-006',
        name: 'Trường Mầm non Hoa Sen',
        extra: {
          phone: '0909300006',
          address: '8 Đường số 7, Tân Phú, Quận 7, TP. Hồ Chí Minh',
          group: 'retail',
          taxCode: '0315678901',
          note: 'Giao giờ hành chính, cổng sau.',
        },
      },
    ],
  },
  products: {
    fields: [
      text('brand', 'Thương hiệu', 'Brand', true),
      text('spec', 'Quy cách', 'Specification', false),
    ],
    records: [
      ...HARDWARE_PRODUCTS,
      {
        code: 'DV-001',
        name: 'Phí giao hàng theo chuyến',
        unit: 'chuyến',
        price: 100_000,
        stocked: false,
        extra: {},
      },
    ],
    start: {
      'SP-001': 200,
      'SP-002': 500,
      'SP-003': 30,
      'SP-004': 120,
      'SP-005': 200,
      'SP-006': 25,
      'SP-007': 60,
      'SP-008': 300,
      'SP-009': 40,
      'SP-010': 35,
    },
  },
  flow: shopFlow(
    DEMO_WAREHOUSE.kinds.order.statuses[0].word,
    DEMO_WAREHOUSE.kinds.order.statuses[1].word,
    { vi: 'Soạn xong', en: 'Prepared' },
    {
      turns: {
        'order/confirmed': 'Kho',
        'order/prepared': 'Kinh doanh',
        'order/on-the-way': 'Giao hàng',
      },
      goods: DEMO_WAREHOUSE.kinds.order.goods,
    },
  ),
};

/** The kinds, in the order `pnpm seed` offers them: `demo` first. A new kind is one more entry. */
export const DEMO_KINDS: readonly DemoKind[] = [DEMO, CLOTH, FLOWERS, HARDWARE];

/** The kind a word names, none where it names none. */
export const demoKindOf = (key: string): DemoKind | undefined =>
  DEMO_KINDS.find((kind) => kind.key === key);
