import {
  type CustomField,
  type LicenceClass,
  type PermissionLayer,
  type StaffFields,
  staffSwitchesOf,
} from '@credo/shared';

/** A scenario is a kind of company: a trade and a size, as data. Each piece's generator reads every
 * profile; a new scenario is one more profile here. */
export const SCENARIO_IDS = ['S1', 'S2'] as const;
export type ScenarioId = (typeof SCENARIO_IDS)[number];

export type DepartmentProfile = {
  name: string;
  permissions: PermissionLayer;
  /** Its part of the headcount, in proportion. */
  share: number;
  /** The licence classes its people hold (the built-in licence's), or none. */
  licences: LicenceClass[];
  /** The kind of vehicle plate its people have, or none. */
  plate: 'car' | 'moto' | null;
};

type PositionProfile = {
  name: string;
  permissions: PermissionLayer;
  /** How often a person who is not their department's manager holds it; 0 for the manager. */
  weight: number;
};

type StaffProfile = {
  headcount: number;
  /** Working days between one hire and the next, on average; the same for leavers. */
  hireEvery: number;
  leaveEvery: number;
  /** People who left before the first day, kept as archived. */
  former: number;
  departments: DepartmentProfile[];
  positions: PositionProfile[];
  numbering: { prefix: string; digits: number };
};

/** A family of products: a noun, its variants and sizes, and the unit and price range of its
 * combinations. A product is one combination, named `noun variant size`. */
export type ProductFamily = {
  noun: string;
  variants: string[];
  sizes: string[];
  unit: string;
  /** The price range in whole đồng; a price is drawn in steps of 500. */
  from: number;
  to: number;
};

/** A product whose stock is not kept: a service the company charges for. */
type ServiceProfile = { name: string; unit: string; price: number };

/** The company's lists: the customers it sells to and the products it sells. */
type ListsProfile = {
  customers: number;
  /** What a customer is called before its owner's name: a shop, a builder. */
  customerKinds: string[];
  customerPrefix: string;
  products: number;
  productPrefix: string;
  families: ProductFamily[];
  /** Products whose stock is not kept, after the stocked ones. */
  services: ServiceProfile[];
};

/** A span of whole numbers, both ends included. */
type Span = [from: number, to: number];

/** Minutes after midnight, Vietnam's. */
const at = (hour: number, minute = 0) => hour * 60 + minute;

/** The company's orders: how many a working day, what is in them and how each ends. */
type OrdersProfile = {
  /** Orders a working day, on average; a day varies by a fifth either way. */
  perDay: number;
  /** An order is made between these minutes of the day. */
  made: Span;
  /** The lines of an order, drawn from the stocked products. */
  lines: Span;
  /** The chance that an order also carries one of the company's services (a transport fee). */
  serviceLine: number;
  /** The quantity of a line by the product's unit; any other unit takes `otherQuantity`. */
  quantities: Partial<Record<string, Span>>;
  otherQuantity: Span;
  /** The share left as drafts, and the share cancelled after they were sent. */
  draft: number;
  cancelled: number;
  /** An order made by this minute is sent for its own day, unless it is held to the next working day. */
  sameDayUntil: number;
  heldToNextDay: number;
  /** Minutes from saving to sending, and from sending to cancelling. */
  toSend: Span;
  toCancel: Span;
};

/** The company's deliveries: when the drivers deliver what was sent. */
type DeliveriesProfile = {
  /** A request sent for its own day is delivered this many minutes after it was sent. */
  afterSending: Span;
  /** A request sent for a later day is delivered between these minutes of that day. */
  laterDay: Span;
};

/** The company's closing of each driver's day. */
type ReconciliationProfile = {
  /** The department whose manager closes the days. */
  closer: string;
  /** A day is closed from this minute, spread over this many. */
  closeAt: number;
  closeSpread: number;
  /** The odds that a driver hands in less than the sum to collect, and by how much (đồng, in steps). */
  short: { odds: number; by: Span; step: number };
  /** The odds that a driver hands in more. */
  over: { odds: number; by: Span; step: number };
};

export type Scenario = {
  id: ScenarioId;
  /** The trade, for a reader. */
  trade: string;
  staff: StaffProfile;
  lists: ListsProfile;
  orders: OrdersProfile;
  deliveries: DeliveriesProfile;
  reconciliation: ReconciliationProfile;
};

/** The two positions every scenario shares: the manager of a department, and the ordinary ones. */
export const MANAGER = 'Quản lý';
const positions: PositionProfile[] = [
  { name: MANAGER, permissions: { 'staff.canDelete': true }, weight: 0 },
  { name: 'Nhân viên', permissions: {}, weight: 85 },
  { name: 'Học việc', permissions: { 'staff.canEdit': false }, weight: 15 },
];

/** The company's own fields, the same in every scenario. */
export const CUSTOM_FIELDS: CustomField[] = [
  {
    key: 'started',
    label: { vi: 'Ngày ký hợp đồng', en: 'Contract date' },
    kind: 'date',
    options: [],
    inList: true,
  },
  {
    key: 'plate',
    label: { vi: 'Biển số xe', en: 'Vehicle plate' },
    kind: 'text',
    options: [],
    inList: false,
  },
  {
    key: 'dependants',
    label: { vi: 'Số người phụ thuộc', en: 'Dependants' },
    kind: 'number',
    options: [],
    inList: false,
  },
];

export const STAFF_FIELDS: StaffFields = {
  personalPhone: true,
  avatar: false,
  qr: true,
  shortName: true,
  idCard: true,
  licence: true,
  startDate: true,
  birthDate: true,
  address: true,
};

/** What the operator has switched on for a demo company: the same items as its setup's fields. */
export const STAFF_SWITCHES = staffSwitchesOf(null, { fields: STAFF_FIELDS });

const view: PermissionLayer = { 'staff.canView': true };
const office: PermissionLayer = {
  'staff.canView': true,
  'staff.canCreate': true,
  'staff.canEdit': true,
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
};
/** The drivers: the office may name them on a delivery request, and they deliver it. */
const driving: PermissionLayer = { 'deliveries.canDeliver': true };

export const SCENARIOS: Record<ScenarioId, Scenario> = {
  S1: {
    id: 'S1',
    trade: 'Building materials: cement, steel, brick, sand to builders',
    staff: {
      headcount: 45,
      hireEvery: 15,
      leaveEvery: 15,
      former: 3,
      departments: [
        { name: 'Văn phòng bán hàng', permissions: office, share: 10, licences: [], plate: null },
        { name: 'Kế toán', permissions: view, share: 3, licences: [], plate: null },
        { name: 'Bãi vật liệu', permissions: view, share: 17, licences: [], plate: null },
        { name: 'Lái xe tải', permissions: driving, share: 15, licences: ['C'], plate: 'car' },
      ],
      positions,
      numbering: { prefix: 'VL-', digits: 3 },
    },
    lists: {
      customers: 30,
      customerKinds: ['Nhà thầu', 'Thầu xây dựng', 'Cơ sở xây dựng', 'Công ty TNHH XD'],
      customerPrefix: 'KH-',
      products: 60,
      productPrefix: 'VT-',
      families: [
        {
          noun: 'Xi măng',
          variants: ['Hà Tiên', 'Nghi Sơn', 'Vicem', 'Holcim', 'Chinfon'],
          sizes: ['PC30', 'PC40'],
          unit: 'bao',
          from: 82000,
          to: 98000,
        },
        {
          noun: 'Thép phi',
          variants: ['6', '8', '10', '12', '14', '16', '18'],
          sizes: ['Hòa Phát', 'Pomina', 'Việt Nhật'],
          unit: 'cây',
          from: 95000,
          to: 420000,
        },
        {
          noun: 'Gạch',
          variants: ['ống 4 lỗ', 'thẻ', 'tuynel', 'block', 'bê tông', 'không nung'],
          sizes: ['loại 1', 'loại 2'],
          unit: 'nghìn viên',
          from: 1200000,
          to: 2600000,
        },
        {
          noun: 'Cát, đá',
          variants: [
            'cát vàng',
            'cát san lấp',
            'cát xây tô',
            'đá 1x2',
            'đá 4x6',
            'đá mi',
            'đá hộc',
          ],
          sizes: ['sàng', 'thường'],
          unit: 'm³',
          from: 120000,
          to: 420000,
        },
        {
          noun: 'Thép cuộn',
          variants: ['phi 6', 'phi 8', 'phi 10'],
          sizes: ['Hòa Phát', 'Pomina'],
          unit: 'tấn',
          from: 14500000,
          to: 16500000,
        },
        {
          noun: 'Ống nhựa PVC phi',
          variants: ['21', '27', '34', '42', '60', '90', '114'],
          sizes: ['Bình Minh', 'Tiền Phong'],
          unit: 'cây',
          from: 28000,
          to: 260000,
        },
      ],
      services: [
        { name: 'Cước vận chuyển theo chuyến', unit: 'chuyến', price: 350000 },
        { name: 'Cắt sắt theo việc', unit: 'việc', price: 450000 },
      ],
    },
    orders: {
      perDay: 10,
      made: [at(7, 30), at(17, 30)],
      lines: [1, 4],
      serviceLine: 0.3,
      quantities: {
        bao: [20, 150],
        cây: [20, 200],
        'nghìn viên': [1, 8],
        'm³': [2, 20],
        tấn: [1, 5],
        chuyến: [1, 1],
      },
      otherQuantity: [1, 2],
      draft: 0.05,
      cancelled: 0.04,
      sameDayUntil: at(14),
      heldToNextDay: 0.15,
      toSend: [2, 30],
      toCancel: [10, 120],
    },
    deliveries: { afterSending: [45, 164], laterDay: [at(8), at(17, 30)] },
    reconciliation: {
      closer: 'Văn phòng bán hàng',
      closeAt: at(17, 45),
      closeSpread: 30,
      short: { odds: 0.2, by: [5000, 50000], step: 5000 },
      over: { odds: 0.04, by: [5000, 20000], step: 5000 },
    },
  },
  S2: {
    id: 'S2',
    trade: 'Drinks and household goods wholesale to grocery shops',
    staff: {
      headcount: 60,
      hireEvery: 10,
      leaveEvery: 10,
      former: 4,
      departments: [
        { name: 'Kinh doanh tuyến', permissions: view, share: 22, licences: [], plate: 'moto' },
        { name: 'Kho', permissions: view, share: 16, licences: [], plate: null },
        { name: 'Giao hàng', permissions: driving, share: 14, licences: ['B2', 'C'], plate: 'car' },
        { name: 'Văn phòng', permissions: office, share: 8, licences: [], plate: null },
      ],
      positions,
      numbering: { prefix: 'NV-', digits: 3 },
    },
    lists: {
      customers: 80,
      customerKinds: ['Tạp hóa', 'Cửa hàng tiện lợi', 'Đại lý', 'Quán', 'Siêu thị mini'],
      customerPrefix: 'KH-',
      products: 250,
      productPrefix: 'SP-',
      families: [
        {
          noun: 'Nước ngọt',
          variants: ['Cola', 'Chanh', 'Cam', 'Soda', 'Nho', 'Dâu', 'Gừng', 'Me', 'Sữa bắp', 'Tắc'],
          sizes: ['lon 330ml', 'chai 390ml', 'chai 1,5L'],
          unit: 'thùng',
          from: 150000,
          to: 260000,
        },
        {
          noun: 'Nước suối',
          variants: ['Núi Xanh', 'Suối Mát', 'Khe Trong', 'Mây Bạc', 'Đồi Thông', 'Thạch Lam'],
          sizes: ['chai 500ml', 'chai 1,5L', 'bình 5L'],
          unit: 'thùng',
          from: 45000,
          to: 110000,
        },
        {
          noun: 'Bia',
          variants: ['vàng', 'đen', 'lạnh', 'tươi', 'nhẹ', 'đặc biệt', 'xuất khẩu', 'thủ công'],
          sizes: ['lon 330ml', 'chai 330ml', 'chai 450ml', 'lon 500ml'],
          unit: 'thùng',
          from: 180000,
          to: 420000,
        },
        {
          noun: 'Sữa',
          variants: [
            'tươi',
            'đặc',
            'chua',
            'ít đường',
            'có đường',
            'socola',
            'dâu',
            'hạt',
            'gạo',
            'đậu nành',
          ],
          sizes: ['hộp 180ml', 'hộp 1L', 'bịch 220ml'],
          unit: 'thùng',
          from: 160000,
          to: 380000,
        },
        {
          noun: 'Mì gói',
          variants: [
            'bò',
            'gà',
            'tôm',
            'heo',
            'chua cay',
            'rau',
            'trứng',
            'sườn',
            'lẩu thái',
            'kim chi',
            'hải sản',
            'cua',
          ],
          sizes: ['gói 75g', 'ly 65g'],
          unit: 'thùng',
          from: 95000,
          to: 190000,
        },
        {
          noun: 'Dầu ăn',
          variants: ['đậu nành', 'hướng dương', 'cải', 'olive', 'mè', 'dừa'],
          sizes: ['chai 1L', 'chai 2L', 'can 5L'],
          unit: 'thùng',
          from: 260000,
          to: 780000,
        },
        {
          noun: 'Nước mắm, nước tương',
          variants: ['cá cơm', 'cá linh', 'nhĩ', 'đậu nành', 'ớt', 'hầm', 'chay', 'tỏi'],
          sizes: ['chai 500ml', 'chai 900ml'],
          unit: 'thùng',
          from: 130000,
          to: 360000,
        },
        {
          noun: 'Bột giặt',
          variants: [
            'hương chanh',
            'hương hoa',
            'hương nắng',
            'khử mùi',
            'trắng sáng',
            'diệt khuẩn',
            'cho máy',
            'đậm đặc',
          ],
          sizes: ['gói 400g', 'túi 800g', 'túi 3kg'],
          unit: 'thùng',
          from: 150000,
          to: 520000,
        },
        {
          noun: 'Nước rửa chén',
          variants: ['chanh', 'trà xanh', 'lô hội', 'khử mùi', 'bạc hà', 'cam'],
          sizes: ['chai 750g', 'can 3,6kg'],
          unit: 'thùng',
          from: 120000,
          to: 340000,
        },
        {
          noun: 'Giấy vệ sinh',
          variants: [
            '2 lớp',
            '3 lớp',
            'không lõi',
            'cuộn lớn',
            'cuộn nhỏ',
            'hương lài',
            'trắng',
            'tre',
          ],
          sizes: ['lốc 10 cuộn', 'lốc 24 cuộn'],
          unit: 'thùng',
          from: 90000,
          to: 280000,
        },
        {
          noun: 'Cà phê hòa tan',
          variants: [
            'sữa',
            'đen',
            'đá',
            'sữa dừa',
            'mocha',
            'ba trong một',
            'đậm vị',
            'ít ngọt',
            'hạnh nhân',
            'caramel',
          ],
          sizes: ['hộp 20 gói', 'hộp 50 gói', 'bịch 100 gói'],
          unit: 'thùng',
          from: 85000,
          to: 310000,
        },
        {
          noun: 'Trà đóng chai',
          variants: ['xanh', 'chanh', 'đào', 'ô long', 'lài', 'atiso', 'gừng', 'sen'],
          sizes: ['chai 450ml', 'chai 1L'],
          unit: 'thùng',
          from: 110000,
          to: 230000,
        },
      ],
      services: [{ name: 'Phí giao hàng theo chuyến', unit: 'chuyến', price: 150000 }],
    },
    orders: {
      perDay: 30,
      made: [at(7, 30), at(17, 30)],
      lines: [2, 6],
      serviceLine: 0.1,
      quantities: { thùng: [2, 24], chuyến: [1, 1] },
      otherQuantity: [1, 2],
      draft: 0.05,
      cancelled: 0.04,
      sameDayUntil: at(14),
      heldToNextDay: 0.15,
      toSend: [2, 30],
      toCancel: [10, 120],
    },
    deliveries: { afterSending: [45, 164], laterDay: [at(8), at(17, 30)] },
    reconciliation: {
      closer: 'Văn phòng',
      closeAt: at(17, 45),
      closeSpread: 30,
      short: { odds: 0.2, by: [5000, 50000], step: 5000 },
      over: { odds: 0.04, by: [5000, 20000], step: 5000 },
    },
  },
};
