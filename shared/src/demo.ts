import type { TenantConfig } from './config';
import type { Presses } from './presses';
import { DEMO_PROOFS } from './demo-proofs';
import type { CustomField, StaffSwitches } from './fields';
import type { FlowColour, FlowConfig } from './flow-config';
import { type Line } from './line';
import { newFiledId } from './ids';
import type { Customer, Product } from './lists';
import {
  amountOf,
  addDays,
  dayCode,
  type DeliveryRequest,
  type Driver,
  type Order,
  type OrderState,
  ORDER_NUMBERING,
  type Priced,
  priceLines,
  REQUEST_NUMBERING,
  requestOrderOf,
  type RequestState,
  serverDay,
  noteIdsOf,
  sharedOut,
  withPayment,
  totalOf,
} from './orders';
import { driverDay, type Reconciliation, withClosePayments } from './reconciliations';
import type { Employee, StaffSetup, UnitLink } from './staff';
import { vietnamAt } from './vietnam';

/** The demo company's colour: the stock steel palette's shade 7, as Settings › Branding's steel swatch stores it. */
const DEMO_COLOUR = '#3e618c';

/** The demo company's logo, which the data set holds as a picture of its own, its tile in the demo's colour. */
export const DEMO_LOGO = `data:image/svg+xml;base64,${btoa(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="10" fill="${DEMO_COLOUR}"/><path d="M13 33V15l11 12 11-12v18" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/></svg>`,
)}`;

/** An invented company, never a client's. Fixed, so every walk starts from the same screens. The
 * one data set that seeds both the fake `Api` and the stack's generator. */
export const DEMO_CONFIG: TenantConfig = {
  name: 'Minh Phát',
  colour: DEMO_COLOUR,
  whiteHeader: false,
  whiteMenu: false,
  menuIcons: true,
  languages: ['vi', 'en'],
  defaultLanguage: 'vi',
  formattedName: '',
  description: '',
  prices: true,
};

export const DEMO_CODE = 'demo';
/** The name the demo company's root signs in with: the BFF's own root name. */
export const DEMO_ROOT_NAME = 'root';
export const OPERATOR_NAME = 'operator';
/** The data set's and the tests' ids: the number under zeros, in an id's form, so a screen and a failed line read the same each time. A real id never looks so: its first characters are the time it was made. */
export const demoId = (n: number) => String(n).padStart(26, '0');
/** The operator's minted id, which a passkey's answer names. */
export const DEMO_OPERATOR_ID = demoId(201);
/** The data set's active colleague, whose new link and delete the walk shows. */
export const DEMO_COLLEAGUE_ID = demoId(203);
/** The operator the join link in the data set is for: invited, with no passkey yet. */
export const DEMO_INVITED_NAME = 'Lan Anh';
/** That link's token, 43 characters in the token's form. */
export const DEMO_JOIN_TOKEN = 'demo-join-link-for-the-fake-run-00000000000';

/** The operator's own passkeys, a laptop's and a phone's, one never used; the laptop's is named, the
 * phone's is one made before names, so it reads by its day. Each is made at noon UTC, so its day
 * reads the same in every zone from UTC-11 to UTC+11. */
export const DEMO_PASSKEYS: {
  id: string;
  name: string | null;
  addedAt: number;
  lastUsedAt: number | null;
}[] = [
  {
    // The id is a credential's, base64url of 'demo-passkey-laptop', so a device that holds it answers
    // with the id the BFF stored (a walk touches this one through the stack's `CREDO_OPERATOR_PASSKEY`).
    id: 'ZGVtby1wYXNza2V5LWxhcHRvcA',
    name: 'Mac · Chrome',
    addedAt: Date.UTC(2026, 9, 5, 12),
    lastUsedAt: Date.UTC(2026, 9, 28, 12),
  },
  { id: 'demo-passkey-phone', name: null, addedAt: Date.UTC(2026, 9, 25, 12), lastUsedAt: null },
];

/** The code of the data set's person who holds passkeys, the office's manager. */
export const DEMO_PERSON_PASSKEYS_CODE = 'EMP-0001';

/** That person's two passkeys, an iPhone's used on 3 November and a PC's never, each made at noon
 * UTC before the data set's today, as the person's own list shows them. */
export const DEMO_PERSON_PASSKEYS: {
  id: string;
  name: string;
  addedAt: number;
  lastUsedAt: number | null;
}[] = [
  {
    id: 'demo-person-passkey-iphone',
    name: 'iPhone · Safari',
    addedAt: Date.UTC(2026, 9, 5, 12),
    lastUsedAt: Date.UTC(2026, 10, 3, 12),
  },
  {
    id: 'demo-person-passkey-pc',
    name: 'Windows · Chrome',
    addedAt: Date.UTC(2026, 9, 29, 12),
    lastUsedAt: null,
  },
];

/** The operators the roster page shows, as the operator is shown them: the operator themselves, made
 * by the command line; a colleague added by an operator since deleted (no adder shown); and the
 * invited one the join link is for. Each time is noon UTC, like every time here. */
export const DEMO_TEAM: {
  id: string;
  name: string;
  state: 'invited' | 'active';
  addedBy: string | null;
  addedByTerminal: boolean;
  addedAt: number;
  passkeys: number;
  signedInAt: number | null;
}[] = [
  {
    id: DEMO_OPERATOR_ID,
    name: OPERATOR_NAME,
    state: 'active',
    addedBy: null,
    addedByTerminal: true,
    addedAt: Date.UTC(2026, 9, 5, 12),
    passkeys: 2,
    signedInAt: Date.UTC(2026, 9, 30, 12),
  },
  {
    id: DEMO_COLLEAGUE_ID,
    name: 'Minh Quân',
    state: 'active',
    addedBy: null,
    addedByTerminal: false,
    addedAt: Date.UTC(2026, 9, 12, 12),
    passkeys: 1,
    signedInAt: Date.UTC(2026, 9, 27, 12),
  },
  {
    id: demoId(202),
    name: DEMO_INVITED_NAME,
    state: 'invited',
    addedBy: OPERATOR_NAME,
    addedByTerminal: false,
    addedAt: Date.UTC(2026, 9, 29, 12),
    passkeys: 0,
    signedInAt: null,
  },
];

/** The clients the operator's list shows: the demo company and two more invented ones, never a
 * real client's. Each time is noon UTC, so its day reads the same in every zone from UTC-11 to
 * UTC+11. */
export const DEMO_CLIENTS: { code: string; name: string; madeAt: number }[] = [
  { code: DEMO_CODE, name: DEMO_CONFIG.name, madeAt: Date.UTC(2026, 8, 14, 12) },
  { code: 'hoa-sen', name: 'Hoa Sen', madeAt: Date.UTC(2026, 9, 2, 12) },
  { code: 'binh-an', name: 'Bình An', madeAt: Date.UTC(2026, 9, 21, 12) },
];

/** The company waiting for a credo operator's approval, as the operator's list shows it: an invented
 * company, never a real client's, sent at noon UTC the day before the data set's today. */
export const DEMO_SIGN_UPS: {
  code: string;
  name: string;
  contactName: string;
  contactPhone: string;
  sentAt: number;
}[] = [
  {
    code: 'son-ha',
    name: 'Sơn Hà Vật Liệu',
    contactName: 'Lê Minh Châu',
    contactPhone: '0903 555 012',
    sentAt: Date.UTC(2026, 10, 3, 12),
  },
];

/** The services the status page shows, fixed at their source so the fake's screens and the stack's
 * read the same: one build for the app, the BFF and c-storage (the commit they were built from,
 * as a short hash); how long the BFF and c-storage took; and when it was last checked, at noon UTC
 * like every time here. `driftBuild` is c-storage's when a deploy is half done: it ships first. */
export const DEMO_SERVICES = {
  build: '4e1a9c7',
  driftBuild: 'b72d0f3',
  bffMs: 42,
  storageMs: 7,
  checkedAt: Date.UTC(2026, 9, 31, 12),
};

/** The boxes the operator's form lists on the fake: the home box, which holds the data set's
 * companies, and a second, empty one with more room. Free disk in bytes; no company counts here,
 * since the fake counts the companies as the operator makes them. */
export const DEMO_BOXES = [
  { name: 'home', freeBytes: 38 * 1024 ** 3 },
  { name: 'b2', freeBytes: 112 * 1024 ** 3 },
];

/** The secret of the QR code the data set holds for one person, whose link the phone's walk opens. */
export const DEMO_QR_SECRET = 'fake-qr-secret-0001';
/** The same for the driver `EMP-0005`, whose link the driver's walk opens on the fake. */
export const DEMO_DRIVER_QR_SECRET = 'fake-qr-secret-0005';

const DEPARTMENTS = { warehouse: demoId(1), office: demoId(2), delivery: demoId(3) };
const POSITIONS = { manager: demoId(11), staff: demoId(12), trainee: demoId(13) };

/** The company's own fields: one of each kind, the choice and the date shown in the list. */
export const DEMO_CUSTOM_FIELDS: CustomField[] = [
  {
    key: 'contract',
    label: { vi: 'Loại hợp đồng', en: 'Contract type' },
    kind: 'choice',
    options: [
      { value: 'probation', label: { vi: 'Thử việc', en: 'Probation' } },
      { value: 'permanent', label: { vi: 'Chính thức', en: 'Permanent' } },
    ],
    inList: true,
  },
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

/** The company's own fields of its customers: the group, a choice shown in the list, and the tax number, a text. */
export const DEMO_CUSTOMER_FIELDS: CustomField[] = [
  {
    key: 'group',
    label: { vi: 'Nhóm khách hàng', en: 'Customer group' },
    kind: 'choice',
    options: [
      { value: 'dealer', label: { vi: 'Đại lý', en: 'Dealer' } },
      { value: 'contractor', label: { vi: 'Nhà thầu', en: 'Contractor' } },
      { value: 'retail', label: { vi: 'Khách lẻ', en: 'Retail' } },
    ],
    inList: true,
  },
  {
    key: 'taxId',
    label: { vi: 'Mã số thuế', en: 'Tax number' },
    kind: 'text',
    options: [],
    inList: false,
  },
];

/** The company's own fields of its products: the brand, a text shown in the list, and the weight in kilograms, a number. */
export const DEMO_PRODUCT_FIELDS: CustomField[] = [
  {
    key: 'brand',
    label: { vi: 'Thương hiệu', en: 'Brand' },
    kind: 'text',
    options: [],
    inList: true,
  },
  {
    key: 'weight',
    label: { vi: 'Khối lượng (kg)', en: 'Weight (kg)' },
    kind: 'number',
    options: [],
    inList: false,
  },
];

/** The tag of what a company of the demo was made with, before a save in the tab. */
export const DEMO_MADE_TAG = demoId(950);

/** What the operator keeps on for the demo company: every item of a person. */
export const DEMO_STAFF_SWITCHES: StaffSwitches = {
  avatar: true,
  personalPhone: true,
  shortName: true,
  idCard: true,
  licence: true,
  birthDate: true,
  startDate: true,
  address: true,
};

/** The demo company's departments and positions, with what each may do (the office sees personal
 * information, the warehouse does not, and reads products, orders and delivery requests and changes none), the second phone, the photo, the short name, the ID card and
 * the licence switched on, its own fields and its numbering. */
export const DEMO_STAFF_SETUP: StaffSetup = {
  departments: [
    {
      id: DEPARTMENTS.warehouse,
      name: 'Kho',
      colourSlot: 1,
      permissions: {
        'staff.canView': true,
        'products.canView': true,
        'orders.canView': true,
        'deliveries.canView': true,
      },
      extra: {},
    },
    {
      id: DEPARTMENTS.office,
      name: 'Văn phòng',
      colourSlot: 7,
      permissions: {
        'staff.canView': true,
        'staff.canCreate': true,
        'staff.canEdit': true,
        'staff.canSeePersonal': true,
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
      },
      extra: {},
    },
    {
      id: DEPARTMENTS.delivery,
      name: 'Giao hàng',
      colourSlot: 5,
      permissions: { 'deliveries.canDeliver': true },
      extra: {},
    },
  ],
  positions: [
    { id: POSITIONS.manager, name: 'Quản lý', permissions: { 'staff.canDelete': true }, extra: {} },
    { id: POSITIONS.staff, name: 'Nhân viên', permissions: {}, extra: {} },
    {
      id: POSITIONS.trainee,
      name: 'Thực tập',
      permissions: { 'staff.canEdit': false },
      extra: {},
    },
  ],
  fields: { ...DEMO_STAFF_SWITCHES, email: true, qr: true, passkey: true },
  customFields: DEMO_CUSTOM_FIELDS,
  numbering: { prefix: 'EMP-', digits: 4 },
  extra: {},
};

/** A flat one-pixel image, the one invented photo: the data set's photos by person. */
const PHOTO =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const link = ({ id: unit, name }: { id: string; name: string }) => ({ id: unit, name });
const [warehouse, office, delivery] = DEMO_STAFF_SETUP.departments.map(link) as [
  UnitLink,
  UnitLink,
  UnitLink,
];
const [manager, staff, trainee] = DEMO_STAFF_SETUP.positions.map(link) as [
  UnitLink,
  UnitLink,
  UnitLink,
];

/** About eight invented people, with phones and notes: the office's manager, two with permissions
 * of their own, one who left, one in no department; some with the company's own fields. */
export const DEMO_EMPLOYEES: Employee[] = [
  {
    id: demoId(101),
    code: 'EMP-0001',
    name: 'Nguyễn Thị Lan',
    department: office,
    position: manager,
    permissions: {},
    archived: false,
    shortName: 'Lan',
    personal: {
      idCard: '000100000001',
      startDate: '2022-02-14',
      birthDate: '1988-06-09',
      address: '12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
    },
    extra: { phone: '0903 111 001', note: 'Phụ trách nhân sự.' },
  },
  {
    id: demoId(102),
    code: 'EMP-0002',
    name: 'Trần Văn Hùng',
    department: office,
    position: staff,
    permissions: { 'staff.canDelete': true },
    archived: false,
    shortName: 'Hùng T.',
    personal: { idCard: '000100000002' },
    extra: { phone: '0903 111 002', note: 'Được lưu trữ nhân viên, theo lời quản lý.' },
  },
  {
    id: demoId(103),
    code: 'EMP-0003',
    name: 'Lê Minh Châu',
    department: warehouse,
    position: manager,
    permissions: { 'settings.canEdit': true },
    archived: false,
    shortName: 'Châu',
    personal: { idCard: '000100000003', startDate: '2024-03-04', birthDate: '1991-11-23' },
    extra: { phone: '0903 111 003', started: '2024-03-04' },
  },
  {
    id: demoId(104),
    code: 'EMP-0004',
    name: 'Phạm Quốc Bảo',
    department: warehouse,
    position: staff,
    permissions: {},
    archived: false,
    extra: { phone: '0903 111 004', personalPhone: '0903 222 004' },
  },
  {
    id: demoId(105),
    code: 'EMP-0005',
    name: 'Võ Thanh Tùng',
    department: delivery,
    position: staff,
    permissions: {},
    archived: false,
    shortName: 'Tùng',
    personal: {
      idCard: '000100000005',
      licence: { number: 'C0054321', class: 'C', expires: '2029-08-21' },
      startDate: '2023-08-21',
      birthDate: '1985-01-30',
      address: '45 Lê Lợi, Quận 3, TP. Hồ Chí Minh',
    },
    extra: {
      phone: '0903 111 005',
      note: 'Lái xe tải nhỏ.',
      contract: 'permanent',
      started: '2023-08-21',
      plate: '51C-123.45',
      dependants: 2,
    },
  },
  {
    id: demoId(106),
    code: 'EMP-0006',
    name: 'Đặng Hoài Nam',
    department: delivery,
    position: trainee,
    permissions: {},
    archived: false,
    shortName: 'Nam',
    personal: { licence: { class: 'B2' } },
    extra: { phone: '0903 111 006', contract: 'probation', started: '2026-09-01' },
  },
  {
    id: demoId(107),
    code: 'EMP-0007',
    name: 'Bùi Ngọc Anh',
    department: null,
    position: null,
    permissions: {},
    archived: false,
    extra: { phone: '0903 111 007', note: 'Chưa xếp phòng ban.' },
  },
  {
    id: demoId(108),
    code: 'EMP-0008',
    name: 'Hoàng Gia Huy',
    department: warehouse,
    position: staff,
    permissions: {},
    archived: true,
    extra: { phone: '0903 111 008', note: 'Đã nghỉ việc.' },
  },
];

const MORE_NAMES = [
  'Nguyễn Văn An',
  'Trần Thị Bích',
  'Lê Hoàng Cường',
  'Phạm Thị Dung',
  'Huỳnh Minh Đức',
  'Vũ Thị Giang',
  'Đỗ Quang Hải',
  'Ngô Thị Hạnh',
  'Dương Văn Khánh',
  'Lý Thị Kim',
  'Trịnh Văn Long',
  'Mai Thị Mỹ',
  'Phan Anh Nam',
  'Đinh Thị Oanh',
  'Tạ Minh Phúc',
  'Cao Thị Quyên',
  'Lương Văn Sơn',
  'Hà Thị Thảo',
  'Châu Quốc Thịnh',
  'Từ Thị Uyên',
  'Kiều Văn Việt',
  'La Thị Xuân',
  'Quách Gia Bảo',
  'Lâm Thị Yến',
  'Bạch Văn Tài',
  'Thái Thị Phượng',
  'Diệp Minh Triết',
  'Tôn Thị Nhung',
  'Hồ Văn Lộc',
  'Lại Thị Hoa',
];

/** The places in `MORE_NAMES` of the three people with no department and no position, and of the four who are locked. */
const MORE_NONE = [4, 13, 22];
const MORE_LOCKED = [6, 15, 24, 27];

/** Thirty more invented people, `EMP-0009` to `EMP-0038`, for the demo environment alone (`pnpm local`, and ridge's demo made from it), so a list of about 38 shows its pages. Plain: the departments and positions spread by place, four locked, three in no department, and every third with the company's contract type and date. Fixed values, nothing at random. The fake, the walk's own clients and the tests read `DEMO_EMPLOYEES`, never these. */
export const DEMO_MORE_EMPLOYEES: Employee[] = MORE_NAMES.map((name, at) => {
  const none = MORE_NONE.includes(at);
  const day = `2025-${String((at % 12) + 1).padStart(2, '0')}-${String((at % 27) + 1).padStart(2, '0')}`;
  return {
    id: demoId(111 + at),
    code: `EMP-${String(9 + at).padStart(4, '0')}`,
    name,
    department: none ? null : [warehouse, office, delivery][at % 3],
    position: none ? null : at % 7 === 0 ? manager : at % 5 === 0 ? trainee : staff,
    permissions: {},
    archived: MORE_LOCKED.includes(at),
    extra: {
      phone: `0903 333 ${String(9 + at).padStart(3, '0')}`,
      ...(at % 3 === 0 ? { contract: at % 2 === 0 ? 'permanent' : 'probation', started: day } : {}),
    },
  };
});

/** The one invented photo, Châu's. */
export const DEMO_PHOTOS: Record<string, string> = { [demoId(103)]: PHOTO };

/** One row of the import file the demo company's root chooses, by the key of the column it fills:
 * a built-in column's name, or the key of one of the company's own fields. A column is left out
 * of a row that gives nothing. */
export type DemoImportRow = Partial<
  Record<
    | 'name'
    | 'code'
    | 'phone'
    | 'personalPhone'
    | 'department'
    | 'position'
    | 'note'
    | 'shortName'
    | 'idCard'
    | 'licenceNumber'
    | 'licenceClass'
    | 'licenceExpires'
    | 'birthDate'
    | 'startDate'
    | 'address'
    | 'contract'
    | 'started'
    | 'plate'
    | 'dependants',
    string
  >
>;

/** The staff file the demo company's root chooses (group D): three rows that hold, with the code
 * numbered, the code given and the company's own fields; five that do not, one for each reason, in
 * the order the preview lists them: a code taken in the company, no name, a department the company
 * lacks, a code an earlier row gave, a value a field refuses. */
export const DEMO_IMPORT_ROWS: DemoImportRow[] = [
  {
    name: 'Mai Linh',
    phone: '0909 123 456',
    department: 'Kho',
    position: 'Nhân viên',
    note: 'Mới vào làm.',
    shortName: 'Linh',
    startDate: '2026-11-02',
  },
  {
    name: 'Ngô Thu Hà',
    code: 'EMP-0100',
    phone: '0909 777 888',
    department: 'Văn phòng',
    position: 'Thực tập',
    contract: 'probation',
    started: '2026-10-01',
    idCard: '000200000100',
    licenceClass: 'B2',
    birthDate: '1999-04-12',
  },
  {
    name: 'Lý Quang Minh',
    code: 'EMP-0101',
    department: 'Giao hàng',
    position: 'Nhân viên',
    plate: '51C-678.90',
    dependants: '3',
  },
  { name: 'Hồ Bảo Trân', code: 'EMP-0002', department: 'Kho' },
  { code: 'EMP-0102', phone: '0909 000 111' },
  { name: 'Đinh Công Sơn', department: 'Kế toán' },
  { name: 'Phan Thị Yến', code: 'EMP-0100' },
  { name: 'Dương Văn Tài', dependants: 'two' },
];

/** Six invented customers of the demo company, in code order, each with a phone, an address and a group, and
 * one with a note and three with a tax number. */
export const DEMO_CUSTOMERS: Customer[] = [
  {
    id: demoId(201),
    code: 'KH-001',
    name: 'Cửa hàng Vật liệu Hưng Thịnh',
    extra: {
      phone: '0908 220 001',
      address: '12 Nguyễn Trãi, Quận 5',
      note: 'Lấy hàng sáng thứ Hai.',
      group: 'dealer',
      taxId: '0301234567',
    },
  },
  {
    id: demoId(202),
    code: 'KH-002',
    name: 'Công ty Xây dựng An Phú',
    extra: {
      phone: '0908 220 002',
      address: '88 Lê Văn Việt, TP. Thủ Đức',
      group: 'contractor',
      taxId: '0309876543',
    },
  },
  {
    id: demoId(203),
    code: 'KH-003',
    name: 'Anh Tuấn, thầu xây nhà',
    extra: { phone: '0908 220 003', address: '5 Đường số 7, Bình Tân', group: 'contractor' },
  },
  {
    id: demoId(204),
    code: 'KH-004',
    name: 'Đại lý Sắt thép Phước Lộc',
    extra: {
      phone: '0908 220 004',
      address: '301 Quốc lộ 1A, Bình Chánh',
      group: 'dealer',
    },
  },
  {
    id: demoId(205),
    code: 'KH-005',
    name: 'Cô Hạnh, sửa nhà',
    extra: { phone: '0908 220 005', address: '17 Hoàng Hoa Thám, Tân Bình', group: 'retail' },
  },
  {
    id: demoId(206),
    code: 'KH-006',
    name: 'Nhà thầu Bảo Long',
    extra: {
      phone: '0908 220 006',
      address: '240 Phan Văn Hớn, Quận 12',
      group: 'contractor',
      taxId: '0305551212',
    },
  },
];

/** Seven invented products of the demo company, in code order, by the bag, the tonne, the thousand
 * and the cubic metre, one with a note, three with a brand (cement, steel, paint) and three with a weight in kilograms, and one not stocked: a delivery fee, by the trip. */
export const DEMO_PRODUCTS: Product[] = [
  {
    id: demoId(307),
    code: 'DV-001',
    name: 'Phí giao hàng theo chuyến',
    unit: 'chuyến',
    price: 150_000,
    stocked: false,
    extra: {},
  },
  {
    id: demoId(301),
    code: 'VT-001',
    name: 'Xi măng PCB40',
    unit: 'bao',
    price: 95_000,
    stocked: true,
    extra: { note: 'Bao 50 kg.', brand: 'Hà Tiên', weight: 50 },
  },
  {
    id: demoId(302),
    code: 'VT-002',
    name: 'Cát xây tô',
    unit: 'm³',
    price: 320_000,
    stocked: true,
    extra: { weight: 1500 },
  },
  {
    id: demoId(303),
    code: 'VT-003',
    name: 'Đá 1x2',
    unit: 'm³',
    price: 410_000,
    stocked: true,
    extra: { weight: 1400 },
  },
  {
    id: demoId(304),
    code: 'VT-004',
    name: 'Gạch ống 4 lỗ',
    unit: 'nghìn viên',
    price: 1_650_000,
    stocked: true,
    extra: {},
  },
  {
    id: demoId(305),
    code: 'VT-005',
    name: 'Thép phi 8',
    unit: 'tấn',
    price: 15_800_000,
    stocked: true,
    extra: { brand: 'Hòa Phát' },
  },
  {
    id: demoId(306),
    code: 'VT-006',
    name: 'Sơn nước ngoại thất 18 L',
    unit: 'thùng',
    price: 1_890_000,
    stocked: true,
    extra: { brand: 'Dulux' },
  },
];

/** One row of a customers' or products' import file, by the key of the column it fills. A column is
 * left out of a row that gives nothing. */
export type DemoListRow = Partial<
  Record<'code' | 'name' | 'phone' | 'address' | 'unit' | 'price' | 'stocked' | 'note', string>
>;

/** The customers' file the demo company's root chooses: three rows that hold (the second typed in
 * lower case), one whose code the company has (KH-002) and one with no name, in the order the
 * preview lists them. */
export const DEMO_CUSTOMER_IMPORT_ROWS: DemoListRow[] = [
  {
    code: 'KH-007',
    name: 'Cửa hàng Minh Tâm',
    phone: '0909 330 007',
    address: '9 Lý Thường Kiệt, Quận 10',
  },
  {
    code: 'kh-008',
    name: 'Công ty TNHH Gia Khang',
    phone: '0909 330 008',
    address: '61 Cộng Hòa, Tân Bình',
    note: 'Thanh toán cuối tháng.',
  },
  { code: 'KH-009', name: 'Chú Sáu, thợ hồ', phone: '0909 330 009' },
  { code: 'KH-002', name: 'Xây dựng An Phú', phone: '0909 330 010' },
  { code: 'KH-011', phone: '0909 330 011' },
];

/** The products' file: three rows that hold (VT-007 and VT-008 with the stocked cell empty, which
 * reads Có; VT-009 says Có; the prices typed with a dot, none and a comma between the thousands),
 * one whose code the company has (VT-002) and one whose price is no price. */
export const DEMO_PRODUCT_IMPORT_ROWS: DemoListRow[] = [
  { code: 'VT-007', name: 'Xi măng đen PC30', unit: 'bao', price: '88.000' },
  {
    code: 'VT-008',
    name: 'Cát san lấp',
    unit: 'm³',
    price: '180000',
    note: 'Giao tận công trình.',
  },
  { code: 'vt-009', name: 'Ống nhựa PVC phi 60', unit: 'cây', price: '72,000', stocked: 'Có' },
  { code: 'VT-002', name: 'Cát xây tô', unit: 'm³', price: '320000' },
  { code: 'VT-011', name: 'Đá mi bụi', unit: 'm³', price: 'thương lượng' },
];

/** The day the data set's week ends on, the office's today: a Wednesday, the day of the demo. The
 * fake build and a scene take it as the page's today, and the walk fixes the browser's clock at
 * it, so no screen holds a day the run was made on. */
export const DEMO_TODAY = '2026-11-04';

/** One order of the week: a day (counted back from today), the hour it was made, the customer and
 * the products by code (a line may name the price it was saved at, when the product's has moved
 * since), its state, and for a confirmed one the driver by code, the day it was sent
 * for (counted from today), whether its request was cancelled since, and for one of today's the
 * time its driver delivered it. */
type OrderSpec = {
  back: number;
  time: string;
  customer: string;
  lines: [string, number, number?][];
  state: OrderState;
  driver?: string;
  sentFor?: number;
  requestState?: RequestState;
  deliveredAt?: string;
};

const WEEK_OF_ORDERS: OrderSpec[] = [
  {
    back: 6,
    time: '08:10',
    customer: 'KH-001',
    lines: [
      ['VT-001', 40],
      ['VT-002', 3],
    ],
    state: 'confirmed',
    driver: 'EMP-0005',
    sentFor: -6,
  },
  {
    back: 6,
    time: '10:45',
    customer: 'KH-003',
    lines: [['VT-004', 2]],
    state: 'confirmed',
    driver: 'EMP-0006',
    sentFor: -6,
  },
  {
    back: 5,
    time: '07:55',
    customer: 'KH-002',
    lines: [
      ['VT-005', 2],
      ['VT-003', 6],
    ],
    state: 'confirmed',
    driver: 'EMP-0005',
    sentFor: -5,
  },
  {
    back: 5,
    time: '14:20',
    customer: 'KH-005',
    lines: [['VT-006', 4]],
    state: 'cancelled',
    driver: 'EMP-0006',
    sentFor: -5,
    requestState: 'cancelled',
  },
  {
    back: 4,
    time: '09:05',
    customer: 'KH-004',
    lines: [['VT-005', 5]],
    state: 'confirmed',
    driver: 'EMP-0005',
    sentFor: -4,
  },
  {
    back: 3,
    time: '08:30',
    customer: 'KH-006',
    lines: [
      ['VT-001', 100],
      ['DV-001', 1],
    ],
    state: 'confirmed',
    driver: 'EMP-0006',
    sentFor: -3,
  },
  { back: 3, time: '15:40', customer: 'KH-001', lines: [['VT-003', 4]], state: 'draft' },
  {
    back: 2,
    time: '10:15',
    customer: 'KH-002',
    lines: [
      ['VT-004', 6],
      ['DV-001', 1],
    ],
    state: 'confirmed',
    driver: 'EMP-0005',
    sentFor: -2,
  },
  {
    back: 1,
    time: '09:40',
    customer: 'KH-003',
    lines: [['VT-002', 8]],
    state: 'confirmed',
    driver: 'EMP-0006',
    sentFor: -1,
  },
  {
    back: 1,
    time: '16:05',
    customer: 'KH-005',
    lines: [['VT-006', 2]],
    state: 'confirmed',
    driver: 'EMP-0005',
    sentFor: 0,
  },
  {
    back: 1,
    time: '17:10',
    customer: 'KH-004',
    lines: [
      ['VT-001', 60],
      ['VT-003', 5],
    ],
    state: 'confirmed',
    driver: 'EMP-0006',
    sentFor: 0,
  },
  {
    back: 0,
    time: '07:45',
    customer: 'KH-006',
    lines: [['VT-005', 3]],
    state: 'confirmed',
    driver: 'EMP-0005',
    sentFor: 0,
    deliveredAt: '09:30',
  },
  {
    back: 0,
    time: '09:20',
    customer: 'KH-001',
    lines: [
      ['VT-002', 5],
      ['VT-001', 20],
    ],
    state: 'confirmed',
    driver: 'EMP-0006',
    sentFor: 0,
  },
  {
    back: 0,
    time: '10:50',
    customer: 'KH-002',
    lines: [['VT-004', 3]],
    state: 'confirmed',
    driver: 'EMP-0005',
    sentFor: 0,
    requestState: 'cancelled',
  },
  { back: 0, time: '11:30', customer: 'KH-003', lines: [['VT-006', 2]], state: 'draft' },
  {
    back: 0,
    time: '13:05',
    customer: 'KH-005',
    lines: [['VT-001', 30]],
    state: 'confirmed',
    driver: 'EMP-0006',
    sentFor: 1,
  },
  // taken yesterday, before the cement's price rose from 90,000 to its 95,000 of today
  {
    back: 1,
    time: '16:10',
    customer: 'KH-002',
    lines: [
      ['VT-001', 20, 90_000],
      ['VT-003', 5],
    ],
    state: 'draft',
  },
];

/** The minutes after an order that its request is made, in the data set. */
const SENT_AFTER_MINUTES = 20;
/** The times of day a request of a past day was delivered at, in turn: after it was sent and before
 * 17:30. */
const PAST_DELIVERY_TIMES = ['14:00', '14:40', '15:20', '16:00'] as const;
const driverOf = (code: string): Driver => {
  const found = DEMO_EMPLOYEES.find((person) => person.code === code)!;
  return { id: found.id, code: found.code, name: found.name };
};

/** A week of the demo company's orders and their delivery requests at fixed times, ending on
 * `DEMO_TODAY`, numbered DH- and GH- by the day each was made, from 001 on each day, in the order they were made. One data set for the fake and
 * the stack's generator; a request is made for each confirmed order, and one is cancelled since.
 * Each request of a past day was delivered, with a drawn photo, and its order is fulfilled; of
 * today's, one was delivered before the walk's 10:00 and the rest wait. */
const WEEK = (() => {
  const orders: Order[] = [];
  const requests: DeliveryRequest[] = [];
  const photos: Record<string, string[]> = {};
  WEEK_OF_ORDERS.forEach((spec, index) => {
    const day = addDays(DEMO_TODAY, -spec.back);
    const customer = DEMO_CUSTOMERS.find((one) => one.code === spec.customer)!;
    const priced = priceLines(
      spec.lines.map(([code, quantity]) => ({
        productId: DEMO_PRODUCTS.find((one) => one.code === code)!.id,
        quantity,
      })),
      DEMO_PRODUCTS,
      true,
    ) as Extract<Priced, { kind: 'priced' }>; // every code is in the data set's lists, as its test reads
    // a line named with its saved price keeps it, the amount and the total following
    const lines = priced.lines.map((line, at) => {
      const saved = spec.lines[at][2];
      return saved === undefined
        ? line
        : { ...line, price: saved, amount: amountOf(saved, line.quantity) };
    });
    const total = totalOf(lines)!; // the data set prices every line
    const madeAt = vietnamAt(day, spec.time);
    const order: Order = {
      id: newFiledId('orders', day, demoId(401 + index)),
      number: dayCode(ORDER_NUMBERING, day, orders.filter((one) => one.day === day).length + 1),
      day,
      state: spec.state,
      customer: structuredClone(customer),
      lines,
      total,
      request: null,
      madeAt,
      extra: {},
    };
    orders.push(order);
    if (spec.driver === undefined) return;
    const request: DeliveryRequest = {
      id: newFiledId('deliveries', day, demoId(501 + index)),
      number: dayCode(
        REQUEST_NUMBERING,
        day,
        requests.filter((one) => one.order.day === day).length + 1,
      ),
      day: addDays(DEMO_TODAY, spec.sentFor as number),
      state: spec.requestState ?? 'waiting',
      driver: driverOf(spec.driver),
      order: requestOrderOf(order),
      customer: structuredClone(order.customer),
      lines: structuredClone(order.lines),
      total: order.total,
      madeAt: madeAt + SENT_AFTER_MINUTES * 60_000,
      extra: {},
    };
    requests.push(request);
    const deliveredTime =
      spec.deliveredAt ??
      (request.day < DEMO_TODAY
        ? PAST_DELIVERY_TIMES[requests.length % PAST_DELIVERY_TIMES.length]
        : undefined);
    if (request.state === 'waiting' && deliveredTime !== undefined) {
      request.state = 'delivered';
      request.deliveredAt = vietnamAt(request.day, deliveredTime);
      order.state = 'fulfilled';
      // every third delivered note holds two pictures, the second another of the three
      const drawn = Object.keys(photos).length;
      photos[request.id] =
        drawn % 3 === 2
          ? [DEMO_PROOFS[drawn % DEMO_PROOFS.length], DEMO_PROOFS[(drawn + 1) % DEMO_PROOFS.length]]
          : [DEMO_PROOFS[drawn % DEMO_PROOFS.length]];
    }
    // what the old rule called "Gấp": a delivery still waiting for the day its order was made
    if (request.state === 'waiting' && request.day === day) {
      order.urgent = true;
      request.order = requestOrderOf(order);
    }
    if (request.state === 'waiting' || request.state === 'delivered') {
      const { id: requestId, number, day: sentDay, driver } = request;
      order.request = { id: requestId, number, day: sentDay, driver };
    }
  });
  return { orders, requests, photos };
})();

export const DEMO_ORDERS: Order[] = WEEK.orders;
export const DEMO_DELIVERIES: DeliveryRequest[] = WEEK.requests;

/** The drawn photos of each delivered request, by the request's id: three pictures in turn, and every third request two
 * of them (different ones). */
export const DEMO_DELIVERY_PHOTOS: Record<string, string[]> = WEEK.photos;

/** The code the next order made today is given: the demo's today has its own orders, and the day's count goes on from them. */
export const DEMO_NEXT_ORDER_NUMBER = dayCode(
  ORDER_NUMBERING,
  DEMO_TODAY,
  WEEK.orders.filter((one) => one.day === DEMO_TODAY).length + 1,
);

/** The code the next request made today is given, as the walk's confirm makes it: the demo's today has its own
 * requests, and the day's count goes on from them. */
export const DEMO_NEXT_REQUEST_NUMBER = dayCode(
  REQUEST_NUMBERING,
  DEMO_TODAY,
  WEEK.requests.filter((one) => one.order.day === DEMO_TODAY).length + 1,
);

/** The picture the walks choose as the camera's file when a driver delivers: the first of the three. */
export const DEMO_WALK_PROOF: string = DEMO_PROOFS[0];

/** The hour the data set's office closes each driver's day, in Vietnam. */
const CLOSED_AT = '17:45';
/** The one day of the past that was closed short: yesterday's, `EMP-0006`'s, by this many đồng. */
const SHORT_BY = 20_000;

/** Every driver's day before `DEMO_TODAY` closed by `EMP-0001` at the day's end, with the cash
 * exactly what it was to collect but yesterday's `EMP-0006`, short `SHORT_BY`. Today's are open. A
 * driver whose only request of a day was cancelled has nothing to collect, and closes with no cash. */
export const DEMO_RECONCILIATIONS: Reconciliation[] = (() => {
  const manager = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0001')!;
  const days = [...new Set(DEMO_DELIVERIES.map((one) => one.day))]
    .filter((day) => day < DEMO_TODAY)
    .sort();
  return days.flatMap((day) => {
    const drivers = [
      ...new Map(
        DEMO_DELIVERIES.filter((one) => one.day === day).map((one) => [one.driver.id, one.driver]),
      ).values(),
    ].sort((a, b) => a.code.localeCompare(b.code));
    return drivers.map((driver): Reconciliation => {
      const { delivered, toCollect, collects } = driverDay(
        DEMO_DELIVERIES.filter((one) => one.day === day),
        driver.id,
      );
      const short = day === addDays(DEMO_TODAY, -1) && driver.code === 'EMP-0006' ? SHORT_BY : 0;
      const handedIn = toCollect - short;
      return {
        id: driver.id,
        day,
        driver,
        requests: delivered.map(({ id: requestId, number, total }) => ({
          id: requestId,
          number,
          total,
        })),
        // a day whose delivered notes hold no total has no cash: none of the three, as the close leaves it
        ...(collects ? { toCollect, handedIn, difference: handedIn - toCollect } : {}),
        closedBy: { id: manager.id, code: manager.code, name: manager.name },
        closedAt: vietnamAt(day, CLOSED_AT),
      };
    });
  });
})();

/** The orders as the stack leaves them after its seed: the cash of every delivered note of a closed day recorded as a
 * payment on its order (what a close records, by the closer at the close's time), and the first three confirmed orders
 * paid by hand by the root, by transfer, two in part and the third whole (`scripts/src/generator.ts`' `payByHand`), what
 * their notes have to collect lowered by it, so that every payment state is on the lists of the fake as on the stack's. Their ids are the data set's own. */
(() => {
  let made = 0;
  const newId = () => demoId(6000 + made++);
  for (const closed of DEMO_RECONCILIATIONS) {
    for (const note of closed.requests) {
      const request = DEMO_DELIVERIES.find(({ id }) => id === note.id)!;
      const order = DEMO_ORDERS.find(({ id }) => id === request.order.id)!;
      Object.assign(
        order,
        withClosePayments(order, [note], closed.day, closed.closedBy, closed.closedAt, newId),
      );
    }
  }
  DEMO_ORDERS.filter((one) => one.state === 'confirmed')
    .slice(0, 3)
    .forEach((order, at) => {
      const takenAt = order.madeAt + 60_000;
      // shared over its delivery notes as the route shares it (`sharedOut`)
      const notes = DEMO_DELIVERIES.filter(({ id }) => noteIdsOf(order).includes(id));
      const closed = new Set(
        DEMO_RECONCILIATIONS.flatMap(({ requests }) => requests.map(({ id }) => id)),
      );
      Object.assign(
        order,
        withPayment(order, {
          id: newId(),
          amount: at === 2 ? order.total! : Math.floor(order.total! / (at + 2)),
          day: serverDay(takenAt),
          method: 'transfer',
          by: { id: null, code: null, name: DEMO_ROOT_NAME },
          at: takenAt,
        }),
      );
      for (const changed of sharedOut(order, notes, closed)) {
        Object.assign(
          notes.find(({ id }) => id === changed.id)!,
          changed,
        );
      }
    });
})();

/** A company's own statuses for its orders and deliveries, the second config: the proof that the engine
 * knows no company. A delivery under way ("Đang giao") puts its order there too. */
export const DEMO_OWN_STATUSES: FlowConfig = {
  kinds: {
    order: {
      statuses: [
        { key: 'confirmed', stage: 'confirmed', word: { vi: 'Chờ giao', en: 'To deliver' } },
        {
          key: 'on-the-way',
          stage: 'confirmed',
          word: { vi: 'Đang giao', en: 'On its way' },
          colour: 'hue-3',
          act: { vi: 'Bắt đầu giao', en: 'Start delivery' },
        },
        { key: 'fulfilled', stage: 'fulfilled', word: { vi: 'Hoàn tất', en: 'Done' } },
      ],
      moves: [
        ['confirmed', 'on-the-way'],
        ['on-the-way', 'confirmed'],
      ],
      goods: { confirmed: 'held', 'on-the-way': 'held', fulfilled: 'out' },
    },
    request: {
      statuses: [
        { key: 'waiting', stage: 'waiting', word: { vi: 'Chờ lấy hàng', en: 'To pick up' } },
        {
          key: 'picked-up',
          stage: 'waiting',
          word: { vi: 'Đang giao', en: 'On its way' },
          colour: 'hue-3',
          act: { vi: 'Đã lấy hàng', en: 'Picked up' },
          actColour: 'hue-3',
        },
      ],
      moves: [
        ['waiting', 'picked-up'],
        ['picked-up', 'waiting'],
      ],
    },
  },
  rules: [
    {
      key: 'delivered-fulfils',
      when: { kind: 'request', status: 'delivered' },
      then: { link: 'order', status: 'fulfilled' },
    },
    {
      key: 'cancelled-frees',
      when: { kind: 'request', status: 'cancelled' },
      then: { link: 'order', status: 'confirmed' },
    },
    {
      key: 'on-its-way',
      when: { kind: 'request', status: 'picked-up' },
      then: { link: 'order', status: 'on-the-way' },
    },
    {
      key: 'back-to-wait',
      when: { kind: 'request', status: 'waiting' },
      then: { link: 'order', status: 'confirmed' },
    },
  ],
};

/** A third company: it sets its order's goods aside when they are prepared ("Đã soạn hàng") and takes them out of the
 * warehouse when the driver takes them. Its deliveries are the second company's. */
export const DEMO_PREPARED: FlowConfig = {
  kinds: {
    order: {
      statuses: [
        { key: 'confirmed', stage: 'confirmed', word: { vi: 'Đã xác nhận', en: 'Confirmed' } },
        { key: 'prepared', stage: 'confirmed', word: { vi: 'Đã soạn hàng', en: 'Prepared' } },
        { key: 'on-the-way', stage: 'confirmed', word: { vi: 'Đang giao', en: 'On its way' } },
        { key: 'fulfilled', stage: 'fulfilled', word: { vi: 'Hoàn tất', en: 'Done' } },
      ],
      moves: [
        ['confirmed', 'prepared'],
        ['prepared', 'confirmed'],
        ['confirmed', 'on-the-way'],
        ['prepared', 'on-the-way'],
        ['on-the-way', 'prepared'],
        ['on-the-way', 'confirmed'],
      ],
      goods: { confirmed: 'free', prepared: 'held', 'on-the-way': 'out', fulfilled: 'out' },
    },
    request: DEMO_OWN_STATUSES.kinds.request,
  },
  rules: DEMO_OWN_STATUSES.rules.map((rule) =>
    rule.key === 'back-to-wait' ? { ...rule, then: { link: 'order', status: 'prepared' } } : rule,
  ),
};

/** A fourth company: it confirms an order first, its goods set aside ("Chờ kho"), and gives it to a driver and a day
 * once the warehouse has prepared it ("Đã soạn hàng"). Its goods leave the warehouse when the driver takes them. */
export const DEMO_WAREHOUSE: FlowConfig = {
  kinds: {
    order: {
      statuses: [
        { key: 'confirmed', stage: 'confirmed', word: { vi: 'Chờ kho', en: 'With the warehouse' } },
        { key: 'prepared', stage: 'confirmed', word: { vi: 'Đã soạn hàng', en: 'Prepared' } },
        { key: 'on-the-way', stage: 'confirmed', word: { vi: 'Đang giao', en: 'On its way' } },
        { key: 'fulfilled', stage: 'fulfilled', word: { vi: 'Hoàn tất', en: 'Done' } },
      ],
      moves: [
        ['confirmed', 'prepared'],
        ['prepared', 'confirmed'],
        ['confirmed', 'on-the-way'],
        ['on-the-way', 'confirmed'],
        ['prepared', 'on-the-way'],
        ['on-the-way', 'prepared'],
      ],
      goods: { confirmed: 'held', prepared: 'held', 'on-the-way': 'out', fulfilled: 'out' },
      confirmFirst: true,
    },
    request: DEMO_OWN_STATUSES.kinds.request,
  },
  rules: DEMO_OWN_STATUSES.rules.map((rule) =>
    rule.key === 'back-to-wait' || rule.key === 'cancelled-frees'
      ? { ...rule, then: { link: 'order', status: 'prepared' } }
      : rule,
  ),
};

/** A fifth company: the fourth, which says who presses its steps: the warehouse marks an order prepared ("Đã soạn
 * hàng"), the office gives it to a driver. Each step's status takes the hue of the department that works it (colour slots
 * 1, 7 and 5 of the staff above). */
export const DEMO_TURNS: { flow: FlowConfig; presses: Presses } = {
  flow: {
    ...DEMO_WAREHOUSE,
    kinds: {
      ...DEMO_WAREHOUSE.kinds,
      order: {
        ...DEMO_WAREHOUSE.kinds.order,
        statuses: DEMO_WAREHOUSE.kinds.order.statuses.map((one) => {
          const hues: Record<string, FlowColour> = {
            confirmed: 'hue-1',
            prepared: 'hue-7',
            'on-the-way': 'hue-5',
          };
          const colour = hues[one.key];
          return colour === undefined ? one : { ...one, colour };
        }),
      },
    },
  },
  presses: {
    'order/prepared': { departments: [DEPARTMENTS.warehouse], people: [], without: [] },
    'request/waiting': { departments: [DEPARTMENTS.office], people: [], without: [] },
  },
};

const ON_ITS_WAY = { vi: 'Đang giao', en: 'On its way' };
/** The delivery steps of the test companies that keep stock. */
const DELIVERY: Pick<Line, 'given' | 'left' | 'delivered'> = {
  given: { note: { word: { vi: 'Chờ lấy hàng', en: 'To pick up' } } },
  left: {
    note: { word: ON_ITS_WAY, act: { vi: 'Đã lấy hàng', en: 'Picked up' }, colour: 'hue-3' },
    order: { word: ON_ITS_WAY },
  },
  delivered: { order: { word: { vi: 'Hoàn tất', en: 'Done' } } },
};
const PREPARED_STEP = { key: 'prepared', word: { vi: 'Đã soạn hàng', en: 'Prepared' } };

/** The second company as a line: goods set aside at the confirm, taken out when delivered. */
export const DEMO_OWN_LINE: Line = {
  confirmed: { word: { vi: 'Chờ giao', en: 'To deliver' } },
  steps: [],
  ...DELIVERY,
  left: {
    ...DELIVERY.left!,
    order: {
      word: ON_ITS_WAY,
      act: { vi: 'Bắt đầu giao', en: 'Start delivery' },
      colour: 'hue-3',
    },
  },
  stock: { hold: 'confirmed', out: 'delivered' },
};

/** The third company as a line: goods set aside when prepared, out when they leave. */
export const DEMO_PREPARED_LINE: Line = {
  confirmed: { word: { vi: 'Đã xác nhận', en: 'Confirmed' } },
  steps: [PREPARED_STEP],
  ...DELIVERY,
  stock: { hold: 'prepared', out: 'left' },
};

/** The fourth company as a line: goods set aside at the confirm, out when they leave. */
export const DEMO_WAREHOUSE_LINE: Line = {
  confirmed: { word: { vi: 'Chờ kho', en: 'With the warehouse' } },
  steps: [PREPARED_STEP],
  ...DELIVERY,
  stock: { hold: 'confirmed', out: 'left' },
};

/** The fifth company as a line: the fourth, each step in the hue of the department that works it. */
export const DEMO_TURNS_LINE: Line = {
  ...DEMO_WAREHOUSE_LINE,
  confirmed: { ...DEMO_WAREHOUSE_LINE.confirmed!, colour: 'hue-1' },
  steps: [{ ...PREPARED_STEP, colour: 'hue-7' }],
  left: {
    ...DELIVERY.left!,
    order: { word: ON_ITS_WAY, colour: 'hue-5' },
  },
};

/** The second company with "Đang giao" a step of the order's own, pressed by hand: what the pages draw of a
 * company's own step. A note's goods leaving moves no order here. */
export const DEMO_HAND_LINE: Line = {
  ...DEMO_OWN_LINE,
  steps: [
    {
      key: 'on-the-way',
      word: ON_ITS_WAY,
      act: { vi: 'Bắt đầu giao', en: 'Start delivery' },
      colour: 'hue-3',
    },
  ],
  left: { note: DELIVERY.left!.note },
  stock: { hold: 'confirmed', out: 'delivered' },
};

/** The line of an `own-statuses` choice: the second company's, or the third (`prepared`), the fourth
 * (`warehouse`) or the fifth (`turns`); `hand` is the second with a step of its own. */
export const companyLineOf = (which: unknown): Line =>
  which === 'prepared'
    ? DEMO_PREPARED_LINE
    : which === 'warehouse'
      ? DEMO_WAREHOUSE_LINE
      : which === 'turns'
        ? DEMO_TURNS_LINE
        : which === 'hand'
          ? DEMO_HAND_LINE
          : DEMO_OWN_LINE;

/** What the second config does, one press at a time, as the one table the BFF's route test and the fake's test both
 * run (own-statuses C8): the press, then the status each record stands at after it (a record's own `status`, else its
 * state). A press names its act and, for a move, the status it moves to. */
export type OwnStatusesStep = {
  press: 'confirm' | 'deliver' | 'cancel-order' | 'cancel-delivery' | `move-delivery:${string}`;
  order: string;
  delivery: string;
};
export const OWN_STATUSES_STORIES: Record<string, OwnStatusesStep[]> = {
  'the driver moves the delivery on, back, on again, and delivers': [
    { press: 'confirm', order: 'confirmed', delivery: 'waiting' },
    { press: 'move-delivery:picked-up', order: 'on-the-way', delivery: 'picked-up' },
    { press: 'move-delivery:waiting', order: 'confirmed', delivery: 'waiting' },
    { press: 'move-delivery:picked-up', order: 'on-the-way', delivery: 'picked-up' },
    { press: 'deliver', order: 'fulfilled', delivery: 'delivered' },
  ],
  'a delivery cancelled on its way brings its order back to "Chờ giao"': [
    { press: 'confirm', order: 'confirmed', delivery: 'waiting' },
    { press: 'move-delivery:picked-up', order: 'on-the-way', delivery: 'picked-up' },
    { press: 'cancel-delivery', order: 'confirmed', delivery: 'cancelled' },
  ],
  'an order cancelled on its way stays cancelled, the rule passed': [
    { press: 'confirm', order: 'confirmed', delivery: 'waiting' },
    { press: 'move-delivery:picked-up', order: 'on-the-way', delivery: 'picked-up' },
    { press: 'cancel-order', order: 'cancelled', delivery: 'cancelled' },
  ],
};

/** A company as a config of the engine that a line cannot say in these keys: its give lands on a step a person
 * may also move to and from. The engine's tests run it. */
export const DEMO_GIVEN_CONFIG: FlowConfig = {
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
};

/** The goods of the stock stories: 10 in the warehouse, an order of 3 of one product. */
export const OWN_STOCK_START = { hand: 10, held: 0 } as const;
export const OWN_STOCK_QUANTITY = 3;
/** One press of a stock story, then where each record stands and the two figures (in the warehouse, held for orders). */
export type OwnStockStep = {
  press: OwnStatusesStep['press'] | `move-order:${string}`;
  order: string;
  delivery: string;
  hand: number;
  held: number;
};
/** What the two companies' orders do to the two figures, press by press (own-stock S3): `own` is
 * `DEMO_OWN_STATUSES`, which sets goods aside at the confirm and takes them out when delivered; `prepared` is
 * `DEMO_PREPARED`, which sets them aside when prepared and takes them out when the driver takes them. */
export const OWN_STOCK_STORIES: Record<
  string,
  { company: 'own' | 'prepared'; steps: OwnStockStep[] }
> = {
  'company A: held at the confirm, out when delivered': {
    company: 'own',
    steps: [
      { press: 'confirm', order: 'confirmed', delivery: 'waiting', hand: 10, held: 3 },
      {
        press: 'move-delivery:picked-up',
        order: 'on-the-way',
        delivery: 'picked-up',
        hand: 10,
        held: 3,
      },
      { press: 'deliver', order: 'fulfilled', delivery: 'delivered', hand: 7, held: 0 },
    ],
  },
  'company A: an order cancelled after the confirm gives everything back': {
    company: 'own',
    steps: [
      { press: 'confirm', order: 'confirmed', delivery: 'waiting', hand: 10, held: 3 },
      { press: 'cancel-order', order: 'cancelled', delivery: 'cancelled', hand: 10, held: 0 },
    ],
  },
  'company A: only the delivery cancelled on its way, the order waits and its goods stay set aside':
    {
      company: 'own',
      steps: [
        { press: 'confirm', order: 'confirmed', delivery: 'waiting', hand: 10, held: 3 },
        {
          press: 'move-delivery:picked-up',
          order: 'on-the-way',
          delivery: 'picked-up',
          hand: 10,
          held: 3,
        },
        { press: 'cancel-delivery', order: 'confirmed', delivery: 'cancelled', hand: 10, held: 3 },
      ],
    },
  'company B: held when prepared, out when the driver takes it, and delivered': {
    company: 'prepared',
    steps: [
      { press: 'confirm', order: 'confirmed', delivery: 'waiting', hand: 10, held: 0 },
      { press: 'move-order:prepared', order: 'prepared', delivery: 'waiting', hand: 10, held: 3 },
      {
        press: 'move-delivery:picked-up',
        order: 'on-the-way',
        delivery: 'picked-up',
        hand: 7,
        held: 0,
      },
      { press: 'deliver', order: 'fulfilled', delivery: 'delivered', hand: 7, held: 0 },
    ],
  },
  'company B: an order cancelled with the driver on the way keeps its goods out until received back':
    {
      company: 'prepared',
      steps: [
        { press: 'confirm', order: 'confirmed', delivery: 'waiting', hand: 10, held: 0 },
        { press: 'move-order:prepared', order: 'prepared', delivery: 'waiting', hand: 10, held: 3 },
        {
          press: 'move-delivery:picked-up',
          order: 'on-the-way',
          delivery: 'picked-up',
          hand: 7,
          held: 0,
        },
        { press: 'cancel-order', order: 'cancelled', delivery: 'cancelled', hand: 7, held: 0 },
      ],
    },
  'company B: only the delivery cancelled on its way, the order is back at "Đã xác nhận" and its goods stay out until received back':
    {
      company: 'prepared',
      steps: [
        { press: 'confirm', order: 'confirmed', delivery: 'waiting', hand: 10, held: 0 },
        { press: 'move-order:prepared', order: 'prepared', delivery: 'waiting', hand: 10, held: 3 },
        {
          press: 'move-delivery:picked-up',
          order: 'on-the-way',
          delivery: 'picked-up',
          hand: 7,
          held: 0,
        },
        { press: 'cancel-delivery', order: 'confirmed', delivery: 'cancelled', hand: 7, held: 0 },
      ],
    },
};

/** Who presses, for the company of `?presses`: the warehouse gives and prepares (one of its people left
 * out of preparing), and nobody is named to cancel, which is the owner's alone. */
export const DEMO_PRESSES: Presses = {
  'order/prepared': { departments: [DEPARTMENTS.warehouse], people: [], without: [demoId(104)] },
  'request/waiting': { departments: [DEPARTMENTS.warehouse], people: [], without: [] },
  'order/fulfilled': { departments: [DEPARTMENTS.warehouse], people: [], without: [] },
  'order/cancelled': { departments: [], people: [], without: [] },
};

/** A record's status as the two companies' lines name it: the goods having left is `left`, on the order and
 * on the note alike. */
const onLine = (status: string) =>
  status.replace('on-the-way', 'left').replace('picked-up', 'left');
const stepOnLine = <Step extends { press: string; order: string; delivery: string }>(
  step: Step,
): Step => ({
  ...step,
  press: onLine(step.press),
  order: onLine(step.order),
  delivery: onLine(step.delivery),
});

/** `OWN_STATUSES_STORIES` on `DEMO_OWN_LINE`. */
export const OWN_LINE_STATUSES_STORIES = Object.fromEntries(
  Object.entries(OWN_STATUSES_STORIES).map(([name, steps]) => [name, steps.map(stepOnLine)]),
);

/** `OWN_STOCK_STORIES` on the two companies' lines, where a cancelled delivery leaves the order at the step it
 * really stood at: the third company's order, prepared while its delivery waited, stays prepared. */
export const OWN_LINE_STOCK_STORIES: typeof OWN_STOCK_STORIES = Object.fromEntries(
  Object.entries(OWN_STOCK_STORIES).map(([name, { company, steps }]) => [
    name,
    {
      company,
      steps: steps
        .map(stepOnLine)
        .map((step) =>
          company === 'prepared' && step.press === 'cancel-delivery'
            ? { ...step, order: 'prepared' }
            : step,
        ),
    },
  ]),
);
