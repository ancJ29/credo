import { CREDO_COLOUR, type TenantConfig } from './config';
import {
  DEMO_CONFIG,
  DEMO_CUSTOMER_FIELDS,
  DEMO_CUSTOMERS,
  DEMO_EMPLOYEES,
  DEMO_MORE_EMPLOYEES,
  DEMO_PRODUCT_FIELDS,
  DEMO_PRODUCTS,
  DEMO_STAFF_SETUP,
  DEMO_WAREHOUSE_LINE,
  demoId,
} from './demo';
import type { CustomField } from './fields';
import { hueOfSlot } from './flow-config';
import type { Line } from './line';
import type { Customer, Product } from './lists';
import { PERMISSIONS, type PermissionLayer } from './permissions';
import type { Presses } from './presses';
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

/** The steps of a kind: its line, who presses the steps it limits, and the department whose hue each of the
 * order's steps takes. Both name a department by its name, not by the id the server mints: `presses` by the step
 * a press leads to, `hues` by `order/` and the step's key on the line. */
export type DemoFlow = {
  line: Line;
  presses: Record<string, string>;
  hues: Record<string, string>;
};

/** A kind's steps as a company with these departments saves them: each name its department's id and hue.
 * `missing` are the departments named that the company does not hold, a name matched trimmed. */
export function demoSteps(
  flow: DemoFlow,
  departments: readonly { id?: string | undefined; name: string; colourSlot: number }[],
): { line: Line; presses: Presses; missing: string[] } {
  const held = (name: string | undefined) => departments.find((one) => one.name.trim() === name);
  const named = [...new Set([...Object.values(flow.presses), ...Object.values(flow.hues)])];
  /** A step's look in its department's hue, where it takes one. */
  const hued = <Step extends object>(look: Step, key: string): Step => {
    const unit = held(flow.hues[`order/${key}`]);
    return unit === undefined ? look : { ...look, colour: hueOfSlot(unit.colourSlot) };
  };
  const { confirmed, steps, given, left } = flow.line;
  return {
    line: {
      ...flow.line,
      ...(confirmed ? { confirmed: hued(confirmed, 'confirmed') } : {}),
      steps: steps.map((step) => hued(step, step.key)),
      ...(given?.order ? { given: { ...given, order: hued(given.order, 'given') } } : {}),
      ...(left?.order ? { left: { ...left, order: hued(left.order, 'left') } } : {}),
    },
    presses: Object.fromEntries(
      Object.entries(flow.presses).flatMap(([step, name]) => {
        const id = held(name)?.id;
        return id === undefined ? [] : [[step, { departments: [id], people: [], without: [] }]];
      }),
    ),
    missing: named.filter((name) => held(name) === undefined),
  };
}

export type DemoKind = {
  /** What `--kind` says. */
  key: string;
  /** The question's words, one line. */
  words: string;
  /** The company's own settings a kind sets where the company has not chosen: its colour, whether a price is required, and
   * any other it names, left out for a kind that does not use it. Not among them: the name and the look beside the colour,
   * the languages, the stock (the seed's stock area) and Đối soát (`reconcile` below). */
  settings: Required<Pick<TenantConfig, 'colour' | 'prices'>> &
    Omit<
      TenantConfig,
      | 'name'
      | 'formattedName'
      | 'description'
      | 'markLetters'
      | 'colour'
      | 'whiteHeader'
      | 'whiteMenu'
      | 'menuIcons'
      | 'languages'
      | 'defaultLanguage'
      | 'prices'
      | 'stock'
      | 'reconcile'
    >;
  staff: {
    /** Quyền chung: what every person of the company may do, the lowest layer. */
    base: PermissionLayer;
    departments: DemoUnit[];
    positions: DemoUnit[];
    people: DemoPerson[];
    /** The department the company's owner is put in, by name, where they stand in none; left out, the owner is left as they are. */
    owner?: string;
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
  /** The company's own fields of its orders and of its delivery notes, laid down where the company holds none; left out for a
   * kind with none. */
  documents?: { orders?: CustomField[]; deliveries?: CustomField[] };
  /** Its own steps; none, a kind that keeps credo's. */
  flow: DemoFlow | null;
  /** The office closes its drivers' days (Cài đặt › Đối soát): a company made from now on starts with it off, and the seed turns it on for a kind that says so. */
  reconcile?: true;
  /** The days behind a shop of the local copy, made as it is made, as if its people had worked in it; none, a kind that starts with none.
   * Read by `scripts` alone: `pnpm seed` writes nothing of it. */
  days?: {
    /** How many days back, today included. */
    back: number;
    /** The fewest and the most orders written a day. */
    perDay: [number, number];
    /** How often a delivery comes 1, 2, 3 days (and so on) after its order is written, as shares. */
    lead: number[];
    /** Who writes the orders and who drives them, by department. */
    writers: string;
    drivers: string;
    /** The products' own fields a line's quantity is written out by, in the order's note. */
    note: { sizes: string; colours: string };
    /** The customers these days need beside the entry's own. */
    customers: Pick<Customer, 'code' | 'name' | 'extra'>[];
    /** Orders written beside the planned ones, all of yesterday and after them: given to a driver and never set off, so
     * that there is always something waiting to work on; none for a kind that says nothing of it. */
    ready?: {
      /** One more customer, whom the planned days never draw. */
      customer: Pick<Customer, 'code' | 'name' | 'extra'>;
      /** The notes for today and for the next day: each list to one driver. */
      today: ReadyOrder[];
      next: ReadyOrder[];
      /** One order sent with a carrier by the owner and not delivered. */
      carried?: {
        customer: string;
        carrier: string;
        code: string;
        order?: Record<string, unknown>;
      };
    };
    /** A line's quantity, a multiple of five, each with its weight; its figures by size and colour then read as a size run of
     * fives, a product of one size written by colour alone. Left out, any quantity of a small run. */
    quantities?: [quantity: number, weight: number][];
    /** How much oftener a product is ordered, by its code; one not named weighs 1. */
    popular?: Record<string, number>;
    /** Who orders: how much oftener a customer does, by code (1 where not named), and those who order at most once in so many
     * days, each on their own day. No customer then orders twice on one written day. Left out, the first eight order oftener. */
    buyers?: { often: Record<string, number>; every: Record<string, number> };
    /** Values of the company's own fields of an order, by the field's key, each with its weight. */
    orderFields?: Record<string, [value: string, weight: number][]>;
    /** Each order says the day it is meant to be delivered on, as it is written. */
    promised?: true;
    /** The delivery note's own field holding its number of parcels, and the pieces one parcel holds. */
    parcels?: { field: string; pieces: number };
    /** Short remarks, each said on a share of them: in an order's note, and in the note left for the driver of a delivery to a
     * door or to a saved place of the customer's. */
    remarks?: Record<'order' | 'door' | 'place', { share: number; words: string[] }>;
    /** An urgent order is delivered the next day at the latest. */
    urgentNextDay?: true;
    /** The reasons for a delivery not made that are said at a saved place, the others at a door. */
    placeReasons?: string[];
  };
};

/** One ready order: its customer by code, whether it is urgent, the values of the company's own fields on it (`order`) and
 * on its delivery note (`delivery`), and the note left for its driver. */
export type ReadyOrder = {
  customer: string;
  urgent?: true;
  order?: Record<string, unknown>;
  delivery?: Record<string, unknown>;
  driverNote?: string;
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
  reconcile: true,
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
      { value: 'facebook', label: { vi: 'Facebook', en: 'Facebook' } },
      { value: 'walkin', label: { vi: 'Đến sạp', en: 'Walk-in' } },
    ],
    inList: true,
  },
];

/** The line of a shop that prepares an order, then hands it to the drivers: the preparing step, the prepared one and the press that
 * makes it, in the shop's words. The note's steps are the same in every such shop. */
type Word = { vi: string; en: string };
const ON_ITS_WAY: Word = { vi: 'Đang giao', en: 'On its way' };
const DONE: Word = { vi: 'Hoàn tất', en: 'Done' };

const shopFlow = (
  preparing: Word,
  prepared: Word,
  act: Word,
  /** Who presses and each step's hue, where they are not a shop's of the people who sell and the drivers, and when the order's goods are held and leave (none: the shop keeps no stock). */
  own: {
    presses?: Record<string, string>;
    hues?: Record<string, string>;
    stock?: Line['stock'];
  } = {},
): DemoFlow => ({
  line: {
    confirmed: { word: preparing },
    steps: [{ key: 'prepared', word: prepared, act }],
    given: { note: { word: { vi: 'Chờ lấy hàng', en: 'To pick up' } } },
    left: {
      note: {
        word: ON_ITS_WAY,
        act: { vi: 'Đã lấy hàng', en: 'Picked up' },
        colour: 'hue-3',
      },
      order: { word: ON_ITS_WAY },
    },
    delivered: { order: { word: DONE } },
    ...(own.stock === undefined ? {} : { stock: own.stock }),
  },
  // the prepared step and the give are the sellers'
  presses: own.presses ?? {
    'order/prepared': 'Nhân viên',
    'request/waiting': 'Nhân viên',
  },
  hues: own.hues ?? {
    'order/confirmed': 'Nhân viên',
    'order/prepared': 'Nhân viên',
    'order/left': 'Giao hàng',
  },
});

/** The cloth shop's steps, in its own words: an order is a draft, confirmed ("Xác nhận") into "Chờ soạn hàng", prepared ("Soạn")
 * into "Có hàng", then given ("Giao") to a driver, which is "Đang giao"; a note is a draft, started ("Bắt đầu giao") into "Đang giao", then delivered ("Đã giao"). */
const CLOTH_FLOW: DemoFlow = {
  line: {
    draft: { word: { vi: 'Nháp', en: 'Draft' } },
    confirmed: {
      word: { vi: 'Chờ soạn hàng', en: 'To prepare' },
      act: { vi: 'Xác nhận', en: 'Confirm' },
    },
    steps: [
      { key: 'prepared', word: { vi: 'Có hàng', en: 'Ready' }, act: { vi: 'Soạn', en: 'Prepare' } },
    ],
    given: {
      note: { word: { vi: 'Nháp', en: 'Draft' }, act: { vi: 'Giao', en: 'Deliver' } },
      order: { word: ON_ITS_WAY },
    },
    left: {
      note: {
        word: ON_ITS_WAY,
        act: { vi: 'Bắt đầu giao', en: 'Start delivery' },
        colour: 'hue-3',
      },
    },
    delivered: {
      note: { word: { vi: 'Đã giao', en: 'Delivered' }, act: { vi: 'Đã giao', en: 'Delivered' } },
      order: { word: DONE, act: { vi: 'Đã giao', en: 'Delivered' } },
    },
  },
  presses: {
    'order/prepared': 'Nhân viên',
    'request/waiting': 'Nhân viên',
    // who of the office may report a delivery in the driver's place
    'request/delivered': 'Nhân viên',
  },
  hues: {
    'order/confirmed': 'Nhân viên',
    'order/prepared': 'Nhân viên',
    'order/given': 'Giao hàng',
  },
};

const CLOTH: DemoKind = {
  key: 'cloth',
  words:
    'cloth: Quần áo sỉ Thanh Hằng (a wholesale cloth shop: Nhân viên and Giao hàng, no prices)',
  settings: { colour: '#484dae', prices: false },
  reconcile: true,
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
        code: 'SHOP-MINH-THU',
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
        code: 'SHOP-BAO-NGOC',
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
        code: 'CH-THUY-DUONG',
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
        code: 'SHOP-KIM-CHI',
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
        code: 'SHOP-HONG-NHUNG',
        name: 'Shop Hồng Nhung',
        extra: {
          phone: '0907300005',
          address: '112 Quang Trung, Gò Vấp, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-TU-LIEN',
        name: 'Sạp Tư Liên',
        extra: {
          phone: '0907300006',
          address: 'Sạp 214, chợ Bà Chiểu, Bình Thạnh, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
          note: 'Lấy hàng ở cửa, chiều.',
        },
      },
      {
        code: 'SHOP-THAO-VY',
        name: 'Shop Thảo Vy',
        extra: {
          phone: '0907300007',
          address: '88 Mậu Thân, Ninh Kiều, Cần Thơ',
          addresses: [nhaXe(7, 'Nhà xe Phương Trang, 395 Kinh Dương Vương, Bình Tân')],
          province: 'Cần Thơ',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-NGOC-ANH',
        name: 'Cửa hàng Ngọc Ánh',
        extra: {
          phone: '0907300008',
          address: '154 Lý Thường Kiệt, TP. Mỹ Tho, Tiền Giang',
          addresses: [nhaXe(8, 'Nhà xe Thịnh Phát, Bến xe Miền Tây, Bình Tân')],
          province: 'Tiền Giang',
          channel: 'phone',
          note: 'Ưu tiên gửi chuyến sáng.',
        },
      },
      {
        code: 'SAP-CHIN-HANH',
        name: 'Sạp Chín Hạnh',
        extra: {
          phone: '0907300009',
          address: 'Sạp 108, chợ An Đông, Quận 5, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'walkin',
        },
      },
      {
        code: 'SHOP-KHANH-LINH',
        name: 'Shop Khánh Linh',
        extra: {
          phone: '0907300010',
          address: '219 Đại lộ Bình Dương, Thủ Dầu Một, Bình Dương',
          province: 'Bình Dương',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-MAI-PHUONG',
        name: 'Shop Mai Phương',
        extra: {
          phone: '0907300011',
          address: '63 Nguyễn Huệ, TP. Vĩnh Long, Vĩnh Long',
          addresses: [nhaXe(11, 'Nhà xe Kim Mã, Bến xe Miền Tây, Bình Tân')],
          province: 'Vĩnh Long',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-THANH-TRUC',
        name: 'Cửa hàng Thanh Trúc',
        extra: {
          phone: '0907300012',
          address: '302 Trần Phú, TP. Đà Lạt, Lâm Đồng',
          addresses: [nhaXe(12, 'Nhà xe Thành Bưởi, 266 Lê Hồng Phong, Quận 5')],
          province: 'Lâm Đồng',
          channel: 'phone',
          note: 'Đóng bao nilon chống ẩm.',
        },
      },
      {
        code: 'SHOP-YEN-NHI',
        name: 'Shop Yến Nhi',
        extra: {
          phone: '0907300013',
          address: '412 Cách Mạng Tháng 8, Tân Bình, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'facebook',
        },
      },
      {
        code: 'SAP-CO-BA',
        name: 'Sạp Cô Ba',
        extra: {
          phone: '0907300014',
          address: 'Sạp 54, chợ Tân Định, Quận 1, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
          note: 'Gọi trước 30 phút khi giao.',
        },
      },
      {
        code: 'SHOP-QUYNH-ANH',
        name: 'Shop Quỳnh Anh',
        extra: {
          phone: '0907300015',
          address: '127 Phạm Ngũ Lão, TP. Rạch Giá, Kiên Giang',
          addresses: [nhaXe(15, 'Nhà xe Kumho Samco, Bến xe Miền Tây, Bình Tân')],
          province: 'Kiên Giang',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-HAI-YEN',
        name: 'Cửa hàng Hải Yến',
        extra: {
          phone: '0907300016',
          address: '74 Nguyễn Thái Học, TP. Nha Trang, Khánh Hòa',
          addresses: [nhaXe(16, 'Nhà xe Hà Linh, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Khánh Hòa',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-PHUONG-THAO',
        name: 'Shop Phương Thảo',
        extra: {
          phone: '0907300017',
          address: '519 Lê Văn Việt, TP. Thủ Đức, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-ANH-TUAN',
        name: 'Sạp Anh Tuấn',
        extra: {
          phone: '0907300018',
          address: 'Sạp 309, chợ Hạnh Thông Tây, Gò Vấp, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'walkin',
          note: 'Thanh toán tiền mặt khi nhận.',
        },
      },
      {
        code: 'SHOP-MY-DUYEN',
        name: 'Shop Mỹ Duyên',
        extra: {
          phone: '0907300019',
          address: '192 Quốc lộ 1A, TP. Tân An, Long An',
          addresses: [nhaXe(19, 'Nhà xe Đồng Tiến, Bến xe Miền Tây, Bình Tân')],
          province: 'Long An',
          channel: 'phone',
        },
      },
      {
        code: 'CH-BICH-NGOC',
        name: 'Cửa hàng Bích Ngọc',
        extra: {
          phone: '0907300020',
          address: '85 Hùng Vương, TP. Buôn Ma Thuột, Đắk Lắk',
          addresses: [nhaXe(20, 'Nhà xe Tiến Oanh, 292 Đinh Bộ Lĩnh, Bình Thạnh')],
          province: 'Đắk Lắk',
          channel: 'zalo',
          note: 'Gửi kèm hóa đơn giấy.',
        },
      },
      {
        code: 'SHOP-LAN-KHUE',
        name: 'Shop Lan Khuê',
        extra: {
          phone: '0907300021',
          address: '260 Nguyễn Văn Linh, Quận 7, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'facebook',
        },
      },
      {
        code: 'SHOP-DIEM-MY',
        name: 'Shop Diễm My',
        extra: {
          phone: '0907300022',
          address: '33 Lê Lợi, TP. Châu Đốc, An Giang',
          addresses: [nhaXe(22, 'Nhà xe Hùng Cường, Bến xe Miền Tây, Bình Tân')],
          province: 'An Giang',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-UT-PHUONG',
        name: 'Sạp Út Phượng',
        extra: {
          phone: '0907300023',
          address: 'Sạp 77, chợ Phạm Văn Hai, Tân Bình, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-GIA-HAN',
        name: 'Shop Gia Hân',
        extra: {
          phone: '0907300024',
          address: '141 Yersin, Thủ Dầu Một, Bình Dương',
          province: 'Bình Dương',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-TO-NGA',
        name: 'Cửa hàng Tố Nga',
        extra: {
          phone: '0907300025',
          address: '205 Điện Biên Phủ, TP. Bến Tre, Bến Tre',
          addresses: [nhaXe(25, 'Nhà xe Thảo Châu, Bến xe Miền Tây, Bình Tân')],
          province: 'Bến Tre',
          channel: 'phone',
          note: 'Nhắn tổng tiền qua Zalo trước khi đóng.',
        },
      },
      {
        code: 'SHOP-CAM-TU',
        name: 'Shop Cẩm Tú',
        extra: {
          phone: '0907300026',
          address: '502 Phan Văn Trị, Gò Vấp, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-TRAM-ANH',
        name: 'Shop Trâm Anh',
        extra: {
          phone: '0907300027',
          address: '96 Trần Hưng Đạo, TP. Sóc Trăng, Sóc Trăng',
          addresses: [nhaXe(27, 'Nhà xe Tuấn Hưng, Bến xe Miền Tây, Bình Tân')],
          province: 'Sóc Trăng',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-MINH-NGUYET',
        name: 'Cửa hàng Minh Nguyệt',
        extra: {
          phone: '0907300028',
          address: '178 Nguyễn Văn Cừ, Hải Châu, Đà Nẵng',
          addresses: [nhaXe(28, 'Nhà xe Hoàng Long, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Đà Nẵng',
          channel: 'phone',
        },
      },
      {
        code: 'SAP-CHI-LOAN',
        name: 'Sạp Chị Loan',
        extra: {
          phone: '0907300029',
          address: 'Sạp 192, chợ Soái Kình Lâm, Quận 5, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'walkin',
        },
      },
      {
        code: 'SHOP-KIEU-OANH',
        name: 'Shop Kiều Oanh',
        extra: {
          phone: '0907300030',
          address: '68 Phạm Văn Thuận, Biên Hòa, Đồng Nai',
          addresses: [nhaXe(30, 'Nhà xe Đồng Tâm, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Đồng Nai',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-HA-MY',
        name: 'Shop Hà My',
        extra: {
          phone: '0907300031',
          address: '335 Võ Văn Ngân, TP. Thủ Đức, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'facebook',
        },
      },
      {
        code: 'CH-THU-HA',
        name: 'Cửa hàng Thu Hà',
        extra: {
          phone: '0907300032',
          address: '115 Trần Hưng Đạo, TP. Cà Mau, Cà Mau',
          addresses: [nhaXe(32, 'Nhà xe Giáp Diệp, Bến xe Miền Tây, Bình Tân')],
          province: 'Cà Mau',
          channel: 'phone',
          note: 'Gửi chuyến 20h00.',
        },
      },
      {
        code: 'SHOP-ANH-TUYET',
        name: 'Shop Ánh Tuyết',
        extra: {
          phone: '0907300033',
          address: '24 Nguyễn Du, TP. Tây Ninh, Tây Ninh',
          addresses: [nhaXe(33, 'Nhà xe Đồng Phước, Bến xe An Sương, Hóc Môn')],
          province: 'Tây Ninh',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-ANH-KHOA',
        name: 'Sạp Anh Khoa',
        extra: {
          phone: '0907300034',
          address: 'Sạp 415, chợ Bình Tây, Quận 6, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'walkin',
        },
      },
      {
        code: 'SHOP-HANH-NGUYEN',
        name: 'Shop Hạnh Nguyên',
        extra: {
          phone: '0907300035',
          address: '79 Lý Tự Trọng, Ninh Kiều, Cần Thơ',
          addresses: [nhaXe(35, 'Nhà xe Hưng Phát, Bến xe Miền Tây, Bình Tân')],
          province: 'Cần Thơ',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-NHU-Y',
        name: 'Cửa hàng Như Ý',
        extra: {
          phone: '0907300036',
          address: '164 Ba Cu, Vũng Tàu',
          addresses: [nhaXe(36, 'Nhà xe Hoa Mai, 44 Nguyễn Thái Bình, Quận 1')],
          province: 'Bà Rịa - Vũng Tàu',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-THIEN-KIM',
        name: 'Shop Thiên Kim',
        extra: {
          phone: '0907300037',
          address: '420 Âu Cơ, Tân Phú, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-LE-QUYEN',
        name: 'Shop Lệ Quyên',
        extra: {
          phone: '0907300038',
          address: '52 Nguyễn Trãi, TP. Cao Lãnh, Đồng Tháp',
          addresses: [nhaXe(38, 'Nhà xe Huệ Nghĩa, Bến xe Miền Tây, Bình Tân')],
          province: 'Đồng Tháp',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-MUOI-HUONG',
        name: 'Sạp Mười Hương',
        extra: {
          phone: '0907300039',
          address: 'Sạp 12, chợ Bà Chiểu, Bình Thạnh, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
          note: 'Khách quen, cho nợ gối đầu 7 ngày.',
        },
      },
      {
        code: 'SHOP-DIEU-HIEN',
        name: 'Shop Diệu Hiền',
        extra: {
          phone: '0907300040',
          address: '288 Trần Phú, TP. Quy Nhơn, Bình Định',
          addresses: [nhaXe(40, 'Nhà xe Quyên Thiện, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Bình Định',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-NGOC-MAI',
        name: 'Shop Ngọc Mai',
        extra: {
          phone: '0907300041',
          address: '133 Phan Đăng Lưu, Phú Nhuận, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'facebook',
        },
      },
      {
        code: 'CH-XUAN-MAI',
        name: 'Cửa hàng Xuân Mai',
        extra: {
          phone: '0907300042',
          address: '67 Lê Lợi, TP. Trà Vinh, Trà Vinh',
          addresses: [nhaXe(42, 'Nhà xe Kim Hoàng, Bến xe Miền Tây, Bình Tân')],
          province: 'Trà Vinh',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-VIET-HA',
        name: 'Shop Việt Hà',
        extra: {
          phone: '0907300043',
          address: '211 Hòa Bình, Tân Phú, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-TU-ANH',
        name: 'Shop Tú Anh',
        extra: {
          phone: '0907300044',
          address: '95 Võ Thị Sáu, TP. Bạc Liêu, Bạc Liêu',
          addresses: [nhaXe(44, 'Nhà xe Phương Trang, 395 Kinh Dương Vương, Bình Tân')],
          province: 'Bạc Liêu',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-CO-SAU',
        name: 'Sạp Cô Sáu',
        extra: {
          phone: '0907300045',
          address: 'Sạp 268, chợ An Đông, Quận 5, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'walkin',
        },
      },
      {
        code: 'SHOP-MONG-TUYEN',
        name: 'Shop Mộng Tuyền',
        extra: {
          phone: '0907300046',
          address: '149 Đại lộ Bình Dương, Thuận An, Bình Dương',
          province: 'Bình Dương',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-KIM-NGAN',
        name: 'Cửa hàng Kim Ngân',
        extra: {
          phone: '0907300047',
          address: '309 Nguyễn Trung Trực, TP. Vị Thanh, Hậu Giang',
          addresses: [nhaXe(47, 'Nhà xe Hưng Phát, Bến xe Miền Tây, Bình Tân')],
          province: 'Hậu Giang',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-HOAI-THUONG',
        name: 'Shop Hoài Thương',
        extra: {
          phone: '0907300048',
          address: '58 Nguyễn Thị Minh Khai, Quận 1, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'facebook',
        },
      },
      {
        code: 'SHOP-MY-LINH',
        name: 'Shop Mỹ Linh',
        extra: {
          phone: '0907300049',
          address: '172 Trần Hưng Đạo, TP. Phan Thiết, Bình Thuận',
          addresses: [nhaXe(49, 'Nhà xe Tâm Hạnh, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Bình Thuận',
          channel: 'zalo',
          note: 'Dán nhãn mã màu riêng từng bao.',
        },
      },
      {
        code: 'SAP-CHU-NAM',
        name: 'Sạp Chú Năm',
        extra: {
          phone: '0907300050',
          address: 'Sạp 89, chợ Tân Bình, Tân Bình, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-YEN-VY',
        name: 'Shop Yến Vy',
        extra: {
          phone: '0907300051',
          address: '403 Xô Viết Nghệ Tĩnh, Bình Thạnh, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-THUY-HANG',
        name: 'Cửa hàng Thúy Hằng',
        extra: {
          phone: '0907300052',
          address: '226 Lê Hồng Phong, TP. Pleiku, Gia Lai',
          addresses: [nhaXe(52, 'Nhà xe Thuận Tiến, 292 Đinh Bộ Lĩnh, Bình Thạnh')],
          province: 'Gia Lai',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-DOAN-TRANG',
        name: 'Shop Đoan Trang',
        extra: {
          phone: '0907300053',
          address: '104 Phạm Hùng, Bình Chánh, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-BAO-TRAN',
        name: 'Shop Bảo Trân',
        extra: {
          phone: '0907300054',
          address: '81 Nguyễn Huệ, TP. Huế, Thừa Thiên Huế',
          addresses: [nhaXe(54, 'Nhà xe Minh Phương, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Thừa Thiên Huế',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-CHI-DUNG',
        name: 'Sạp Chị Dung',
        extra: {
          phone: '0907300055',
          address: 'Sạp 161, chợ Hạnh Thông Tây, Gò Vấp, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'walkin',
        },
      },
      {
        code: 'SHOP-AN-NHIEN',
        name: 'Shop An Nhiên',
        extra: {
          phone: '0907300056',
          address: '295 Huỳnh Tấn Phát, Quận 7, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-NGOC-HAN',
        name: 'Cửa hàng Ngọc Hân',
        extra: {
          phone: '0907300057',
          address: '138 Trần Hưng Đạo, TP. Đồng Xoài, Bình Phước',
          addresses: [nhaXe(57, 'Nhà xe Phước Bình, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Bình Phước',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-KHA-HAN',
        name: 'Shop Khả Hân',
        extra: {
          phone: '0907300058',
          address: '62 Nguyễn Văn Quá, Quận 12, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'facebook',
        },
      },
      {
        code: 'SHOP-HONG-HANH',
        name: 'Shop Hồng Hạnh',
        extra: {
          phone: '0907300059',
          address: '187 Quang Trung, TP. Quảng Ngãi, Quảng Ngãi',
          addresses: [nhaXe(59, 'Nhà xe Chín Nghĩa, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Quảng Ngãi',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-TU-THAO',
        name: 'Sạp Tư Thảo',
        extra: {
          phone: '0907300060',
          address: 'Sạp 302, chợ Bình Tây, Quận 6, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
          note: 'Nhận hàng trước 11h.',
        },
      },
      {
        code: 'SHOP-TUONG-VI',
        name: 'Shop Tường Vi',
        extra: {
          phone: '0907300061',
          address: '450 Trường Chinh, Tân Bình, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-MAI-ANH',
        name: 'Cửa hàng Mai Anh',
        extra: {
          phone: '0907300062',
          address: '73 Trần Phú, TP. Hải Dương, Hải Dương',
          addresses: [nhaXe(62, 'Nhà xe Hải Âu, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Hải Dương',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-LINH-DAN',
        name: 'Shop Linh Đan',
        extra: {
          phone: '0907300063',
          address: '129 Võ Văn Kiệt, Quận 1, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-NHA-PHUONG',
        name: 'Shop Nhã Phương',
        extra: {
          phone: '0907300064',
          address: '214 Lê Lợi, Ngô Quyền, Hải Phòng',
          addresses: [nhaXe(64, 'Nhà xe Hoàng Long, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Hải Phòng',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-CO-BAY',
        name: 'Sạp Cô Bảy',
        extra: {
          phone: '0907300065',
          address: 'Sạp 44, chợ Tân Định, Quận 1, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'walkin',
        },
      },
      {
        code: 'SHOP-MINH-ANH',
        name: 'Shop Minh Anh',
        extra: {
          phone: '0907300066',
          address: '368 Nguyễn Oanh, Gò Vấp, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'facebook',
        },
      },
      {
        code: 'CH-THU-THUY',
        name: 'Cửa hàng Thu Thủy',
        extra: {
          phone: '0907300067',
          address: '92 Hoàng Văn Thụ, TP. Thái Nguyên, Thái Nguyên',
          addresses: [nhaXe(67, 'Nhà xe Hà Lan, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Thái Nguyên',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-QUE-TRAN',
        name: 'Shop Quế Trân',
        extra: {
          phone: '0907300068',
          address: '155 Đỗ Xuân Hợp, TP. Thủ Đức, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-NGOC-DIEP',
        name: 'Shop Ngọc Diệp',
        extra: {
          phone: '0907300069',
          address: '241 Nguyễn Du, TP. Vinh, Nghệ An',
          addresses: [nhaXe(69, 'Nhà xe Văn Minh, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Nghệ An',
          channel: 'zalo',
          note: 'Chụp ảnh kiện hàng trước khi gửi.',
        },
      },
      {
        code: 'SAP-ANH-PHUC',
        name: 'Sạp Anh Phúc',
        extra: {
          phone: '0907300070',
          address: 'Sạp 119, chợ Soái Kình Lâm, Quận 5, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'walkin',
        },
      },
      {
        code: 'SHOP-KHANH-VY',
        name: 'Shop Khánh Vy',
        extra: {
          phone: '0907300071',
          address: '510 Lạc Long Quân, Tân Bình, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-MY-HANH',
        name: 'Cửa hàng Mỹ Hạnh',
        extra: {
          phone: '0907300072',
          address: '66 Trần Hưng Đạo, Hoàn Kiếm, Hà Nội',
          addresses: [nhaXe(72, 'Nhà xe Hoàng Long, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Hà Nội',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-KIEU-TRANG',
        name: 'Shop Kiều Trang',
        extra: {
          phone: '0907300073',
          address: '203 Quốc lộ 13, Bình Thạnh, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-THAO-NGUYEN',
        name: 'Shop Thảo Nguyên',
        extra: {
          phone: '0907300074',
          address: '118 Phan Đình Phùng, TP. Kon Tum, Kon Tum',
          addresses: [nhaXe(74, 'Nhà xe Minh Quốc, 292 Đinh Bộ Lĩnh, Bình Thạnh')],
          province: 'Kon Tum',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-CHI-HOA',
        name: 'Sạp Chị Hoa',
        extra: {
          phone: '0907300075',
          address: 'Sạp 230, chợ Phạm Văn Hai, Tân Bình, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-BAO-THY',
        name: 'Shop Bảo Thy',
        extra: {
          phone: '0907300076',
          address: '379 Nguyễn Thị Thập, Quận 7, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'facebook',
        },
      },
      {
        code: 'CH-KIM-TUYEN',
        name: 'Cửa hàng Kim Tuyến',
        extra: {
          phone: '0907300077',
          address: '84 Hùng Vương, TP. Tuy Hòa, Phú Yên',
          addresses: [nhaXe(77, 'Nhà xe Cúc Tư, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Phú Yên',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-HAI-VY',
        name: 'Shop Hải Vy',
        extra: {
          phone: '0907300078',
          address: '162 Lê Văn Sỹ, Phú Nhuận, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-TUYET-MAI',
        name: 'Shop Tuyết Mai',
        extra: {
          phone: '0907300079',
          address: '251 Trần Phú, TP. Hà Tĩnh, Hà Tĩnh',
          addresses: [nhaXe(79, 'Nhà xe Văn Minh, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Hà Tĩnh',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-CHU-TAM',
        name: 'Sạp Chú Tám',
        extra: {
          phone: '0907300080',
          address: 'Sạp 67, chợ An Đông, Quận 5, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'walkin',
        },
      },
      {
        code: 'SHOP-THANH-HUYEN',
        name: 'Shop Thanh Huyền',
        extra: {
          phone: '0907300081',
          address: '418 Nguyễn Kiệm, Phú Nhuận, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-ANH-HONG',
        name: 'Cửa hàng Ánh Hồng',
        extra: {
          phone: '0907300082',
          address: '130 Nguyễn Huệ, Dĩ An, Bình Dương',
          province: 'Bình Dương',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-YEN-TRANG',
        name: 'Shop Yến Trang',
        extra: {
          phone: '0907300083',
          address: '274 Cách Mạng Tháng 8, Biên Hòa, Đồng Nai',
          addresses: [nhaXe(83, 'Nhà xe Đồng Tâm, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Đồng Nai',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-PHUONG-UYEN',
        name: 'Shop Phương Uyên',
        extra: {
          phone: '0907300084',
          address: '91 30 Tháng 4, Ninh Kiều, Cần Thơ',
          addresses: [nhaXe(84, 'Nhà xe Phương Trang, 395 Kinh Dương Vương, Bình Tân')],
          province: 'Cần Thơ',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-CO-MUOI',
        name: 'Sạp Cô Mười',
        extra: {
          phone: '0907300085',
          address: 'Sạp 183, chợ Bà Chiểu, Bình Thạnh, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-NGOC-BICH',
        name: 'Shop Ngọc Bích',
        extra: {
          phone: '0907300086',
          address: '322 Phạm Văn Đồng, TP. Thủ Đức, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'facebook',
        },
      },
      {
        code: 'CH-THUY-LINH',
        name: 'Cửa hàng Thùy Linh',
        extra: {
          phone: '0907300087',
          address: '55 Lê Lợi, TP. Tam Kỳ, Quảng Nam',
          addresses: [nhaXe(87, 'Nhà xe Queen Cafe, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Quảng Nam',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-HANH-PHUC',
        name: 'Shop Hạnh Phúc',
        extra: {
          phone: '0907300088',
          address: '198 Hậu Giang, Quận 6, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-BICH-TRAM',
        name: 'Shop Bích Trâm',
        extra: {
          phone: '0907300089',
          address: '112 Trần Hưng Đạo, TP. Sa Đéc, Đồng Tháp',
          addresses: [nhaXe(89, 'Nhà xe Huệ Nghĩa, Bến xe Miền Tây, Bình Tân')],
          province: 'Đồng Tháp',
          channel: 'phone',
        },
      },
      {
        code: 'SAP-ANH-DAT',
        name: 'Sạp Anh Đạt',
        extra: {
          phone: '0907300090',
          address: 'Sạp 341, chợ Hạnh Thông Tây, Gò Vấp, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'walkin',
        },
      },
      {
        code: 'SHOP-MINH-TRANG',
        name: 'Shop Minh Trang',
        extra: {
          phone: '0907300091',
          address: '267 Nguyễn Sơn, Tân Phú, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'CH-DIEU-LINH',
        name: 'Cửa hàng Diệu Linh',
        extra: {
          phone: '0907300092',
          address: '78 Lý Thường Kiệt, TP. Long Khánh, Đồng Nai',
          addresses: [nhaXe(92, 'Nhà xe Đồng Tâm, Bến xe Miền Đông, Bình Thạnh')],
          province: 'Đồng Nai',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-THU-NGAN',
        name: 'Shop Thu Ngân',
        extra: {
          phone: '0907300093',
          address: '144 Lê Đức Thọ, Gò Vấp, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-CAM-NHUNG',
        name: 'Shop Cẩm Nhung',
        extra: {
          phone: '0907300094',
          address: '215 Nguyễn Thái Học, TP. Bảo Lộc, Lâm Đồng',
          addresses: [nhaXe(94, 'Nhà xe Thành Bưởi, 266 Lê Hồng Phong, Quận 5')],
          province: 'Lâm Đồng',
          channel: 'zalo',
        },
      },
      {
        code: 'SAP-CHI-PHUNG',
        name: 'Sạp Chị Phụng',
        extra: {
          phone: '0907300095',
          address: 'Sạp 95, chợ Bình Tây, Quận 6, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'phone',
        },
      },
      {
        code: 'SHOP-KHANH-HUYEN',
        name: 'Shop Khánh Huyền',
        extra: {
          phone: '0907300096',
          address: '388 Phan Xích Long, Phú Nhuận, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'facebook',
        },
      },
      {
        code: 'CH-NGOC-TRAM',
        name: 'Cửa hàng Ngọc Trâm',
        extra: {
          phone: '0907300097',
          address: '109 Trần Phú, TP. Phú Quốc, Kiên Giang',
          addresses: [nhaXe(97, 'Nhà xe Kumho Samco, Bến xe Miền Tây, Bình Tân')],
          province: 'Kiên Giang',
          channel: 'zalo',
          note: 'Gửi qua chành trước khi ra cảng.',
        },
      },
      {
        code: 'SHOP-ANH-NGUYET',
        name: 'Shop Ánh Nguyệt',
        extra: {
          phone: '0907300098',
          address: '57 Nguyễn Văn Lượng, Gò Vấp, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'zalo',
        },
      },
      {
        code: 'SHOP-HOAI-AN',
        name: 'Shop Hoài An',
        extra: {
          phone: '0907300099',
          address: '234 Hùng Vương, TP. Châu Đốc, An Giang',
          addresses: [nhaXe(99, 'Nhà xe Hùng Cường, Bến xe Miền Tây, Bình Tân')],
          province: 'An Giang',
          channel: 'phone',
        },
      },
      {
        code: 'SAP-CO-TU',
        name: 'Sạp Cô Tư',
        extra: {
          phone: '0907300100',
          address: 'Sạp 128, chợ Tân Bình, Tân Bình, TP. Hồ Chí Minh',
          province: 'TP. Hồ Chí Minh',
          channel: 'walkin',
          note: 'Khách sỉ lâu năm, báo hàng mới trước.',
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
        options: [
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
        ].map((size) => ({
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
        'COTTON-CO-TRON',
        'Áo thun cotton cổ tròn',
        'cái',
        ['S', 'M', 'L', 'XL', '2XL'],
        ['Trắng', 'Đen', 'Xám'],
      ],
      [
        'SO-MI-NU-TAY-DAI',
        'Áo sơ mi nữ tay dài',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Trắng', 'Xanh nhạt'],
      ],
      [
        'JEAN-NU-ONG-SUONG',
        'Quần jean nữ ống suông',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Xanh đậm', 'Xanh nhạt'],
      ],
      ['QUAN-TAY-NAM', 'Quần tây nam', 'cái', ['S', 'M', 'L', 'XL'], ['Đen', 'Xám đậm']],
      ['SHORT-KAKI-NAM', 'Quần short kaki nam', 'cái', ['S', 'M', 'L', 'XL'], ['Be', 'Rêu']],
      [
        'DAM-SUONG-HOA-TIET',
        'Đầm suông họa tiết',
        'cái',
        ['M', 'L'],
        ['Hoa nhí xanh', 'Hoa nhí đỏ'],
      ],
      [
        'KHOAC-DU-HAI-LOP',
        'Áo khoác dù hai lớp',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Đen', 'Xanh than'],
      ],
      ['DO-BO-MAC-NHA', 'Đồ bộ mặc nhà', 'bộ', ['L', 'XL', '2XL'], ['Hồng', 'Xanh mint', 'Vàng']],
      [
        'POLO-NAM-CA-SAU',
        'Áo polo nam vải cá sấu',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Trắng', 'Đen', 'Xanh navy', 'Đỏ đô'],
      ],
      [
        'SO-MI-NAM-OXFORD',
        'Áo sơ mi nam oxford tay dài',
        'cái',
        ['S', 'M', 'L', 'XL', '2XL'],
        ['Trắng', 'Xanh da trời', 'Xám nhạt'],
      ],
      [
        'POLO-NU-DANG-OM',
        'Áo thun polo nữ dáng ôm',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Kem', 'Đen', 'Nâu tây'],
      ],
      [
        'CROPTOP-GAN-TAM',
        'Áo croptop gân tăm',
        'cái',
        ['S', 'M', 'L'],
        ['Trắng', 'Đen', 'Be', 'Hồng phấn'],
      ],
      [
        'TANK-TOP-TT-NAM',
        'Áo tank top thể thao nam',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Đen', 'Xám chì', 'Xanh rêu'],
      ],
      [
        'HAI-DAY-LUA-SATIN',
        'Áo hai dây lụa satin',
        'cái',
        ['S', 'M', 'L'],
        ['Kem sữa', 'Đen', 'Champagne'],
      ],
      [
        'LEN-CO-LO-MONG',
        'Áo len cổ lọ mỏng',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Đen', 'Nâu espresso', 'Xám tro'],
      ],
      [
        'CARDIGAN-DET-KIM',
        'Áo cardigan dệt kim tay dài',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Be sáng', 'Xanh rêu', 'Đỏ rượu'],
      ],
      [
        'HOODIE-NI-BONG',
        'Áo hoodie nỉ bông unisex',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Xám tiêu', 'Đen', 'Nâu đất'],
      ],
      [
        'SWEATER-NI-DA-CA',
        'Áo sweater cổ tròn nỉ da cá',
        'cái',
        ['S', 'M', 'L', 'XL', '2XL'],
        ['Xanh than', 'Kem', 'Đen'],
      ],
      [
        'BLAZER-NU-DANG-RONG',
        'Áo blazer nữ dáng rộng',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Đen', 'Be', 'Nâu nhạt'],
      ],
      [
        'VEST-NAM-CONG-SO',
        'Áo vest nam công sở',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Đen', 'Xanh đen', 'Xám than'],
      ],
      [
        'SO-MI-LINEN-TAY-LO',
        'Áo sơ mi linen tay lỡ',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Trắng ngà', 'Be cát', 'Xanh olive'],
      ],
      [
        'AO-KIEU-CO-VUONG',
        'Áo kiểu nữ cổ vuông',
        'cái',
        ['S', 'M', 'L'],
        ['Trắng', 'Vàng nhạt', 'Xanh pastel'],
      ],
      [
        'THUN-TAY-LO-RONG',
        'Áo thun tay lỡ form rộng',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Trắng', 'Đen', 'Tím than'],
      ],
      [
        'KHOAC-BOMBER-KAKI',
        'Áo khoác bomber kaki',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Xanh rêu', 'Đen'],
      ],
      [
        'KHOAC-PHAO-CHAN-BONG',
        'Áo khoác phao chần bông',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Đen', 'Xám bạc', 'Xanh navy'],
      ],
      [
        'CHONG-NANG-THUN-LANH',
        'Áo chống nắng vải thun lạnh',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Xám nhạt', 'Hồng đất', 'Xanh ngọc'],
      ],
      [
        'JEAN-NAM-ONG-DUNG',
        'Quần jean nam ống đứng',
        'cái',
        ['29', '30', '31', '32', '34'],
        ['Xanh chàm', 'Xanh bạc', 'Đen'],
      ],
      [
        'BAGGY-NU-TUYET-MUA',
        'Quần baggy nữ vải tuyết mưa',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Đen', 'Kem', 'Nâu tây'],
      ],
      [
        'CULOTTES-ONG-RONG',
        'Quần culottes ống rộng',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Đen', 'Be đậm', 'Xám đá'],
      ],
      [
        'JOGGER-NI-NAM',
        'Quần jogger nỉ nam',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Đen', 'Xám đậm', 'Xanh than'],
      ],
      [
        'QUAN-TAY-NU-CAP-CAO',
        'Quần tây nữ cạp cao',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Đen', 'Trắng sữa', 'Nâu chocolate'],
      ],
      [
        'SHORT-JEAN-NU-RACH',
        'Quần short jean nữ rách nhẹ',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Xanh nhạt', 'Xanh trung'],
      ],
      [
        'CARGO-TUI-HOP',
        'Quần cargo túi hộp unisex',
        'cái',
        ['S', 'M', 'L', 'XL', '2XL'],
        ['Đen', 'Rêu đậm', 'Be'],
      ],
      [
        'LEGGING-NANG-MONG',
        'Quần legging nữ nâng mông',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Đen', 'Xám than', 'Nâu đỏ'],
      ],
      [
        'CHAN-VAY-CHU-A-KAKI',
        'Chân váy chữ A kaki',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Đen', 'Be', 'Nâu bò'],
      ],
      [
        'CHAN-VAY-MIDI-XEP-LY',
        'Chân váy midi xếp ly',
        'cái',
        ['S', 'M', 'L'],
        ['Kem', 'Đen', 'Xanh rêu'],
      ],
      [
        'CHAN-VAY-TENNIS',
        'Chân váy tennis kèm quần bảo hộ',
        'cái',
        ['S', 'M', 'L'],
        ['Trắng', 'Đen', 'Hồng nhạt'],
      ],
      [
        'DAM-MAXI-TRE-VAI',
        'Đầm maxi đi biển trễ vai',
        'cái',
        ['S', 'M', 'L'],
        ['Trắng', 'Vàng bơ', 'Xanh biển'],
      ],
      [
        'DAM-DU-TIEC-CO-YEM',
        'Đầm dự tiệc cổ yếm',
        'cái',
        ['S', 'M', 'L'],
        ['Đỏ đô', 'Đen', 'Xanh cổ vịt'],
      ],
      [
        'DAM-BABYDOLL-PHONG',
        'Đầm babydoll tay phồng',
        'cái',
        ['S', 'M', 'L'],
        ['Trắng', 'Hồng phấn', 'Kẻ sọc xanh'],
      ],
      [
        'DAM-POLO-THE-THAO',
        'Đầm polo thể thao dáng ngắn',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Trắng', 'Đen', 'Xanh navy'],
      ],
      [
        'PIJAMA-LUA-TAY-DAI',
        'Đồ bộ lụa pijama tay dài',
        'bộ',
        ['M', 'L', 'XL'],
        ['Xanh ngọc', 'Hồng đào', 'Kem'],
      ],
      [
        'BO-THE-THAO-NAM',
        'Đồ bộ thể thao nam thun lạnh',
        'bộ',
        ['M', 'L', 'XL', '2XL'],
        ['Đen', 'Xám', 'Xanh đậm'],
      ],
      [
        'SET-GILE-ONG-RONG',
        'Set áo gile và quần ống rộng',
        'bộ',
        ['S', 'M', 'L'],
        ['Be', 'Đen', 'Xám nhạt'],
      ],
      [
        'SET-CROPTOP-CHAN-VAY',
        'Set áo croptop và chân váy ngắn',
        'bộ',
        ['S', 'M', 'L'],
        ['Trắng', 'Nâu nhạt'],
      ],
      [
        'AO-DAI-CACH-TAN-GAM',
        'Áo dài cách tân gấm',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Đỏ son', 'Vàng đồng', 'Hồng sen'],
      ],
      [
        'DO-BO-BE-TRAI',
        'Đồ bộ cotton bé trai',
        'bộ',
        ['80', '90', '100', '110', '120'],
        ['Xanh dương', 'Vàng', 'Cam đất'],
      ],
      [
        'DO-BO-BE-GAI',
        'Đồ bộ cotton bé gái',
        'bộ',
        ['80', '90', '100', '110', '120'],
        ['Hồng', 'Tím nhạt', 'Trắng'],
      ],
      [
        'TAT-CO-CAO-COTTON',
        'Tất cổ cao cotton kháng khuẩn',
        'đôi',
        ['FreeSize'],
        ['Trắng', 'Đen', 'Xám'],
      ],
      [
        'NON-LUOI-TRAI-CANVAS',
        'Nón lưỡi trai canvas unisex',
        'cái',
        ['FreeSize'],
        ['Đen', 'Be', 'Xanh navy'],
      ],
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
  reconcile: true,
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
  reconcile: true,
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
    DEMO_WAREHOUSE_LINE.confirmed!.word,
    DEMO_WAREHOUSE_LINE.steps[0].word,
    { vi: 'Soạn xong', en: 'Prepared' },
    {
      // the warehouse prepares, sales gives the order to a driver
      presses: {
        'order/prepared': 'Kho',
        'request/waiting': 'Kinh doanh',
      },
      hues: {
        'order/confirmed': 'Kho',
        'order/prepared': 'Kinh doanh',
        'order/left': 'Giao hàng',
      },
      stock: { hold: 'confirmed', out: 'left' },
    },
  ),
};

/** A product of the sportswear shop: the sizes and the colours it comes in; no price, and no stock kept. */
const sportswearProduct = (
  code: string,
  name: string,
  unit: string,
  size: string[],
  colour: string[],
): DemoKind['products']['records'][number] => ({
  code,
  name,
  unit,
  stocked: false,
  extra: { size, colour },
});

/** The sportswear shop's owner: every right of the catalogue but delivering. */
const SPORTSWEAR_CHU: PermissionLayer = Object.fromEntries(
  PERMISSIONS.filter((right) => right !== 'deliveries.canDeliver').map((right) => [right, true]),
);

/** The sportswear shop's staff see orders and delivery notes alone, and do their part of them; a price, where the shop has one. */
const SPORTSWEAR_NHAN_VIEN: PermissionLayer = {
  'orders.canView': true,
  'orders.canCreate': true,
  'orders.canEdit': true,
  'orders.canDelete': true,
  'deliveries.canView': true,
  'deliveries.canEdit': true,
  'deliveries.canDelete': true,
  'deliveries.canArrange': true,
  'prices.canView': true,
};

/** The map link of every address of the sportswear shop, its customers' and their nhà xe's. */
const SPORTSWEAR_MAP = 'https://maps.app.goo.gl/GwqtFBjJw6jmtRHLA';

/** The carriers' depots the sportswear shop's far customers take their goods at, each with its point, as the first four customers' books name them. */
const SPORTSWEAR_DEPOTS = [
  {
    address: 'Nhà xe An Phú, Bến xe Miền Tây, 395 Kinh Dương Vương, Bình Tân',
    lat: 10.74008,
    lng: 106.61918,
  },
  {
    address: 'Nhà xe Thành Đạt, Bến xe Miền Đông, 292 Đinh Bộ Lĩnh, Bình Thạnh',
    lat: 10.81494,
    lng: 106.7107,
  },
  {
    address: 'Nhà xe Kim Long, Bến xe An Sương, 16 Lê Quang Đạo (Quốc lộ 22), Bà Điểm, Hóc Môn',
    lat: 10.84365,
    lng: 106.61327,
  },
  {
    address: 'Nhà xe Tiến Phát, Bến xe Miền Tây, 395 Kinh Dương Vương, Bình Tân',
    lat: 10.74008,
    lng: 106.61918,
  },
  {
    address: 'Nhà xe Đông Hải, Bến xe Miền Đông mới, Xa lộ Hà Nội, Dĩ An, Bình Dương',
    lat: 10.87955,
    lng: 106.81619,
  },
];

/** KH-009 on, for the month of orders: name, address and either the address's point (in and around the city) or, far away,
 * the depot (1 to 5) its goods go to and the town they go on to from it. The points and the real addresses, here and above: © OpenStreetMap contributors, ODbL. */
const SPORTSWEAR_MORE: [string, string, { lat: number; lng: number } | [number, string]][] = [
  [
    'Shop Thể Thao Nhật Tân',
    '519A Lê Văn Khương, Quận 12, TP. Hồ Chí Minh',
    { lat: 10.887678, lng: 106.647547 },
  ],
  [
    'Thể Thao Đại Phát',
    '32 Lê Văn Khương, Quận 12, TP. Hồ Chí Minh',
    { lat: 10.863238, lng: 106.649716 },
  ],
  [
    'Shop Đồ Chạy Bộ Thanh Trúc',
    '586 Nguyễn Văn Quá, Quận 12, TP. Hồ Chí Minh',
    { lat: 10.841914, lng: 106.630655 },
  ],
  [
    'Thể Thao Vạn Lộc',
    '163 Nguyễn Văn Quá, Quận 12, TP. Hồ Chí Minh',
    { lat: 10.830991, lng: 106.627488 },
  ],
  [
    'Shop Bóng Đá Kim Ngân',
    '948 Nguyễn Văn Quá, Quận 12, TP. Hồ Chí Minh',
    { lat: 10.849152, lng: 106.636574 },
  ],
  [
    'Thể Thao Khải Hoàn',
    '1034 Nguyễn Ảnh Thủ, Quận 12, TP. Hồ Chí Minh',
    { lat: 10.870201, lng: 106.61866 },
  ],
  [
    'Shop Đồ Tập Mỹ Duyên',
    '469 Tô Ký, Quận 12, TP. Hồ Chí Minh',
    { lat: 10.857384, lng: 106.619633 },
  ],
  [
    'Thể Thao Trường An',
    '29/4 Trường Chinh, Quận 12, TP. Hồ Chí Minh',
    { lat: 10.830443, lng: 106.621624 },
  ],
  [
    'Shop Thể Thao Việt Hùng',
    '100 Gia Long, Lái Thiêu, Thuận An, Bình Dương',
    { lat: 10.903084, lng: 106.695607 },
  ],
  [
    'Thể Thao Ngọc Lan',
    '125 Nguyễn Văn Tiết, Lái Thiêu, Thuận An, Bình Dương',
    { lat: 10.911468, lng: 106.703856 },
  ],
  [
    'Shop Cầu Lông Đức Trí',
    '1283 Tỉnh lộ 43, Bình Hòa, Thuận An, Bình Dương',
    { lat: 10.892366, lng: 106.723749 },
  ],
  [
    'Thể Thao Phương Nam',
    '186 Cách Mạng Tháng Tám, Thuận An, Bình Dương',
    { lat: 10.934017, lng: 106.687577 },
  ],
  [
    'Shop Đồ Gym Tuấn Kiệt',
    '2/14A ĐT 743, Bình Hòa, Thuận An, Bình Dương',
    { lat: 10.905374, lng: 106.727719 },
  ],
  [
    'Thể Thao Hải Yến',
    '119 Nguyễn An Ninh, Dĩ An, Bình Dương',
    { lat: 10.900339, lng: 106.767796 },
  ],
  [
    'Shop Thể Thao An Khang',
    '109 Nguyễn Hữu Cảnh, Dĩ An, Bình Dương',
    { lat: 10.900308, lng: 106.782303 },
  ],
  [
    'Thể Thao Quốc Dũng',
    '95 Huỳnh Thị Tươi, Tân Đông Hiệp, Dĩ An, Bình Dương',
    { lat: 10.932824, lng: 106.772689 },
  ],
  [
    'Shop Đồ Bơi Cẩm Tú',
    '202 Trần Văn Ơn, Phú Lợi, Thủ Dầu Một, Bình Dương',
    { lat: 10.981018, lng: 106.675561 },
  ],
  [
    'Thể Thao Thiên Ân',
    '297 Thích Quảng Đức, Thủ Dầu Một, Bình Dương',
    { lat: 10.978185, lng: 106.658389 },
  ],
  [
    'Shop Bóng Rổ Gia Bảo',
    '272 Huỳnh Văn Lũy, Phú Lợi, Thủ Dầu Một, Bình Dương',
    { lat: 10.996249, lng: 106.674884 },
  ],
  [
    'Thể Thao Mạnh Cường',
    '499 Lê Hồng Phong, Phú Lợi, Thủ Dầu Một, Bình Dương',
    { lat: 10.973559, lng: 106.681854 },
  ],
  ['Shop Thể Thao Sơn Hải', '15 Trần Phú, Nha Trang, Khánh Hòa', [5, 'Nha Trang']],
  ['Thể Thao Lam Sơn', '88 Nguyễn Huệ, Quy Nhơn, Bình Định', [5, 'Quy Nhơn']],
  ['Shop Đồ Tập Bích Phượng', '204 Hai Bà Trưng, Buôn Ma Thuột, Đắk Lắk', [3, 'Buôn Ma Thuột']],
  ['Thể Thao Minh Khôi', '57 Nguyễn Trung Trực, Rạch Giá, Kiên Giang', [1, 'Rạch Giá']],
  ['Shop Bóng Đá Phi Long', '126 Lý Bôn, Cà Mau', [4, 'Cà Mau']],
  ['Thể Thao Thanh Bình', '73 Đại Lộ Đồng Khởi, Bến Tre', [1, 'Bến Tre']],
  ['Shop Thể Thao Đại Dương', '41 Trần Hưng Đạo, Phan Thiết, Bình Thuận', [5, 'Phan Thiết']],
  ['Thể Thao Hồng Phúc', '162 Hùng Vương, Pleiku, Gia Lai', [3, 'Pleiku']],
  ['Shop Đồ Gym Anh Thư', '29 Phạm Ngũ Lão, Trà Vinh', [4, 'Trà Vinh']],
  ['Thể Thao Tây Đô', '305 Nguyễn Văn Cừ, Ninh Kiều, Cần Thơ', [1, 'Cần Thơ']],
  ['Shop Cầu Lông Vĩnh Phát', '96 Đinh Tiên Hoàng, Vĩnh Long', [4, 'Vĩnh Long']],
  ['Thể Thao Cao Nguyên', '48 Nguyễn Tất Thành, Gia Nghĩa, Đắk Nông', [3, 'Gia Nghĩa']],
];

/** A ready order of the sportswear shop, by its customer's code, with how it came. */
const ready = (customer: string, channel: string, more: Partial<ReadyOrder> = {}): ReadyOrder => ({
  customer,
  order: { channel },
  ...more,
});

const sportswearCode = (at: number) => `KH-${String(at).padStart(3, '0')}`;
/** The shop's far customers, whose goods go by nhà xe: the four of the books' first eight, and those of the month's. */
const SPORTSWEAR_FAR = [
  ...[5, 6, 7, 8],
  ...SPORTSWEAR_MORE.flatMap(([, , where], at) => (Array.isArray(where) ? [at + 9] : [])),
].map(sportswearCode);

/** The reasons a delivery is not made that are a nhà xe's own. */
const SPORTSWEAR_DEPOT_REASONS = ['Trễ giờ nhà xe', 'Nhà xe không nhận'];

const SPORTSWEAR_DAYS: DemoKind['days'] = {
  back: 30,
  perDay: [18, 22],
  lead: [45, 35, 20],
  writers: 'Nhân viên',
  drivers: 'Giao hàng',
  note: { sizes: 'size', colours: 'colour' },
  quantities: [
    [10, 25],
    [20, 40],
    [30, 20],
    [50, 12],
    [100, 3],
  ],
  // the plain T-shirts, socks and football sets well ahead, jackets few
  popular: {
    'AT-01': 6,
    'AT-02': 4,
    'VO-01': 6,
    'BD-01': 5,
    'BD-02': 2,
    'AK-01': 0.3,
    'AK-02': 0.3,
  },
  buyers: {
    often: { 'KH-001': 3, 'KH-002': 3, 'KH-003': 3, 'KH-004': 3, 'KH-012': 2, 'KH-021': 2 },
    every: Object.fromEntries(SPORTSWEAR_FAR.map((code) => [code, 7])),
  },
  orderFields: {
    channel: [
      ['zalo', 6],
      ['phone', 3],
      ['counter', 1],
    ],
  },
  promised: true,
  parcels: { field: 'parcels', pieces: 60 },
  urgentNextDay: true,
  placeReasons: SPORTSWEAR_DEPOT_REASONS,
  remarks: {
    order: {
      share: 0.25,
      words: [
        'Thiếu màu thì báo lại em',
        'Khách quen, gói kỹ',
        'Gói riêng từng màu giúp em',
        'Đếm lại trước khi đóng',
        'Hết size thì gọi trước khi đổi',
        'Gửi kèm phiếu giao',
        'Kiểm size trước khi đóng',
        'Gói chung một kiện nếu vừa',
        'Màu nào hết thì để đợt sau',
      ],
    },
    door: {
      share: 0.2,
      words: [
        'Gọi trước 15 phút',
        'Giao cửa sau',
        'Giao buổi sáng giúp em',
        'Nghỉ trưa từ 12h đến 13h',
        'Vắng thì gửi bảo vệ',
        'Hẻm nhỏ, xe máy vào được',
        'Đến nơi gọi chị chủ',
        'Nhận hàng ở kho phía sau',
        'Đừng để hàng ngoài mưa',
        'Giao trước 17h',
      ],
    },
    place: {
      share: 0.2,
      words: [
        'Xin biên nhận nhà xe',
        'Xe chạy 17h',
        'Giao trước 11h kịp xe',
        'Gửi chuyến chiều nay',
        'Ghi rõ tên, số điện thoại lên kiện',
        'Cước người nhận trả',
        'Cước bên mình trả trước',
        'Chụp phiếu gửi cho khách',
        'Bọc thêm ni lông chống mưa',
        'Hỏi giờ xe tới nơi',
        'Gửi xong nhắn khách',
      ],
    },
  },
  customers: SPORTSWEAR_MORE.map(([name, address, where], at) => ({
    code: sportswearCode(at + 9),
    name,
    extra: {
      phone: `09085000${String(at + 9).padStart(2, '0')}`,
      address,
      mapUrl: SPORTSWEAR_MAP,
      ...(Array.isArray(where)
        ? {
            usualPlace: demoId(700 + at + 9),
            addresses: [
              {
                ...nhaXe(at + 9, `${SPORTSWEAR_DEPOTS[where[0] - 1].address} (gửi đi ${where[1]})`),
                lat: SPORTSWEAR_DEPOTS[where[0] - 1].lat,
                lng: SPORTSWEAR_DEPOTS[where[0] - 1].lng,
                mapUrl: SPORTSWEAR_MAP,
              },
            ],
          }
        : where),
    },
  })),
  ready: {
    // an invented stall at a market of the district, its number and its name made up; a map's lookup may well miss it, so it
    // has no point and no nhà xe: the stop that cannot be arranged
    customer: {
      code: 'KH-041',
      name: 'Thể Thao Bảo Trâm',
      extra: {
        phone: '0908500041',
        address: 'Sạp 12, chợ Hiệp Thành, Nguyễn Ảnh Thủ, Quận 12, TP. Hồ Chí Minh',
        mapUrl: SPORTSWEAR_MAP,
      },
    },
    today: [
      ready('KH-012', 'zalo', { driverNote: 'Gọi trước 15 phút' }),
      ready('KH-014', 'phone', { driverNote: 'Giao cửa sau' }),
      ready('KH-017', 'zalo', { urgent: true }),
      // goes to its nhà xe at Miền Tây: the one to move to the first place by hand
      ready('KH-005', 'phone'),
      ready('KH-041', 'counter'),
    ],
    next: [
      ready('KH-010', 'zalo'),
      ready('KH-013', 'phone'),
      ready('KH-018', 'zalo'),
      // goes to its nhà xe at An Sương
      ready('KH-007', 'counter'),
      ready('KH-041', 'zalo'),
    ],
    carried: {
      customer: 'KH-033',
      carrier: 'Viettel Post',
      code: 'VTP0012604851',
      order: { channel: 'zalo' },
    },
  },
};

/** The sportswear shop's own fields: how an order came, read on its delivery notes too, and how many parcels a note has. */
const SPORTSWEAR_DOCUMENTS: DemoKind['documents'] = {
  orders: [
    {
      key: 'channel',
      label: { vi: 'Kênh đặt hàng', en: 'Order channel' },
      kind: 'choice',
      options: [
        { value: 'zalo', label: { vi: 'Zalo', en: 'Zalo' } },
        { value: 'phone', label: { vi: 'Điện thoại', en: 'Phone' } },
        { value: 'counter', label: { vi: 'Tại cửa hàng', en: 'At the shop' } },
      ],
      inList: false,
      onNote: true,
    },
  ],
  deliveries: [
    {
      key: 'parcels',
      label: { vi: 'Số kiện', en: 'Parcels' },
      kind: 'number',
      options: [],
      inList: false,
    },
  ],
};

/** The sportswear shop's steps, for wholesale to other shops, by the shop's own names: an order is a draft, confirmed
 * ("Xác nhận") into "Chờ kiểm hàng", where the question is whether the goods are there: "Có hàng", or "Chờ hàng" beside the
 * path; then counted ("Đã kiểm đủ", or "Thiếu hàng" beside the path, counted once it is all there) and packed ("Đã đóng gói
 * xong"), and only then given ("Giao") to a driver ("Chờ lấy hàng"); "Đang giao" once the driver has taken the goods ("Đã
 * lấy hàng"), and done once delivered. One delivered in part reads "Giao 1 phần", its rest back at "Chờ hàng". A nhà xe is
 * a place of the customer's book, not a step. */
const SPORTSWEAR_FLOW: DemoFlow = {
  line: {
    draft: { word: { vi: 'Nháp', en: 'Draft' } },
    confirmed: {
      word: { vi: 'Chờ kiểm hàng', en: 'To check' },
      act: { vi: 'Xác nhận', en: 'Confirm' },
      colour: 'info',
      ask: { vi: 'Có hàng cho đơn này không?', en: 'Are the goods there?' },
    },
    steps: [
      {
        key: 'awaited',
        aside: true,
        word: { vi: 'Chờ hàng', en: 'Waiting for goods' },
        act: { vi: 'Chờ hàng', en: 'Await goods' },
        colour: 'hue-9',
        icon: 'clock',
      },
      {
        key: 'found',
        word: { vi: 'Có hàng, chưa kiểm', en: 'In, not counted' },
        act: { vi: 'Có hàng', en: 'Goods are in' },
        colour: 'hue-2',
        icon: 'package',
        ask: { vi: 'Hàng có đủ số lượng không?', en: 'Is every piece there?' },
      },
      {
        key: 'short',
        aside: true,
        word: { vi: 'Thiếu hàng', en: 'Short' },
        act: { vi: 'Thiếu hàng', en: 'Short' },
        colour: 'warning',
        icon: 'file-off',
      },
      {
        key: 'counted',
        word: { vi: 'Chờ đóng gói', en: 'To pack' },
        act: { vi: 'Đã kiểm đủ', en: 'Counted' },
        colour: 'hue-3',
        icon: 'clipboard-list',
      },
      {
        key: 'prepared',
        word: { vi: 'Sẵn sàng giao', en: 'Ready to deliver' },
        act: { vi: 'Đã đóng gói xong', en: 'Packed' },
        colour: 'hue-7',
        icon: 'check',
      },
    ],
    giveFrom: 'prepared',
    rest: 'awaited',
    // the goods are counted where the question is whether every piece is there
    count: 'found',
    parted: {
      word: { vi: 'Giao 1 phần', en: 'Part delivered' },
      colour: 'hue-8',
      icon: 'package-export',
    },
    given: {
      note: {
        word: { vi: 'Chờ lấy hàng', en: 'To pick up' },
        act: { vi: 'Giao', en: 'Deliver' },
        colour: 'hue-5',
        icon: 'clock',
      },
      order: { word: { vi: 'Chờ lấy hàng', en: 'To pick up' }, colour: 'hue-5', icon: 'clock' },
    },
    left: {
      // the driver takes the goods first: nothing is reported before
      first: true,
      note: {
        word: ON_ITS_WAY,
        act: { vi: 'Đã lấy hàng', en: 'Picked up' },
        colour: 'hue-6',
        icon: 'truck-delivery',
      },
      order: { word: ON_ITS_WAY, colour: 'hue-6', icon: 'truck-delivery' },
    },
    delivered: {
      note: { word: { vi: 'Đã giao', en: 'Delivered' }, act: { vi: 'Đã giao', en: 'Delivered' } },
      order: { word: { vi: 'Đã giao', en: 'Delivered' }, act: { vi: 'Đã giao', en: 'Delivered' } },
    },
    cancelled: {
      order: {
        word: { vi: 'Đã hủy', en: 'Cancelled' },
        act: { vi: 'Hủy đơn', en: 'Cancel the order' },
        colour: 'danger',
      },
    },
  },
  presses: {
    'order/awaited': 'Nhân viên',
    'order/found': 'Nhân viên',
    'order/short': 'Nhân viên',
    'order/counted': 'Nhân viên',
    'order/prepared': 'Nhân viên',
    'request/waiting': 'Nhân viên',
    // the driver takes the goods: nobody of the office in their place, the owner aside (the note's own driver is never
    // asked); a carrier's send asks this list too, so it is the owner's alone
    'request/left': 'Giao hàng',
    // who of the office may report a delivery in the driver's place
    'request/delivered': 'Nhân viên',
  },
  // each step's colour is its own, above: a department's hue would give two steps one colour
  hues: {},
};

/** A wholesale sportswear shop on its first day: its owner's, staff's and drivers' departments with five people, eight customers
 * (four with a nhà xe) and its products without prices, in credo's own colour. */
const SPORTSWEAR: DemoKind = {
  key: 'sportswear',
  words:
    'sportswear: a wholesale sportswear shop (three departments, five people, eight customers, twenty products with sizes and colours, no prices)',
  settings: {
    colour: CREDO_COLOUR,
    prices: false,
    failReasons: [
      'Khách không nghe máy',
      'Khách hẹn lại',
      'Khách không nhận',
      'Sai địa chỉ',
      ...SPORTSWEAR_DEPOT_REASONS,
    ],
    cancelReasons: [
      'Khách đổi ý',
      'Đặt trùng đơn',
      'Khách hết vốn, hẹn đợt sau',
      'Hết mẫu khách cần',
    ],
    // a wholesale order's usual quantities
    quantityPicks: [10, 20, 50, 100, 1000],
    // customers' doors and messages are kept no longer than a year
    photoYears: 1,
    // where a driver's round starts (© OpenStreetMap contributors, ODbL)
    speakToType: true,
    changeDriver: true,
    owedLate: true,
    repackOnCorrect: true,
    usualPlaces: true,
    // whoever packs an order writes what is missing for the next one to read
    orderMemos: true,
    // most orders are typed for the next day
    deliverTomorrow: true,
    // a shop's customers order the same again
    orderAgain: true,
    // somebody who buys once is known by their phone
    walkInNoName: true,
    // a customer's list comes by Zalo or the phone, and is forwarded to whoever packs it
    orderByMessage: true,
    speakMessage: true,
    // many orders of one customer are told apart in the list by their goods
    rowGoods: true,
    // a driver on the road learns which note the office changed
    changedMark: true,
    // a customer nobody pinned is pinned where the first delivery is photographed
    placeFromPhoto: true,
    deliverySlip: { on: true, phone: '0907500001' },
    shopPlace: {
      address: '411/70 Dương Thị Mười, Quận 12, TP. Hồ Chí Minh',
      lat: 10.86878,
      lng: 106.633831,
    },
  },
  staff: {
    base: NO_COMMON,
    departments: [
      { name: 'Chủ cửa hàng', permissions: SPORTSWEAR_CHU, extra: {} },
      { name: 'Nhân viên', permissions: SPORTSWEAR_NHAN_VIEN, extra: {} },
      { name: 'Giao hàng', permissions: { 'deliveries.canDeliver': true }, extra: {} },
    ],
    positions: [],
    people: [
      person('NV-002', 'Trần Thị Thu Hà', 'Nhân viên', '0907500002'),
      person('NV-003', 'Lê Quốc Bảo', 'Nhân viên', '0907500003'),
      person('NV-004', 'Nguyễn Văn Tài', 'Giao hàng', '0907500004'),
      person('NV-005', 'Phạm Minh Đức', 'Giao hàng', '0907500005'),
      person('NV-006', 'Huỳnh Thanh Sơn', 'Giao hàng', '0907500006'),
    ],
    owner: 'Chủ cửa hàng',
  },
  customers: {
    fields: [],
    records: [
      {
        code: 'KH-001',
        name: 'Shop Thể Thao Minh Quân',
        extra: {
          phone: '0908500001',
          address: '327A Hà Huy Giáp, Quận 12, TP. Hồ Chí Minh',
          lat: 10.866838,
          lng: 106.679858,
          mapUrl: SPORTSWEAR_MAP,
        },
      },
      {
        code: 'KH-002',
        name: 'Thể Thao Gia Huy',
        extra: {
          phone: '0908500002',
          address: '196 Hà Huy Giáp, Quận 12, TP. Hồ Chí Minh',
          lat: 10.852644,
          lng: 106.678988,
          mapUrl: SPORTSWEAR_MAP,
        },
      },
      {
        code: 'KH-003',
        name: 'Shop Đồ Tập Hương Giang',
        extra: {
          phone: '0908500003',
          address: '125A Dương Thị Mười, Quận 12, TP. Hồ Chí Minh',
          lat: 10.861381,
          lng: 106.631904,
          mapUrl: SPORTSWEAR_MAP,
        },
      },
      {
        code: 'KH-004',
        name: 'Thể Thao Tân Tiến',
        extra: {
          phone: '0908500004',
          address: '187 Hiệp Thành 13, Quận 12, TP. Hồ Chí Minh',
          lat: 10.87719,
          lng: 106.637164,
          mapUrl: SPORTSWEAR_MAP,
        },
      },
      {
        code: 'KH-005',
        name: 'Shop Thể Thao Hoàng Long',
        extra: {
          phone: '0908500005',
          address: '37 Trần Hưng Đạo, Ninh Kiều, Cần Thơ',
          mapUrl: SPORTSWEAR_MAP,
          usualPlace: demoId(701),
          addresses: [
            {
              ...nhaXe(
                1,
                'Nhà xe An Phú, Bến xe Miền Tây, 395 Kinh Dương Vương, Bình Tân (gửi đi Cần Thơ)',
              ),
              lat: 10.74008,
              lng: 106.61918,
              mapUrl: SPORTSWEAR_MAP,
            },
          ],
        },
      },
      {
        code: 'KH-006',
        name: 'Thể Thao Bình An',
        extra: {
          phone: '0908500006',
          address: '142 Lê Lợi, Vũng Tàu',
          mapUrl: SPORTSWEAR_MAP,
          usualPlace: demoId(702),
          addresses: [
            {
              ...nhaXe(
                2,
                'Nhà xe Thành Đạt, Bến xe Miền Đông, 292 Đinh Bộ Lĩnh, Bình Thạnh (gửi đi Vũng Tàu)',
              ),
              lat: 10.81494,
              lng: 106.7107,
              mapUrl: SPORTSWEAR_MAP,
            },
          ],
        },
      },
      {
        code: 'KH-007',
        name: 'Shop Đồ Gym Bảo Ngọc',
        extra: {
          phone: '0908500007',
          address: '65 Phan Chu Trinh, Đà Lạt, Lâm Đồng',
          mapUrl: SPORTSWEAR_MAP,
          usualPlace: demoId(703),
          addresses: [
            {
              ...nhaXe(
                3,
                'Nhà xe Kim Long, Bến xe An Sương, 16 Lê Quang Đạo (Quốc lộ 22), Bà Điểm, Hóc Môn (gửi đi Đà Lạt)',
              ),
              lat: 10.84365,
              lng: 106.61327,
              mapUrl: SPORTSWEAR_MAP,
            },
          ],
        },
      },
      {
        code: 'KH-008',
        name: 'Thể Thao Phú Thịnh',
        extra: {
          phone: '0908500008',
          address: '210 Hùng Vương, Mỹ Tho, Tiền Giang',
          mapUrl: SPORTSWEAR_MAP,
          usualPlace: demoId(704),
          addresses: [
            {
              ...nhaXe(
                4,
                'Nhà xe Tiến Phát, Bến xe Miền Tây, 395 Kinh Dương Vương, Bình Tân (gửi đi Mỹ Tho)',
              ),
              lat: 10.74008,
              lng: 106.61918,
              mapUrl: SPORTSWEAR_MAP,
            },
          ],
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
        options: ['S', 'M', 'L', 'XL', '2XL', '3XL', 'FreeSize'].map((size) => ({
          value: size,
          label: { vi: size, en: size },
        })),
        inList: true,
        pickedOnOrder: true,
      },
      {
        key: 'colour',
        label: { vi: 'Màu', en: 'Colour' },
        kind: 'words',
        options: [],
        inList: true,
        pickedOnOrder: true,
      },
    ],
    records: [
      sportswearProduct(
        'AT-01',
        'Áo thun thể thao nam cổ tròn',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Đen', 'Trắng', 'Xanh navy'],
      ),
      sportswearProduct(
        'AT-02',
        'Áo thun thể thao nữ dáng ôm',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Đen', 'Trắng', 'Hồng'],
      ),
      sportswearProduct(
        'AT-03',
        'Áo thun chạy bộ dài tay',
        'cái',
        ['M', 'L', 'XL'],
        ['Đen', 'Xám', 'Xanh dương'],
      ),
      sportswearProduct(
        'AL-01',
        'Áo ba lỗ tập gym nam',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Đen', 'Xám'],
      ),
      sportswearProduct(
        'AL-02',
        'Áo ba lỗ tập yoga nữ',
        'cái',
        ['S', 'M', 'L'],
        ['Đen', 'Tím', 'Xanh ngọc'],
      ),
      sportswearProduct(
        'AB-01',
        'Áo bra thể thao nữ',
        'cái',
        ['S', 'M', 'L'],
        ['Đen', 'Hồng', 'Xám'],
      ),
      sportswearProduct(
        'AP-01',
        'Áo polo thể thao nam',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Đen', 'Trắng', 'Đỏ đô'],
      ),
      sportswearProduct(
        'AP-02',
        'Áo polo thể thao nữ',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Trắng', 'Hồng', 'Xanh navy'],
      ),
      sportswearProduct(
        'AK-01',
        'Áo khoác gió hai lớp',
        'cái',
        ['M', 'L', 'XL', '2XL', '3XL'],
        ['Đen', 'Xanh navy'],
      ),
      sportswearProduct(
        'AK-02',
        'Áo khoác nỉ có mũ',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Đen', 'Xám'],
      ),
      sportswearProduct('QS-01', 'Quần short chạy bộ', 'cái', ['M', 'L', 'XL'], ['Đen', 'Xám']),
      sportswearProduct('QS-02', 'Quần short thể thao nữ', 'cái', ['S', 'M', 'L'], ['Đen', 'Hồng']),
      sportswearProduct(
        'QD-01',
        'Quần jogger thể thao nam',
        'cái',
        ['M', 'L', 'XL', '2XL'],
        ['Đen', 'Xám', 'Xanh navy'],
      ),
      sportswearProduct(
        'QD-02',
        'Quần dài thể thao ống suông',
        'cái',
        ['M', 'L', 'XL', '2XL', '3XL'],
        ['Đen', 'Xanh navy'],
      ),
      sportswearProduct(
        'QL-01',
        'Quần legging tập gym nữ',
        'cái',
        ['S', 'M', 'L', 'XL'],
        ['Đen', 'Xám', 'Tím'],
      ),
      sportswearProduct(
        'BD-01',
        'Bộ đồ đá banh',
        'bộ',
        ['S', 'M', 'L', 'XL'],
        ['Đỏ', 'Xanh dương', 'Vàng'],
      ),
      sportswearProduct(
        'BD-02',
        'Bộ đồ cầu lông',
        'bộ',
        ['S', 'M', 'L', 'XL'],
        ['Trắng', 'Đỏ', 'Xanh dương'],
      ),
      sportswearProduct('BD-03', 'Bộ đồ bóng chuyền', 'bộ', ['M', 'L', 'XL'], ['Đỏ', 'Xanh navy']),
      sportswearProduct('VO-01', 'Vớ thể thao cổ cao', 'đôi', ['FreeSize'], ['Trắng', 'Đen']),
      sportswearProduct(
        'NO-01',
        'Nón thể thao lưỡi trai',
        'cái',
        ['FreeSize'],
        ['Đen', 'Trắng', 'Xanh navy'],
      ),
    ],
    start: {},
  },
  documents: SPORTSWEAR_DOCUMENTS,
  flow: SPORTSWEAR_FLOW,
  days: SPORTSWEAR_DAYS,
};

/** The kinds, in the order `pnpm seed` offers them: `demo` first. A new kind is one more entry. */
export const DEMO_KINDS: readonly DemoKind[] = [DEMO, CLOTH, FLOWERS, HARDWARE, SPORTSWEAR];

/** The kind a word names, none where it names none. */
export const demoKindOf = (key: string): DemoKind | undefined =>
  DEMO_KINDS.find((kind) => kind.key === key);
