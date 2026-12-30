import { addDays, driverDay, type Language, WIDTHS } from '@credo/shared';
import {
  DEMO_CODE,
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_DRIVER_QR_SECRET,
  DEMO_EMPLOYEES,
  DEMO_INVITED_NAME,
  DEMO_JOIN_TOKEN,
  DEMO_ORDERS,
  DEMO_PASSKEYS,
  DEMO_PRODUCTS,
  DEMO_QR_SECRET,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { staffAt } from '@credo/ui/address';
import type { DemoFile } from '@credo/ui/import-demo';
import type { MockScreen } from '@credo/ui/mock';

/** A text in each language the report draws. */
export type Bilingual = Record<Language, string>;

/**
 * The widths a screen is drawn at, so the app's breakpoints answer to each, widest first: every
 * walk screen is drawn at all three, whoever the walk is for.
 */
export const DEVICE_WIDTH = WIDTHS;
export type Device = keyof typeof DEVICE_WIDTH;
export const DEVICE_LABEL: Record<Device, string> = { pc: 'PC', tablet: 'tablet', phone: 'phone' };
export type DeviceWidth = (typeof DEVICE_WIDTH)[Device];

/**
 * One thing a person does on a scene, named by the app's own words: a key of its dictionaries
 * (`person.archive`), read in the language the scene is drawn in, so a renamed label stops the
 * build where it was renamed. A step that finds nothing stops the build, naming it.
 */
export type Step =
  /** Presses the button, link, switch or choice with these words; `within` names the group of
   * choices it sits in by the words of its label, `with` fills a word's `{{name}}`, `keys` one by
   * the words of another key, in the scene's own language; `text` says the
   * words are the control's own (the signed-in person's name on the menu button), not a key;
   * `after` is what follows the words in the control's own name, the same in both languages (a
   * device's name after "Remove"); `link` says it is a link and no button, for a name the menu's
   * button bears too (the signed-in person's own, in a list). */
  | {
      press: string;
      within?: string;
      with?: Record<string, string>;
      keys?: Record<string, string>;
      text?: true;
      after?: string;
      link?: true;
      /** The press that brings this control to the page where it is not there yet (a menu's "…"
       * on a phone, where an act moved into it): pressed first, only when the control is missing. */
      via?: string;
      /** The words of the control that stands where this one is not (a phone's record page draws a dock, whose list
       * press takes the place of the title row's way back): looked for only while the first is not there. */
      or?: string;
    }
  /** Replaces what is typed in the field with these words by `text`; `with` fills a word's `{{code}}`. */
  | { fill: string; text: string; with?: Record<string, string> }
  /** Chooses, in the list with these words, the option that reads `option`. */
  | { choose: string; option: string; via?: string }
  /** Puts one of the data set's files (the staff's, the customers' or the products') in the file
   * field with these words, as a person's choosing it does. */
  | { attach: string; file: DemoFile }
  /** Waits until the page shows a heading, an alert or a table cell that reads so, and does
   * nothing to it (a status, as the green tick's, is seen as an alert is; a form's submit button, as the bar of unsaved changes' Save, is seen by its words): the screen's last step when it is about what the page draws after a press or a
   * load, which the page is not yet still enough to have drawn on a loaded machine. `text` says
   * the words are the cell's own (a name from the data), not a key of the dictionary; `with` fills
   * a word's `{{name}}`. */
  | { see: string; text?: true; with?: Record<string, string> }
  /** Waits until the page draws the button or link with these words, and does nothing to it: a sure sign that
   * something a step before it changed has been drawn (a list's "clear filters" is drawn only once its search
   * narrows it), where the page's standing still proves nothing on a machine busy beyond the wait. */
  | { wait: string };

/**
 * A screen drawn as the app itself on the fake, as a person meets it: opened at `path`, signed in
 * as the data-set person with this code (the root when none) or as the operator, with one call's failure cued, then
 * the steps.
 */
export type Scene = {
  path: string;
  as?: string;
  /** Signed in as the operator, not as a person of the data set. */
  operator?: true;
  cue?: string;
  /** A deploy half done: c-storage runs a newer build than the app and the BFF. */
  drift?: true;
  /** Nobody is signed in: a phone opening a QR code's link. */
  out?: true;
  /** The company's operator has turned its QR code sign-in off: its sign-in screen has no QR code button. */
  noQr?: true;
  /** No one is allowed to deliver yet: the data set's drivers' departments lack the right. */
  noDrivers?: true;
  /** A delivered request whose picture never arrived: the driver asked where to send it and delivered. */
  photoLost?: true;
  /** A company as it is made, its admin alone in it and the first setup in this state: it speaks Vietnamese alone, so its scene and its steps are in Vietnamese whatever language the page draws. */
  firstSetup?: 'open' | 'off' | 'begun';
  /** The company runs the warehouse's own statuses. */
  ownStatuses?: 'warehouse';
  /** The company says who presses some steps. */
  presses?: true;
  steps?: Step[];
};

export type Person = { id: string; name: Bilingual; device: Device };
export type Part = { id: string; name: Bilingual };

type WalkScreen = {
  /** The walk spec's name for the screen, which is also its base image's: `3-settings`. */
  id: string;
  number: number;
  path: 'main' | 'wrong';
  /** What the screen is, in each language. */
  sentence: Bilingual;
  /** The one question the human answers, in English. */
  question: string;
  /** Set when the screen is about the menu of pages, so its words keep the menu. */
  navigation?: true;
  /** A screen that exists at one width (a phone's sheet, a tablet-up menu): its scene runs at that device's width alone, and the page shows it there whatever the person's own device. */
  device?: Device;
} & (
  | {
      /** The mock's screen and state it shows: piece 1's screens. */
      mock: { screen: number; state: string };
      scene?: never;
    }
  | { scene: Scene; mock?: never }
);

export type Walk = {
  id: string;
  person: string;
  part: string;
  title: Bilingual;
  screens: WalkScreen[];
};

/** The map's people, down, each on their device. */
export const PEOPLE: Person[] = [
  { id: 'operator', name: { en: 'The operator', vi: 'Quản trị viên' }, device: 'pc' },
  { id: 'admin', name: { en: 'The client’s admin', vi: 'Quản trị của công ty' }, device: 'pc' },
  { id: 'office', name: { en: 'Office staff', vi: 'Nhân viên văn phòng' }, device: 'pc' },
  { id: 'driver', name: { en: 'The driver', vi: 'Tài xế' }, device: 'phone' },
];

/** The map's parts of the day, across. A new one only by a piece’s plan. */
export const PARTS: Part[] = [
  { id: 'setup', name: { en: 'Set up', vi: 'Thiết lập' } },
  { id: 'staff', name: { en: 'Staff', vi: 'Nhân viên' } },
  { id: 'stock', name: { en: 'Stock', vi: 'Kho hàng' } },
  { id: 'orders', name: { en: 'Orders', vi: 'Đơn hàng' } },
  { id: 'delivery', name: { en: 'Delivery', vi: 'Giao hàng' } },
  { id: 'day-end', name: { en: 'The day’s end', vi: 'Cuối ngày' } },
];

/** A data-set person's page, by their code. */
const personAt = (code: string) => `/staff/${DEMO_EMPLOYEES.find((p) => p.code === code)!.id}`;

/** The owner's "Who may press" on the order's own end, whose list is the warehouse alone. */
const WHO_PRESSES_SHEET: Scene = {
  path: '/settings/flow',
  ownStatuses: 'warehouse',
  presses: true,
  steps: [
    { press: 'flow.who.lineOf', with: { who: 'Kho' }, keys: { button: 'orders.outsideDone' } },
    { wait: 'parts.save' },
  ],
};
/** A confirmed order of the demo's today with no delivery yet. */
const CONFIRMED_TODAY = DEMO_ORDERS.find(
  (order) => order.day === DEMO_TODAY && order.state === 'confirmed' && order.request === null,
)!;

/** A company's name as its asker types it, which makes the address the data set does not hold. */
const SIGN_UP_NAME: Step = { fill: 'signUp.name', text: 'Gạch Men Phú Quý' };

/** The other two boxes of a company's sign-up: her own name and the phone. */
const SIGN_UP_REST: Step[] = [
  { fill: 'signUp.contactName', text: 'Lê Hoàng Nam' },
  { fill: 'signUp.contactPhone', text: '0903 111 222' },
];

/** A company's sign-up form, filled as its asker fills it: three boxes. */
const SIGN_UP_FILLED: Step[] = [SIGN_UP_NAME, ...SIGN_UP_REST];

/** The add dialog's fold of the rest, opened as a person opens it before typing in it. */
const MORE: Step = { press: 'addPerson.more' };

/** The add dialog, filled as the root fills it: the same steps for the dialog and for what follows. */
const FILLED_ADD: Step[] = [
  { fill: 'addPerson.name', text: 'Mai Linh' },
  { fill: 'addPerson.code', text: 'EMP-0100' },
  { fill: 'addPerson.phone', text: '0909 123 456' },
  MORE,
  { fill: 'addPerson.note', text: 'Mới vào làm.' },
  { choose: 'addPerson.department', option: 'Kho' },
  { choose: 'addPerson.position', option: 'Nhân viên' },
];

/** The same for someone allowed to add people, who has no department, position or sign-in to give. */
const FILLED_ADD_BY_OFFICE: Step[] = FILLED_ADD.filter((step) => !('choose' in step));

/** The operator's add form, filled as the operator fills it: the same steps for the form and for what follows. */
const FILLED_CLIENT: Step[] = [
  { fill: 'operator.companyName', text: 'Minh Phát' },
  { fill: 'operator.ownerPhone', text: '0909 123 456' },
  { fill: 'operator.ownerName', text: 'Nguyễn Thị Hoa' },
];

/** The same form with the code typed by hand: its box opens by the pencil beside the sign-in address. */
const CLIENT_CODED = (code: string, name: string): Step[] => [
  { fill: 'operator.companyName', text: name },
  { press: 'operator.codeEdit' },
  { fill: 'operator.code', text: code },
  { fill: 'operator.ownerPhone', text: '0909 123 456' },
  { fill: 'operator.ownerName', text: 'Nguyễn Thị Hoa' },
  { press: 'operator.make' },
];

/** A client's root password page: the data set's own client, whose root's first password the walk knows. */
const ROOT_PASSWORD_PATH = `/operator/clients/${DEMO_CODE}/root-password`;

/** The password page's form filled as the operator fills it: the client's code typed, and the password twice. */
const ROOT_CODE: Step = { fill: 'operator.rootCodeLabel', text: DEMO_CODE };
const ROOT_TYPED: Step[] = [
  ROOT_CODE,
  { fill: 'person.passwordNew', text: 'Mat-khau-moi-1!' },
  { fill: 'person.passwordAgain', text: 'Mat-khau-moi-1!' },
];

/** A client's delete page: the data set's second client, whose code the walk types and deletes. */
const DELETE_CLIENT_CODE = 'hoa-sen';
const DELETE_CLIENT_PATH = `/operator/clients/${DELETE_CLIENT_CODE}/delete`;
const DELETE_CODE: Step = { fill: 'operator.deleteClientCodeLabel', text: DELETE_CLIENT_CODE };

/** The add-operator form's name, typed as the operator types it. */
const NEW_OPERATOR_NAME: Step = { fill: 'team.nameLabel', text: 'Thu Hà' };

/** The data set's join link, as the invited operator opens it: the token is in the fragment. */
const JOIN_LINK = `/operator/join#${DEMO_JOIN_TOKEN}`;

/** The add form with the company's own fields and the second phone filled, the code left to be
 * numbered. */
const FILLED_OWN: Step[] = [
  { fill: 'addPerson.name', text: 'Mai Linh' },
  { fill: 'addPerson.phone', text: '0909 123 456' },
  MORE,
  { fill: 'addPerson.personalPhone', text: '0909 555 666' },
  { fill: 'field.plate', text: '51C-999.99' },
  { fill: 'field.dependants', text: '1' },
  { fill: 'field.started', text: '01/10/2026' },
  { choose: 'addPerson.department', option: 'Kho' },
  { choose: 'addPerson.position', option: 'Nhân viên' },
];

/** The orders' walk's data, by the data set: today's draft the office confirms, and the request of
 * a driver the office cancels and sends again. */
const DRAFT_TODAY = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
/** The draft taken yesterday, one of whose lines was priced before its product's price moved. */
const DRAFT_YESTERDAY = DEMO_ORDERS.find(
  (one) => one.day === addDays(DEMO_TODAY, -1) && one.state === 'draft',
)!;
const WAITING_TODAY = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0006',
)!;
/** Whether a record has a note the page draws: the page's own rule, a text that is not empty. */
const hasNote = (one: { extra: Record<string, unknown> }) =>
  typeof one.extra['note'] === 'string' && one.extra['note'] !== '';
/** The customers' and products' pages in the lists walk: one with a note, one without. */
const NOTED_CUSTOMER = DEMO_CUSTOMERS.find(hasNote)!;
const PLAIN_CUSTOMER = DEMO_CUSTOMERS.find((one) => !hasNote(one))!;
/** A note written into the empty card of the customer who has none, and saved; and a phone retyped
 * on the customer who has a note, for a save that someone else's came before. */
const NOTE_WRITTEN: Step[] = [
  // a customer is read first at every width: "Sửa" opens the boxes
  { press: 'person.edit' },
  { fill: 'lists.customers.note', text: 'Giao hàng buổi sáng, gọi trước khi đến.' },
  { press: 'settings.save' },
];
const PHONE_CHANGED: Step[] = [
  { press: 'person.edit' },
  { fill: 'lists.columns.phone', text: '0903 111 999' },
  { press: 'settings.save' },
];
/** The customer an add types in: a name and a phone (the code is made). Screen 19 opens the fold and types the code the list
 * already holds, the first noted customer's, and the fake is cued to refuse it. */
const ADDED_CUSTOMER_STEPS: Step[] = [
  { fill: 'lists.columns.name', text: 'Cửa hàng Hải Âu' },
  { fill: 'lists.columns.phone', text: '0903 555 123' },
  { press: 'lists.customers.create' },
];
const TAKEN_CUSTOMER_STEPS: Step[] = [
  { fill: 'lists.columns.name', text: 'Cửa hàng Hải Âu' },
  { fill: 'lists.columns.phone', text: '0903 555 123' },
  // the code sits under “Thông tin thêm”
  { press: 'lists.more' },
  { fill: 'lists.columns.code', text: NOTED_CUSTOMER.code },
  { press: 'lists.customers.create' },
];
const NOTED_PRODUCT = DEMO_PRODUCTS.find(hasNote)!;
const PLAIN_PRODUCT = DEMO_PRODUCTS.find((one) => !hasNote(one))!;
/** A new price typed and saved: on the product with no note for the saved notice, and on the one
 * with a note for a save that someone else's came before. A product is read first at every width: "Sửa" opens the boxes. */
const PRICE_TYPED: Step[] = [
  { press: 'person.edit' },
  { fill: 'lists.columns.price', text: '175000' },
  { press: 'settings.save' },
];
/** A customer or a product as the order form lists it in its choice: by its name, a grey line (phone and code, price and unit and code) following it. */
const customerChoice = (code: string) =>
  DEMO_CUSTOMERS.find((candidate) => candidate.code === code)!.name;
const productChoice = (code: string) =>
  DEMO_PRODUCTS.find((candidate) => candidate.code === code)!.name;
const DRIVER_CHOICE = 'Võ Thanh Tùng';
/** A line added to the order form: the product, its quantity, and the press. */
const LINE = (code: string, quantity: number): Step[] => [
  { choose: 'orders.product', option: productChoice(code) },
  { fill: 'orders.quantity', text: String(quantity) },
  { press: 'orders.addLine' },
];
/** The new order form as the office fills it: a customer and two products. */
const FILLED_ORDER: Step[] = [
  { choose: 'orders.customer', option: customerChoice('KH-001') },
  ...LINE('VT-001', 40),
  ...LINE('VT-002', 3),
];
/** Today's draft, opened from its page, with its first line taken off and another put in. The scene is drawn from 768, where a draft's form is open (a phone's "Sửa" is in the page's "⋯" menu). */
const CHANGED_DRAFT: Step[] = [
  { press: 'orders.removeLine', with: { name: DRAFT_TODAY.lines[0].name } },
  ...LINE('VT-001', 1),
];
/** A confirm of a company that sets nothing: the press is named by credo's default flow, which no dictionary holds (`stepWords`). The draft is then confirmed alone, with no driver and no day. */
const CONFIRM_ALONE: Step = { press: 'flowAct.confirmed' };
const DRAFT_PATH = `/orders/${DRAFT_TODAY.id}`;
const DRAFT_YESTERDAY_PATH = `/orders/${DRAFT_YESTERDAY.id}`;

/** The link a QR code opens, for a data-set person (a warehouse member unless another is named) and
 * the secret given. */
const qrLinkWith = (secret: string, code = 'EMP-0004') =>
  `/login?client-code=demo&qr=${DEMO_EMPLOYEES.find((p) => p.code === code)!.id}.${secret}`;

/** The code part of a QR link, as a person pastes it on the scan page: the person and the secret. */
const qrCodeWith = (secret: string, code = 'EMP-0004') =>
  `${DEMO_EMPLOYEES.find((p) => p.code === code)!.id}.${secret}`;

/** The scan page's by-hand view with a code pasted and sent, as the walk's screens 4 and 5 do. */
const QR_PASTED = (secret: string): Step[] => [
  { press: 'qrScan.byHand' },
  { fill: 'qrScan.paste', text: qrCodeWith(secret) },
  { press: 'auth.submit' },
];

/** The driver's walk's data, by the data set: the driver `EMP-0005`, the request of theirs that waits
 * today, and the request the data set delivered, with its order fulfilled. */
const DRIVER = 'EMP-0005';
const WAITING_OF_DRIVER = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === DRIVER,
)!;
const DELIVERED_TODAY = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'delivered',
)!;
const FULFILLED_PATH = `/orders/${DELIVERED_TODAY.order.id}`;
/** The driver at the app's own camera, which opens at a phone's width alone: Delivered pressed, and the camera's line saying its picture is live. */
const CAMERA_OPENED: Step[] = [{ press: 'myDeliveries.deliver' }, { see: 'camera.live' }];
/** The driver taking the picture of the goods: Delivered, then the camera's file. The scene is drawn at the page's own width, where the press opens the file chooser; the browser's walk takes the same picture with the camera's shutter. */
const PHOTO_TAKEN: Step[] = [
  { press: 'myDeliveries.deliver' },
  { attach: 'myDeliveries.photoField', file: 'photo' },
];
const SENT: Step[] = [...PHOTO_TAKEN, { press: 'myDeliveries.send' }];

/** The day's end walk's data, by the data set: the driver `EMP-0005`'s day today (one delivered, one
 * waiting), the cash typed short of what is to be collected, and yesterday's page of requests. */
const DRIVER_ID = DEMO_EMPLOYEES.find((one) => one.code === DRIVER)!.id;
const DRIVER_DAY_PATH = `/deliveries/${DEMO_TODAY}/drivers/${DRIVER_ID}`;
const SHORT_BY = 20_000;
const CASH_SHORT = String(
  driverDay(
    DEMO_DELIVERIES.filter((one) => one.day === DEMO_TODAY),
    DRIVER_ID,
  ).toCollect - SHORT_BY,
);
/** The cash typed, the day's close asked, and then confirmed. */
const CASH_TYPED: Step[] = [{ fill: 'reconcile.cash', text: CASH_SHORT }];
const CLOSE_ASKED: Step[] = [...CASH_TYPED, { press: 'reconcile.close' }];
const CLOSE_CONFIRMED: Step[] = [...CLOSE_ASKED, { press: 'reconcile.closeConfirm' }];

/** One's own password typed: the current one, the new one, and the new one again. */
const NEW_PASSWORD: Step[] = [
  { fill: 'ownPassword.current', text: 'Old-password-1!' },
  { fill: 'ownPassword.new', text: 'New-password-2@' },
  { fill: 'ownPassword.again', text: 'New-password-2@' },
  { press: 'ownPassword.submit' },
];

/** The staff file chosen on the import page. */
const IMPORT_CHOSEN: Step[] = [{ attach: 'import.file', file: 'import' }];

/** A person's name replaced, for the screens that save it. */
const RENAMED: Step[] = [
  { press: 'person.edit' },
  { fill: 'person.name', text: 'Trần Hùng' },
  { press: 'settings.save' },
];

/** The customers' file, then the products', chosen on their import pages. */
const CUSTOMERS_CHOSEN: Step[] = [{ attach: 'import.file', file: 'customers' }];
const PRODUCTS_CHOSEN: Step[] = [{ attach: 'import.file', file: 'products' }];

/**
 * The one question the sign-in doors ask (docs/plans/2026-11-23-sign-in-card.md, which rewrote 5 November's for the
 * legacy app's look): the colour over the whole screen, the logo and the name atop the card, the switch in the corner.
 */
export const SIGN_IN_LOOK =
  'Do the doors read like the legacy app’s: the colour sweeping the whole screen, the logo and the name atop the card, the language switch in the corner, and on the company’s sign-in “Remember me” ticked and “Sign in with a passkey” under “or”?';

/**
 * The walks: piece 1's, the client's admin on a PC, whose screens keep the app frame plan's
 * numbers and gain the ridge-app plan's screen 9; then the operator's, on a PC, numbered 1 to 9;
 * then piece 2's groups A, B, C and D (the staff setup, the staff, the office's, the phone's), each
 * screen a scene of the app on the fake; then the admin's customers and products from Excel.
 */
export const WALKS: Walk[] = [
  {
    id: 'admin-setup',
    person: 'admin',
    part: 'setup',
    title: {
      en: 'Set up the company: its name, colour and languages',
      vi: 'Thiết lập công ty: tên, màu và ngôn ngữ',
    },
    screens: [
      {
        id: '1-sign-in',
        number: 1,
        path: 'main',
        mock: { screen: 1, state: 'empty' },
        sentence: {
          en: 'Sign in, in the company’s name and colours',
          vi: 'Đăng nhập, mang tên và màu của công ty',
        },
        question: SIGN_IN_LOOK,
      },
      {
        id: '2-sign-in-refused',
        number: 2,
        path: 'wrong',
        mock: { screen: 2, state: 'failed' },
        sentence: { en: 'Sign-in refused', vi: 'Đăng nhập bị từ chối' },
        question: SIGN_IN_LOOK,
      },
      {
        id: '3-settings',
        number: 3,
        path: 'main',
        mock: { screen: 3, state: 'filled' },
        sentence: {
          en: 'Branding: the name and description, the pictures, the colour and the frame, the preview beside them',
          vi: 'Thương hiệu: tên và mô tả, các hình, màu và khung, phần xem trước bên cạnh',
        },
        question:
          'Does Branding read in clear sections with the fields first and the preview beside them, showing the header and the sign-in card?',
      },
      {
        id: '4-saved',
        number: 4,
        path: 'main',
        mock: { screen: 4, state: 'filled' },
        sentence: {
          en: 'Saved: the app shows the new name and colour',
          vi: 'Đã lưu: ứng dụng hiện tên và màu mới',
        },
        question: 'Does the change show where the admin expects?',
      },
      {
        id: '5-language-menu',
        number: 5,
        path: 'main',
        mock: { screen: 5, state: 'filled' },
        sentence: { en: 'The language switched', vi: 'Đã đổi ngôn ngữ' },
        question: 'Is the switch where a user would look?',
      },
      {
        id: '6-service-down',
        number: 6,
        path: 'wrong',
        mock: { screen: 6, state: 'failed' },
        sentence: {
          en: 'The service down at start',
          vi: 'Dịch vụ không hoạt động khi khởi động',
        },
        question: 'Would the admin know it is not their fault, and to try again?',
      },
      {
        id: '7-save-failed',
        number: 7,
        path: 'wrong',
        mock: { screen: 3, state: 'save-failed' },
        sentence: {
          en: 'A save that failed, what was typed kept',
          vi: 'Lưu không thành công, nội dung đã nhập vẫn còn',
        },
        question: 'Would the admin know the save did not happen, and that nothing typed is lost?',
      },
      {
        id: '8-save-conflict',
        number: 8,
        path: 'wrong',
        mock: { screen: 3, state: 'conflict' },
        sentence: {
          en: 'Someone else saved first, what was typed kept',
          vi: 'Người khác đã lưu trước, nội dung đã nhập vẫn còn',
        },
        question: 'Would the admin know someone else saved first, and how to see what they saved?',
      },
      {
        id: '9-unknown-company',
        number: 9,
        path: 'wrong',
        mock: { screen: 9, state: 'unknown' },
        sentence: {
          en: 'A link that names no company',
          vi: 'Đường dẫn không thuộc công ty nào',
        },
        question: 'Would the person know to ask whoever sent the link?',
      },
      {
        id: '10-saved-white',
        number: 10,
        path: 'main',
        mock: { screen: 10, state: 'filled' },
        sentence: {
          en: 'Saved: the header and the menu in white',
          vi: 'Đã lưu: đầu trang và menu màu trắng',
        },
        question: 'Do the name, the buttons and the menu read clearly on white?',
      },
      {
        id: '11-menu-icons',
        number: 11,
        path: 'main',
        mock: { screen: 11, state: 'filled' },
        sentence: {
          en: 'The menu hidden to its icons',
          vi: 'Menu ẩn còn lại các biểu tượng',
        },
        question: 'Would a person on a PC know which page each icon opens?',
      },
      {
        id: '12-sign-in-wait',
        number: 12,
        path: 'wrong',
        mock: { screen: 12, state: 'failed' },
        sentence: {
          en: 'Sign-in after six wrong passwords',
          vi: 'Đăng nhập sau sáu lần nhập sai mật khẩu',
        },
        question:
          'Would someone who mistyped their password know from it how long to wait before trying again?',
      },
      {
        id: '13-preview',
        number: 13,
        path: 'main',
        mock: { screen: 3, state: 'typed' },
        sentence: {
          en: 'A name typed and Brick picked, not yet saved',
          vi: 'Đã nhập tên và chọn màu gạch, chưa lưu',
        },
        question:
          'Do the preview’s header and card show the new name and colour before the save, while the rest keeps the saved look?',
      },
      {
        id: '14-formatted-typed',
        number: 14,
        path: 'main',
        mock: { screen: 3, state: 'formatted' },
        sentence: {
          en: 'The formatted name and a description typed, not yet saved',
          vi: 'Đã nhập tên có định dạng và mô tả, chưa lưu',
        },
        question:
          'Do the previews show the name with its bold part, second colour and line break before the save?',
      },
      {
        id: '15-formatted-saved',
        number: 15,
        path: 'main',
        mock: { screen: 4, state: 'formatted' },
        sentence: {
          en: 'Saved: the header shows the formatted name',
          vi: 'Đã lưu: đầu trang hiện tên có định dạng',
        },
        question: 'Does the header show the company’s formatted name, readable on its colour?',
      },
      {
        id: '16-formatted-card',
        number: 16,
        path: 'main',
        mock: { screen: 1, state: 'formatted' },
        sentence: {
          en: 'Signed out: the card shows the formatted name and the description',
          vi: 'Đã đăng xuất: thẻ hiện tên có định dạng và mô tả',
        },
        question:
          'Does the card show the formatted name and the description as the company would want them?',
      },
      {
        id: '17-sign-up',
        number: 17,
        path: 'main',
        scene: { path: '/sign-up', steps: SIGN_UP_FILLED },
        sentence: {
          en: 'A company asks to start: three boxes filled (the company, her name, her phone), in credo’s own card',
          vi: 'Một công ty xin mở: ba ô đã điền (công ty, tên của bạn, số điện thoại), trong thẻ riêng của Credo',
        },
        question:
          'Would a company know what to fill in, and that Credo calls and sends the sign-in details?',
      },
      {
        id: '18-sign-up-taken',
        number: 18,
        path: 'wrong',
        scene: {
          path: '/sign-up',
          cue: 'signUp:409',
          steps: [...SIGN_UP_FILLED, { press: 'signUp.submit' }, { see: 'signUp.taken' }],
        },
        sentence: {
          en: 'Every address the name makes is taken: said under the company name',
          vi: 'Mọi địa chỉ làm từ tên này đã có người dùng: báo ngay dưới ô tên công ty',
        },
        question: 'Does it say the name is taken, and to add a word to the company name?',
      },
      {
        id: '19-sign-up-sent',
        number: 19,
        path: 'main',
        scene: {
          path: '/sign-up',
          steps: [...SIGN_UP_FILLED, { press: 'signUp.submit' }, { see: 'signUp.waitingTitle' }],
        },
        sentence: {
          en: 'On her phone, after sending: what happens next, with no address and no password',
          vi: 'Trên điện thoại của quản trị công ty, sau khi gửi: điều gì xảy ra tiếp theo, không có địa chỉ và không có mật khẩu',
        },
        question: 'Does it say what happens next: Credo calls, then sends the sign-in details?',
      },
      {
        id: '20-address-waiting',
        number: 20,
        path: 'wrong',
        scene: { path: '/login?client-code=son-ha', steps: [{ see: 'signUp.waitingTitle' }] },
        sentence: {
          en: 'The address of a company still waiting: no form, and why',
          vi: 'Địa chỉ của công ty còn đang chờ duyệt: không có biểu mẫu, và lý do',
        },
        question: 'Would a person opening it know the company opens once an operator approves it?',
      },
      {
        id: '21-logo-on-colour',
        number: 21,
        path: 'main',
        mock: { screen: 4, state: 'logo-on-colour' },
        sentence: {
          en: 'Saved: the header and the preview wear the logo for the coloured header',
          vi: 'Đã lưu: đầu trang và phần xem trước hiện logo cho thanh tiêu đề màu',
        },
        question: 'Does the coloured header show the company’s light logo, clear on its colour?',
      },
      {
        id: '22-icons',
        number: 22,
        path: 'main',
        mock: { screen: 4, state: 'icons' },
        sentence: {
          en: 'Saved: both icons uploaded, the preview’s tab and home-screen tile wear them',
          vi: 'Đã lưu: cả hai biểu tượng đã tải lên, tab và màn hình chính trong phần xem trước hiện chúng',
        },
        question: 'Do the tab and the phone’s home screen show the company’s own icons?',
      },
      {
        id: '23-settings-list',
        number: 23,
        path: 'main',
        scene: { path: '/settings' },
        sentence: {
          en: 'Settings: the sections as plain rows in four groups, two columns on a computer and one on a phone, each opening its own page',
          vi: 'Cài đặt: các mục là những dòng đơn giản trong bốn nhóm, hai cột trên máy tính và một cột trên điện thoại, mỗi dòng mở trang riêng của nó',
        },
        question:
          'Does Settings now open on four groups of plain rows, each row opening its own page?',
      },
      {
        id: '24-save-bar',
        number: 24,
        path: 'main',
        scene: {
          path: '/settings/branding',
          steps: [{ fill: 'settings.description', text: 'Vật liệu xây dựng, giao tận công trình' }],
        },
        sentence: {
          en: 'A group changed: the save bar says how many changes and which fields, with Undo and Save for that group alone',
          vi: 'Một nhóm có thay đổi: thanh lưu nói có mấy thay đổi và những trường nào, với Hoàn tác và Lưu riêng cho nhóm đó',
        },
        question:
          'Does the bar make clear what changed in this group, and that Save applies to this group alone?',
      },
      {
        id: '25-settings-orders',
        number: 25,
        path: 'main',
        scene: { path: '/settings/orders', steps: [{ see: 'documents.ordersTitle' }] },
        sentence: {
          en: 'Settings for orders: the prefix and the digits of the order code, with the first code of today as an example, and a line saying the date is always in the code and the number starts again each day',
          vi: 'Cài đặt đơn hàng: tiền tố và số chữ số của mã đơn hàng, kèm mã đầu tiên hôm nay làm ví dụ, và một dòng nói ngày luôn nằm trong mã, số thứ tự bắt đầu lại mỗi ngày',
        },
        question:
          'Is it clear from the example line that the date is always in the code and that the number starts again each day?',
      },
      {
        id: '26-settings-staff',
        number: 26,
        path: 'main',
        scene: {
          path: '/settings/staff',
          steps: [
            { press: 'setup.edit', with: { name: 'Kho' } },
            // The opened row's first box is waited for by filling the name it already holds.
            { fill: 'setup.name', text: 'Kho' },
          ],
        },
        sentence: {
          en: 'Settings › Staff: credo’s choices in one line, each department with its people, and a department that still has people shows its removal held, with the reason',
          vi: 'Cài đặt › Nhân viên: lựa chọn của Credo trong một dòng, mỗi phòng ban kèm số người, phòng ban còn người thì nút Xóa bị khóa, kèm lý do',
        },
        question:
          'Does it read right that departments, positions and own fields are the company’s to set here, with credo’s choice in one line?',
      },
      {
        id: '27-settings-position',
        number: 27,
        path: 'main',
        scene: {
          path: '/settings/staff',
          steps: [
            { press: 'setup.edit', with: { name: 'Thực tập' } },
            { fill: 'setup.name', text: 'Thực tập' },
          ],
        },
        sentence: {
          en: 'Settings › Staff: a position opened, every right a tick in its feature’s box, a dash where the departments differ and an orange dot where the position differs from them',
          vi: 'Cài đặt › Nhân viên: một vị trí đang mở, mỗi quyền là một ô tick trong khung của tính năng, có dấu gạch ngang nơi các phòng ban khác nhau và chấm cam nơi vị trí khác với phòng ban',
        },
        question: 'Are the dash and the orange dot clear?',
      },
      {
        id: '28-settings-flow',
        number: 28,
        path: 'main',
        scene: { path: '/settings/flow', steps: [{ see: 'flow.kind.order' }] },
        sentence: {
          en: 'Settings › Order steps: one numbered path, the order’s steps then the delivery’s, each with its button, who may press it and a pencil',
          vi: 'Cài đặt › Quy trình đơn hàng: một đường đi có đánh số, các bước của đơn hàng rồi của phiếu giao hàng, mỗi bước kèm nút, người được bấm và nút sửa',
        },
        question: 'Could an owner read this page aloud as their shop’s day?',
      },
      {
        id: '29-settings-customers',
        number: 29,
        path: 'main',
        scene: { path: '/settings/customers', steps: [{ see: 'lists.ownTitle' }] },
        sentence: {
          en: 'Settings › Customers: the customers’ own fields, each a name and a kind, opened to its code, names and options',
          vi: 'Cài đặt › Khách hàng: các trường tùy chỉnh của khách hàng, mỗi trường một tên và một loại, mở ra để xem mã, tên và lựa chọn',
        },
        question:
          'Would the admin know where to add a field every customer carries, and what each one is?',
      },
      {
        id: '31-settings-deliveries',
        number: 31,
        path: 'main',
        scene: { path: '/settings/deliveries', steps: [{ see: 'documents.deliveriesTitle' }] },
        sentence: {
          en: 'Settings for delivery requests: the same two boxes for the delivery request code, GH- by default, with the first code of today as an example',
          vi: 'Cài đặt yêu cầu giao hàng: hai ô như vậy cho mã yêu cầu giao hàng, mặc định GH-, kèm mã đầu tiên hôm nay làm ví dụ',
        },
        question:
          'Does it read as the same setting as for orders, with its own prefix and its own example?',
      },
      {
        id: '32-home',
        number: 32,
        path: 'main',
        scene: { path: '/home', steps: [{ see: 'nav.home' }] },
        sentence: {
          en: 'The owner’s home: what waits on her as counts that open the orders (urgent, late, not yet given a day, drafts, not paid), each driver’s day today and the days not closed, and “Create order”',
          vi: 'Trang chủ của chủ doanh nghiệp: việc đang chờ chị dưới dạng số lượng mở ra danh sách đơn (gấp, quá hạn, chưa lên lịch, nháp, chưa thu tiền), ngày giao hôm nay của từng tài xế, các ngày chưa chốt sổ và “Tạo đơn hàng”',
        },
        question:
          'Does the owner’s home show first what needs her this morning, and nothing a shop with a few staff would not use?',
      },
      {
        id: '33-who-presses-departments',
        number: 33,
        path: 'main',
        device: 'phone',
        scene: WHO_PRESSES_SHEET,
        sentence: {
          en: 'On a phone, “Who may press” on a step: the departments to tick, the owner first and always, and two folds, one that adds a person and one of the ticked departments’ people, where an untick leaves one out',
          vi: 'Trên điện thoại, “Ai được bấm” của một bước: các phòng ban để chọn, chủ cửa hàng đứng đầu và luôn được bấm, cùng hai mục: thêm người, và người của phòng ban đã chọn (bỏ chọn ai thì người đó không được bấm)',
        },
        question: 'Would an owner who is not technical say here who may press this step?',
      },
      {
        id: '34-who-presses-people',
        number: 34,
        path: 'main',
        device: 'phone',
        scene: {
          ...WHO_PRESSES_SHEET,
          steps: [...WHO_PRESSES_SHEET.steps!, { press: 'flow.who.people' }],
        },
        sentence: {
          en: 'On the same sheet, one by one: every working person by name, to tick',
          vi: 'Cũng trên bảng đó, từng người: mọi người đang làm việc theo tên, để chọn',
        },
        question: 'Is a person found and ticked here without searching?',
      },
      {
        id: '35-order-not-named',
        number: 35,
        path: 'main',
        scene: {
          path: `/orders/${CONFIRMED_TODAY.id}`,
          as: 'EMP-0002',
          ownStatuses: 'warehouse',
          presses: true,
          steps: [{ see: 'orders.orderTitle', with: { number: CONFIRMED_TODAY.number } }],
        },
        sentence: {
          en: 'An order seen by a person the next step does not name: no button for it, and whose turn it is',
          vi: 'Đơn hàng khi người xem không có trong danh sách của bước kế tiếp: không có nút bấm, chỉ nói đến lượt ai',
        },
        question: 'Would this person know why there is no button, and whom to tell?',
      },
    ],
  },
  {
    id: 'operator-setup',
    person: 'operator',
    part: 'setup',
    title: {
      en: 'Make a client and send it its link',
      vi: 'Tạo công ty và gửi đường dẫn cho họ',
    },
    screens: [
      {
        id: 'op-1-sign-in',
        number: 1,
        path: 'main',
        scene: { path: '/operator' },
        sentence: {
          en: 'Sign in at the operator’s page',
          vi: 'Đăng nhập tại trang quản trị viên',
        },
        question: SIGN_IN_LOOK,
      },
      {
        id: 'op-2-new-client',
        number: 2,
        path: 'main',
        scene: { path: '/operator/clients/new', operator: true, steps: FILLED_CLIENT },
        sentence: {
          en: 'A new company: its name, the owner’s phone and full name, with the sign-in address made from the name',
          vi: 'Công ty mới: tên công ty, số điện thoại và họ tên quản trị, đường dẫn đăng nhập tạo từ tên',
        },
        question: 'Is this all you need to start a client?',
      },
      {
        id: 'op-3-made',
        number: 3,
        path: 'main',
        scene: {
          path: '/operator/clients/new',
          operator: true,
          steps: [...FILLED_CLIENT, { press: 'operator.make' }],
        },
        sentence: {
          en: 'Made: one message for the owner with the link, the phone and the first password, once, to copy',
          vi: 'Đã tạo: một tin nhắn cho quản trị công ty gồm đường dẫn, số điện thoại và mật khẩu đầu tiên, chỉ một lần, để sao chép',
        },
        question:
          'Would you know what to send the client, and that the password is not shown again?',
      },
      {
        id: 'op-4-code-taken',
        number: 4,
        path: 'wrong',
        scene: {
          path: '/operator/clients/new',
          operator: true,
          steps: CLIENT_CODED('hoa-sen', 'Hoa Sen'),
        },
        sentence: { en: 'The code already taken', vi: 'Mã đã được dùng' },
        question: 'Does this say what to do?',
      },
      {
        id: 'op-5-dashboard',
        number: 5,
        path: 'main',
        navigation: true,
        scene: { path: '/operator/clients', operator: true },
        sentence: {
          en: 'The dashboard: the five sections, who is signed in, the clients newest first with the box and the day each was made, one button that copies the sign-in link and the other acts in a menu',
          vi: 'Bảng điều khiển: năm mục, người đang đăng nhập, công ty mới nhất trước kèm máy chủ, ngày tạo, một nút sao chép đường dẫn đăng nhập và các thao tác khác trong menu',
        },
        question:
          'Is this what you need to see of your clients, and are these the sections you expect?',
      },
      {
        id: 'op-6-coming-soon',
        number: 6,
        path: 'main',
        scene: { path: '/operator/usage', operator: true },
        sentence: {
          en: 'A section coming soon (Usage and costs)',
          vi: 'Một mục sắp có (Mức dùng và chi phí)',
        },
        question: 'Is it clear this part is not built yet?',
      },
      {
        id: 'op-7-list-failed',
        number: 7,
        path: 'wrong',
        scene: { path: '/operator/clients', operator: true, cue: 'listClients:503' },
        sentence: { en: 'The list could not be loaded', vi: 'Không tải được danh sách' },
        question: 'Would you know it is not your fault, and to try again?',
      },
      {
        id: 'op-8-code-invalid',
        number: 8,
        path: 'wrong',
        scene: {
          path: '/operator/clients/new',
          operator: true,
          steps: CLIENT_CODED('mp', 'Minh Phát'),
        },
        sentence: {
          en: 'A code not in the form, said before anything is sent',
          vi: 'Mã không đúng dạng, báo trước khi gửi đi',
        },
        question: 'Does this say what to fix?',
      },
      {
        id: 'op-9-make-failed',
        number: 9,
        path: 'wrong',
        scene: {
          path: '/operator/clients/new',
          operator: true,
          cue: 'makeClient:503',
          steps: [...FILLED_CLIENT, { press: 'operator.make' }],
        },
        sentence: {
          en: 'The client was not made, what was typed kept',
          vi: 'Chưa tạo được công ty, những gì đã nhập vẫn còn',
        },
        question: 'Would you know the client was not made, and that nothing typed is lost?',
      },
      {
        id: 'op-10-box-chosen',
        number: 10,
        path: 'main',
        scene: {
          path: '/operator/clients/new',
          operator: true,
          steps: [
            ...FILLED_CLIENT,
            {
              press: 'operator.boxLine',
              with: { name: 'b2', free: '112', companies: '0' },
            },
          ],
        },
        sentence: {
          en: 'The add form’s list of boxes, each with its free disk and its companies, the second one chosen',
          vi: 'Danh sách máy chủ trong biểu mẫu tạo công ty, mỗi máy kèm chỗ trống và số công ty, máy thứ hai được chọn',
        },
        question:
          'Would you know which box the company will live on, and how much room each box has left?',
      },
      {
        id: 'op-11-waiting',
        number: 11,
        path: 'main',
        scene: {
          path: '/operator/clients',
          operator: true,
          steps: [{ see: 'operator.waitingTitle' }],
        },
        sentence: {
          en: 'The clients’ page with the company waiting for approval above the list: who asked, the phone, the day',
          vi: 'Danh sách công ty: công ty đang chờ duyệt nằm trên đầu: ai xin, số điện thoại, ngày xin',
        },
        question: 'Would you see who is waiting, who to call and since when?',
      },
      {
        id: 'op-12-refuse-asked',
        number: 12,
        path: 'main',
        scene: {
          path: '/operator/clients',
          operator: true,
          steps: [{ press: 'operator.refuse' }],
        },
        sentence: {
          en: 'Refusing a waiting company asks first',
          vi: 'Từ chối công ty đang chờ thì được hỏi trước',
        },
        question: 'Does the question say what refusing does?',
      },
      {
        id: 'op-13-approved',
        number: 13,
        path: 'main',
        scene: {
          path: '/operator/clients',
          operator: true,
          steps: [
            { press: 'operator.approve' },
            { press: 'operator.approve' },
            // the sheet's title holds the company's code under it, so its "Xong" shows the sheet is drawn
            { wait: 'parts.done' },
          ],
        },
        sentence: {
          en: 'An approval: the window with one message to send her (the sign-in link, her phone and the first password), to copy',
          vi: 'Đã duyệt: một tin nhắn để gửi cho chị ấy (đường dẫn đăng nhập, số điện thoại và mật khẩu khởi tạo), sao chép được',
        },
        question:
          'Does it hold what you send her to sign in: the link, her phone and the password?',
      },
      {
        id: 'op-14-staff-switches',
        number: 14,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/staff',
          operator: true,
          steps: [{ see: 'operator.staffSwitches' }],
        },
        sentence: {
          en: 'A company’s staff details: the photo, the second phone and the personal items, each a tick the operator sets',
          vi: 'Thông tin nhân viên của một công ty: ảnh đại diện, số điện thoại phụ và các mục cá nhân, mỗi mục một ô tích do quản trị viên chọn',
        },
        question: 'Would you know what each tick turns on for the company’s people?',
      },
      {
        id: 'op-15-staff-switches-saved',
        number: 15,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/staff',
          operator: true,
          steps: [
            { press: 'setup.fieldPhoto' },
            { press: 'setup.fieldAddress' },
            { press: 'settings.save' },
            { see: 'settings.savedMark' },
          ],
        },
        sentence: {
          en: 'The photo and the address unticked and saved: the save bar is gone and “Saved” stands by the title',
          vi: 'Bỏ tích ảnh đại diện và địa chỉ rồi lưu: thanh lưu biến mất và dấu “Đã lưu” hiện cạnh tiêu đề',
        },
        question: 'Does the mark by the title say plainly that the change is saved?',
      },
      {
        id: 'op-16-sign-in-methods',
        number: 16,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/sign-in-methods',
          operator: true,
          steps: [{ see: 'operator.methodsButton' }],
        },
        sentence: {
          en: 'A company’s sign-in methods: four ticks, each a way its people may sign in, which the operator sets',
          vi: 'Phương thức đăng nhập của một công ty: bốn ô tích, mỗi ô một cách nhân viên được đăng nhập, do quản trị viên chọn',
        },
        question: 'Would you know what each tick lets the company’s people do at their sign-in?',
      },
      {
        id: 'op-17-sign-in-methods-saved',
        number: 17,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/sign-in-methods',
          operator: true,
          steps: [
            { press: 'operator.methodQr' },
            { press: 'settings.save' },
            { see: 'settings.savedMark' },
          ],
        },
        sentence: {
          en: 'The QR code unticked and saved: the save bar is gone and “Saved” stands by the title',
          vi: 'Bỏ tích mã QR rồi lưu: thanh lưu biến mất và dấu “Đã lưu” hiện cạnh tiêu đề',
        },
        question: 'Does the mark by the title say plainly that the change is saved?',
      },
      {
        id: 'op-18-door-without-qr',
        number: 18,
        path: 'main',
        scene: {
          path: '/login?client-code=demo',
          out: true,
          noQr: true,
          steps: [{ see: 'auth.title' }],
        },
        sentence: {
          en: 'The company’s sign-in screen after that save: no QR code button',
          vi: 'Màn hình đăng nhập của công ty sau khi lưu: không còn nút mã QR',
        },
        question: 'Is the QR code button gone from the company’s sign-in screen?',
      },
      {
        id: 'op-19-methods-no-way-in',
        number: 19,
        path: 'wrong',
        scene: {
          path: '/operator/clients/demo/sign-in-methods',
          operator: true,
          steps: [
            { press: 'operator.methodCode' },
            { press: 'operator.methodEmail' },
            { press: 'operator.methodQr' },
            { press: 'operator.methodPasskey' },
            { see: 'operator.methodsNoWayIn' },
          ],
        },
        sentence: {
          en: 'Every method unticked: the save is held, the bar saying why',
          vi: 'Bỏ tích mọi phương thức: nút Lưu bị khóa, thanh lưu nói lý do',
        },
        question: 'Does it say that at least one method must stay on?',
      },
      {
        id: 'op-20-methods-failed',
        number: 20,
        path: 'wrong',
        scene: {
          path: '/operator/clients/demo/sign-in-methods',
          operator: true,
          cue: 'setClientSignInMethods:503',
          steps: [
            { press: 'operator.methodQr' },
            { press: 'settings.save' },
            { see: 'operator.methodsFailed' },
          ],
        },
        sentence: {
          en: 'A save that fails: the page says it is not saved and keeps the ticks',
          vi: 'Lưu không được: trang nói chưa lưu và giữ nguyên các ô đã chọn',
        },
        question: 'Does it say the change is not saved and that it can be tried again?',
      },
      {
        id: 'op-21-company',
        number: 21,
        path: 'main',
        scene: {
          path: '/operator/clients/demo',
          operator: true,
          steps: [{ see: 'operator.companyTitle', with: { name: 'Minh Phát', code: 'demo' } }],
        },
        sentence: {
          en: 'A company’s page in three blocks, its groups two columns on a computer and one on a phone: what its root may set (the count, then the eleven sections in four groups, “Admin” on the ones ticked while not all eleven are), the operator’s own rows, and the delete last in red',
          vi: 'Trang của một công ty có ba khối, các nhóm xếp hai cột trên máy tính và một cột trên điện thoại: những gì tài khoản quản trị được phép cài đặt (số lượng, rồi mười một mục trong bốn nhóm, mục nào được phép thì có nhãn “Quản trị” khi chưa đủ cả mười một), các mục riêng của quản trị viên, và mục xóa ở cuối màu đỏ',
        },
        question:
          'Does it read as one list, what the root may set first, then the operator’s own rows, with the delete last and in red?',
      },
      {
        id: 'op-22-settings-file',
        number: 22,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/settings-file',
          operator: true,
          steps: [{ see: 'operator.settingsFile' }],
        },
        sentence: {
          en: 'A company’s whole configuration as one JSON file to download or copy, and the import from a file',
          vi: 'Toàn bộ cấu hình của một công ty trong một tệp JSON: tải hoặc sao chép, và nhập từ tệp',
        },
        question:
          'Would you know this takes the whole company away as a file, and brings another’s in?',
      },
      {
        id: 'op-23-settings-file-read',
        number: 23,
        path: 'main',
        device: 'pc',
        scene: {
          path: '/operator/clients/demo/settings-file',
          operator: true,
          steps: [
            { attach: 'settings.file.field', file: 'settings' },
            { see: 'settings.colourBrand' },
          ],
        },
        sentence: {
          en: 'Another company’s file read: the warning naming it, and what it changes part by part, now beside the file’s, saved only by Save',
          vi: 'Đã đọc tệp của công ty khác: cảnh báo nêu tên công ty đó, và những gì sẽ thay đổi theo từng phần, giá trị hiện tại bên cạnh giá trị trong tệp, chỉ lưu khi bấm Lưu',
        },
        question:
          'Would you see exactly what the file changes, part by part, and whose it is, before saving it?',
      },
      {
        id: 'op-24-settings-file-refused',
        number: 24,
        path: 'wrong',
        device: 'pc',
        scene: {
          path: '/operator/clients/demo/settings-file',
          operator: true,
          steps: [{ attach: 'settings.file.field', file: 'settings-wrong' }],
        },
        sentence: {
          en: 'A file that can’t be imported: each problem named by its part and setting',
          vi: 'Tệp không nhập được: mỗi lỗi nêu đúng phần và mục của nó',
        },
        question: 'Does it say what to fix in the file, part by part?',
      },
      {
        id: 'op-25-client-branding',
        number: 25,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/branding',
          operator: true,
          steps: [{ see: 'settings.group.branding.name' }],
        },
        sentence: {
          en: 'A company’s Branding, set from credo’s console on its root’s own page: its name, colour, layout and pictures, with the preview',
          vi: 'Thương hiệu của một công ty, đặt từ bảng điều khiển của Credo trên chính trang của tài khoản quản trị: tên, màu, bố cục và hình ảnh, cùng bản xem trước',
        },
        question: 'Would you know this is that company’s own Branding, saved in its root’s place?',
      },
      {
        id: 'op-26-client-languages',
        number: 26,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/languages',
          operator: true,
          steps: [{ see: 'settings.group.languages.name' }],
        },
        sentence: {
          en: 'A company’s languages and its default, set as its root would',
          vi: 'Ngôn ngữ và ngôn ngữ mặc định của một công ty, đặt như tài khoản quản trị',
        },
        question: 'Would you know these are the company’s own languages?',
      },
      {
        id: 'op-27-client-staff-setup',
        number: 27,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/staff-setup',
          operator: true,
          steps: [{ see: 'settings.group.staff.name' }],
        },
        sentence: {
          en: 'A company’s departments and positions with the people in each, its custom fields and numbering, set as its root would',
          vi: 'Phòng ban và vị trí của một công ty cùng số người ở mỗi nơi, trường tùy chỉnh và cách đánh mã, đặt như tài khoản quản trị',
        },
        question: 'Would you see where the company’s people work before changing a department?',
      },
      {
        id: 'op-28-settings-shown',
        number: 28,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/settings-shown',
          operator: true,
          steps: [{ see: 'operator.shown' }],
        },
        sentence: {
          en: 'Which of its eleven Settings sections a company’s root may set, in the same four groups as the company’s page (two columns on a computer, one on a phone), each ticked or not; credo sees them all',
          vi: 'Mười một mục trong Cài đặt mà tài khoản quản trị của công ty được phép cài đặt, trong cùng bốn nhóm như trang của công ty (hai cột trên máy tính, một cột trên điện thoại), mỗi mục có chọn hoặc không; Credo thấy tất cả',
        },
        question: 'Would you know unticking a group hides it from the company and not from credo?',
      },
      {
        id: 'op-29-client-staff-unit',
        number: 29,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/staff-setup',
          operator: true,
          steps: [
            { see: 'settings.group.staff.name' },
            { press: 'setup.edit', with: { name: 'Kho' } },
            { fill: 'setup.name', text: 'Kho' },
          ],
        },
        sentence: {
          en: 'A company’s department opened on credo’s page: every right a tick in its feature’s box, ticked as its root would tick them',
          vi: 'Một phòng ban của công ty được mở trên trang của Credo: mỗi quyền của công ty là một ô tick trong khung của tính năng, được chọn như tài khoản quản trị sẽ chọn',
        },
        question: 'Is it clear these are the company’s ticks, set in its root’s place?',
      },
      {
        id: 'op-30-first-setup',
        number: 30,
        path: 'main',
        scene: {
          path: '/orders',
          firstSetup: 'open',
          steps: [{ see: 'firstSetup.title' }],
        },
        sentence: {
          en: 'The first thing the admin of a company credo just made meets: the three suggested departments, the staff code, and the two ways on: make the departments, or go straight to an order',
          vi: 'Điều đầu tiên quản trị của một công ty Credo vừa tạo gặp: ba phòng ban gợi ý, mã nhân viên và hai lối đi tiếp: tạo phòng ban, hoặc bỏ qua và tạo đơn hàng',
        },
        question:
          'Is this the first thing a new owner should meet, and would she know what to press?',
      },
      {
        id: 'op-31-first-setup-filled',
        number: 31,
        path: 'main',
        scene: {
          path: '/orders',
          firstSetup: 'open',
          steps: [
            { see: 'firstSetup.title' },
            { press: 'firstSetup.remove' },
            { press: 'firstSetup.remove' },
            { fill: 'firstSetup.number', text: '10' },
            { press: 'firstSetup.change' },
            { fill: 'firstSetup.letters', text: 'USR-' },
            { fill: 'setup.numberingDigits', text: '4' },
            { wait: 'firstSetup.toOrder' },
          ],
        },
        sentence: {
          en: 'The admin took two departments away, said ten people in the last and changed the staff code to USR- with four digits; the example follows',
          vi: 'Quản trị công ty bỏ hai phòng ban, nhập mười người ở phòng còn lại và đổi mã nhân viên thành USR- với bốn chữ số; ví dụ đổi theo',
        },
        question: 'Is it clear what the codes will be?',
      },
      {
        id: 'op-32-first-setup-done',
        number: 32,
        path: 'main',
        scene: {
          path: '/orders',
          firstSetup: 'open',
          steps: [
            { see: 'firstSetup.title' },
            { press: 'firstSetup.remove' },
            { press: 'firstSetup.remove' },
            { fill: 'firstSetup.number', text: '10' },
            { press: 'firstSetup.change' },
            { fill: 'firstSetup.letters', text: 'USR-' },
            { fill: 'setup.numberingDigits', text: '4' },
            { press: 'firstSetup.create', with: { count: '10' } },
            { wait: 'firstSetup.nameThem' },
          ],
        },
        sentence: {
          en: 'The staff list just after the press: a green notice saying what was made, the way to name the people, and the ten people by their codes',
          vi: 'Danh sách nhân viên ngay sau khi bấm: thông báo xanh nói đã tạo gì, lối nhập tên cho mọi người và mười người theo mã',
        },
        question: 'Does it look ready, and not like test data?',
      },
      {
        id: 'op-33-staff-names',
        number: 33,
        path: 'main',
        scene: {
          path: '/orders',
          firstSetup: 'open',
          steps: [
            { see: 'firstSetup.title' },
            { press: 'firstSetup.remove' },
            { press: 'firstSetup.remove' },
            { fill: 'firstSetup.number', text: '10' },
            { press: 'firstSetup.create', with: { count: '10' } },
            { press: 'firstSetup.nameThem', link: true },
            { see: 'staffNames.title' },
            { fill: 'staffNames.boxOf', with: { code: 'NV-002' }, text: 'Trần Văn Hùng' },
          ],
        },
        sentence: {
          en: 'The quick naming page: a row a person with their code and a box for the name, the first filled, and the save under them',
          vi: 'Trang nhập tên nhanh: mỗi người một dòng với mã và một ô tên, ô đầu đã điền, nút lưu ở dưới',
        },
        question: 'Is this how you would name ten people?',
      },
      {
        id: 'op-34-client-flow',
        number: 34,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/flow',
          operator: true,
          steps: [{ see: 'flow.kind.order' }],
        },
        sentence: {
          en: 'A company’s order steps, set from credo’s console in its root’s place: each step with its key beside its word',
          vi: 'Quy trình đơn hàng của một công ty, đặt từ bảng điều khiển của Credo thay tài khoản quản trị: mỗi bước kèm mã của nó cạnh tên',
        },
        question: 'Would you know these are that company’s own steps, read in its root’s place?',
      },
      {
        id: 'op-35-client-customer-setup',
        number: 35,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/customer-setup',
          operator: true,
          steps: [{ see: 'lists.ownTitle' }],
        },
        sentence: {
          en: 'A company’s own customer fields, set from credo’s console in its root’s place: the form its root sees',
          vi: 'Trường tùy chỉnh của khách hàng một công ty, đặt từ bảng điều khiển của Credo thay tài khoản quản trị: cùng biểu mẫu mà tài khoản quản trị thấy',
        },
        question:
          'Would you know this is the form the company’s root sees, saved in the root’s place?',
      },
      {
        id: 'op-36-client-order-setup',
        number: 36,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/order-setup',
          operator: true,
          steps: [{ see: 'documents.ordersTitle' }],
        },
        sentence: {
          en: 'A company’s order codes, set from credo’s console in its root’s place: the form its root sees, with the first code of the day under it',
          vi: 'Mã đơn hàng của một công ty, đặt từ bảng điều khiển của Credo thay tài khoản quản trị: cùng biểu mẫu mà tài khoản quản trị thấy, bên dưới là mã đầu tiên trong ngày',
        },
        question: 'Would you know what the next order’s code of this company looks like?',
      },
      {
        id: 'op-37-client-delivery-setup',
        number: 37,
        path: 'main',
        scene: {
          path: '/operator/clients/demo/delivery-setup',
          operator: true,
          steps: [{ see: 'drivers.title' }],
        },
        sentence: {
          en: 'A company’s delivery note codes and, under them, the departments whose people may be named a driver, set from credo’s console',
          vi: 'Mã phiếu giao hàng của một công ty và, bên dưới, các phòng ban có người được chỉ định làm tài xế, đặt từ bảng điều khiển của Credo',
        },
        question: 'Would you know which departments of this company deliver?',
      },
    ],
  },

  {
    id: 'operator-passkeys',
    person: 'operator',
    part: 'setup',
    title: {
      en: 'Sign in with a passkey, and keep one’s passkeys',
      vi: 'Đăng nhập bằng khóa truy cập và quản lý khóa của mình',
    },
    screens: [
      {
        id: 'pk-1-join',
        number: 1,
        path: 'main',
        scene: { path: JOIN_LINK },
        sentence: {
          en: 'A join link opened: whose it is, who made it, and the button to make a passkey',
          vi: 'Mở đường dẫn tham gia: của ai, ai tạo, và nút tạo khóa truy cập',
        },
        question: SIGN_IN_LOOK,
      },
      {
        id: 'pk-2-passkeys',
        number: 2,
        path: 'main',
        scene: { path: '/operator/passkeys', operator: true },
        sentence: {
          en: 'One’s own passkeys: each by its name, the one in use tagged, when each was added and last used, add one, rename or remove one from its ⋯ menu',
          vi: 'Khóa truy cập của mình: mỗi khóa một tên, khóa đang dùng có nhãn, ngày thêm và dùng lần cuối, thêm khóa, đổi tên hoặc xóa trong menu ⋯',
        },
        question: 'Would you keep a second passkey here, and tell them apart?',
      },
      {
        id: 'pk-3-not-given',
        number: 3,
        path: 'wrong',
        scene: {
          path: '/operator',
          cue: 'passkey:notGiven',
          steps: [{ press: 'passkey.signInButton' }],
        },
        sentence: { en: 'The passkey not given', vi: 'Chưa có khóa truy cập nào được đưa ra' },
        question: SIGN_IN_LOOK,
      },
      {
        id: 'pk-4-no-operator',
        number: 4,
        path: 'wrong',
        scene: {
          path: '/operator',
          cue: 'operatorPasskeySignIn:401',
          steps: [{ press: 'passkey.signInButton' }],
        },
        sentence: {
          en: 'A passkey that opens nothing here',
          vi: 'Khóa truy cập không mở được gì ở đây',
        },
        question: SIGN_IN_LOOK,
      },
      {
        id: 'pk-5-link-dead',
        number: 5,
        path: 'wrong',
        scene: { path: JOIN_LINK, cue: 'operatorJoinOptions:404' },
        sentence: {
          en: 'A link used, too old or replaced',
          vi: 'Đường dẫn đã dùng, quá cũ hoặc đã bị thay',
        },
        question: SIGN_IN_LOOK,
      },
      {
        id: 'pk-6-sign-in-ended',
        number: 6,
        path: 'wrong',
        scene: {
          path: '/operator/clients/new',
          operator: true,
          cue: 'makeClient:401',
          steps: [...FILLED_CLIENT, { press: 'operator.make' }],
        },
        sentence: {
          en: 'The sign-in ended mid-task: one touch to go on, what was typed kept',
          vi: 'Phiên đăng nhập kết thúc giữa chừng: chạm một lần để tiếp tục, những gì đã nhập vẫn còn',
        },
        question: 'Would you know nothing typed is lost, and to press save again?',
      },
      {
        id: 'pk-7-rename',
        number: 7,
        path: 'main',
        scene: {
          path: '/operator/passkeys',
          operator: true,
          steps: [
            { press: 'person.moreActs' },
            { press: 'passkey.rename' },
            // The dialog's heading holds the key's name too, so no step can see it by its title alone: the box is waited for by filling the name it already holds.
            { fill: 'passkey.renameLabel', text: DEMO_PASSKEYS[0].name! },
          ],
        },
        sentence: {
          en: 'A passkey renamed from its ⋯ menu: one box holding its name',
          vi: 'Đổi tên một khóa truy cập từ menu ⋯: một ô chứa tên hiện tại',
        },
        question: 'Would you know which key this renames, and what to type?',
      },
    ],
  },

  {
    id: 'operator-services',
    person: 'operator',
    part: 'setup',
    title: {
      en: 'The services status: whether each part answers',
      vi: 'Trạng thái dịch vụ: từng phần có trả lời không',
    },
    screens: [
      {
        id: 'sv-1-all-well',
        number: 1,
        path: 'main',
        scene: {
          path: '/operator/services',
          operator: true,
          steps: [{ see: 'services.oneBuild' }],
        },
        sentence: {
          en: 'All three answer, one build',
          vi: 'Cả ba đều trả lời, cùng một bản dựng',
        },
        question: 'Would you know from this that all is well?',
      },
      {
        id: 'sv-2-two-builds',
        number: 2,
        path: 'wrong',
        scene: {
          path: '/operator/services',
          operator: true,
          drift: true,
          steps: [{ see: 'services.twoBuilds' }],
        },
        sentence: {
          en: 'Two builds: a deploy half done',
          vi: 'Hai bản dựng: đợt triển khai làm được nửa chừng',
        },
        question: 'Would you know what is out of step?',
      },
      {
        id: 'sv-3-storage-silent',
        number: 3,
        path: 'wrong',
        scene: {
          path: '/operator/services',
          operator: true,
          cue: 'operatorServices:503',
          steps: [{ see: 'services.storageDown' }],
        },
        sentence: {
          en: 'c-storage does not answer',
          vi: 'Kho dữ liệu không trả lời',
        },
        question: 'Would you know what is down and what it stops?',
      },
      {
        id: 'sv-4-bff-silent',
        number: 4,
        path: 'wrong',
        scene: {
          path: '/operator/services',
          operator: true,
          cue: 'operatorServices:silent',
          steps: [{ see: 'services.bffDown' }],
        },
        sentence: {
          en: 'The BFF does not answer',
          vi: 'Máy chủ trung gian không trả lời',
        },
        question: 'Would you know what is down, and what cannot be seen?',
      },
      {
        id: 'sv-5-unavailable',
        number: 5,
        path: 'wrong',
        scene: {
          path: '/operator',
          cue: 'operatorPasskeyOptions:503',
          steps: [{ press: 'passkey.signInButton' }],
        },
        sentence: {
          en: 'Before sign-in: the service unavailable, naming the hop',
          vi: 'Trước khi đăng nhập: dịch vụ không khả dụng, nói rõ chặng nào',
        },
        question: 'Would you know where it fails without signing in?',
      },
    ],
  },

  {
    id: 'admin-staff-setup',
    person: 'admin',
    part: 'setup',
    title: {
      en: 'The staff setup: departments and positions',
      vi: 'Thiết lập nhân viên: phòng ban và vị trí',
    },
    screens: [
      {
        id: 'setup-1-departments-positions',
        number: 1,
        path: 'main',
        scene: { path: '/settings/staff' },
        sentence: {
          en: 'Departments and positions, each with what its staff may do',
          vi: 'Phòng ban và vị trí, mỗi nơi kèm những việc nhân viên được làm',
        },
        question: 'Is this how the admin would say who does what?',
      },
      {
        id: 'setup-2-fields',
        number: 2,
        path: 'main',
        scene: { path: '/settings/staff', steps: [{ press: 'setup.ownAdd' }] },
        sentence: {
          en: 'The person’s fields: the switches, the company’s own fields, the code numbering',
          vi: 'Các mục của một người: công tắc, mục riêng của công ty, cách đánh mã',
        },
        question: 'Are these the choices a company makes about its staff records?',
      },
    ],
  },
  {
    id: 'admin-staff',
    person: 'admin',
    part: 'staff',
    title: {
      en: 'Take on staff: their records, sign-ins and import',
      vi: 'Tiếp nhận nhân viên: hồ sơ, đăng nhập và nhập từ Excel',
    },
    screens: [
      {
        id: 'staff-1-list',
        number: 1,
        path: 'main',
        scene: { path: '/staff' },
        sentence: {
          en: 'The staff list: name, code, department, position, phone, status and the company’s own contract type and date; on a computer, “Cột” chooses the columns',
          vi: 'Danh sách nhân viên: tên, mã, phòng ban, vị trí, điện thoại, trạng thái và loại hợp đồng, ngày ký hợp đồng của riêng công ty; trên máy tính, nút “Cột” để chọn cột',
        },
        question: 'Is this what the admin needs to see about the staff at a glance?',
      },
      {
        id: 'staff-2-add',
        number: 2,
        path: 'main',
        scene: { path: '/staff/new', steps: FILLED_ADD },
        sentence: {
          en: 'Adding a person: name, code, phone, department, position, note',
          vi: 'Thêm một người: tên, mã, điện thoại, phòng ban, vị trí, ghi chú',
        },
        question: 'Are these the details a business takes when it hires?',
      },
      {
        id: 'staff-3-added',
        number: 3,
        path: 'main',
        scene: { path: '/staff/new', steps: [...FILLED_ADD, { press: 'addPerson.submit' }] },
        sentence: {
          en: 'Added: the sign-in name and a first password, shown once',
          vi: 'Đã thêm: tên đăng nhập và mật khẩu đầu tiên, chỉ hiện một lần',
        },
        question:
          'Would the admin know what to hand over, and that the password is not shown again?',
      },
      {
        id: 'staff-4-person',
        number: 4,
        path: 'main',
        scene: { path: personAt('EMP-0002') },
        sentence: {
          en: 'A person’s page: details, note, how they sign in, and the danger zone at its foot; on a phone each section is a row that opens',
          vi: 'Trang của một người: thông tin, ghi chú, cách đăng nhập, và vùng nguy hiểm ở cuối; trên điện thoại mỗi phần là một dòng bấm để mở',
        },
        question: 'Is anything missing from a person’s page?',
      },
      {
        id: 'staff-5-permissions',
        number: 5,
        path: 'main',
        scene: {
          path: personAt('EMP-0004'),
          steps: [
            { press: 'person.tab.permissions' },
            { press: 'permissions.staff_canDelete' },
            { see: 'settings.save' },
          ],
        },
        sentence: {
          en: 'A person’s own permissions, over their department’s and position’s',
          vi: 'Quyền riêng của một người, đè lên quyền của phòng ban và vị trí',
        },
        question: 'Would the admin see what this person may do, and what is theirs alone?',
      },
      {
        id: 'staff-6-password',
        number: 6,
        path: 'main',
        scene: {
          path: personAt('EMP-0007'),
          steps: [
            { press: 'person.openPassword', via: 'person.moreActs' },
            { press: 'person.passwordSet' },
          ],
        },
        sentence: {
          en: 'A password typed or made, shown once',
          vi: 'Mật khẩu tự nhập hoặc do ứng dụng tạo, chỉ hiện một lần',
        },
        question: 'Is a password from the person’s page how a business would do it?',
      },
      {
        id: 'staff-7-archive',
        number: 7,
        path: 'main',
        scene: {
          path: personAt('EMP-0006'),
          steps: [{ press: 'person.switchOff', via: 'person.moreActs' }],
        },
        sentence: {
          en: 'Lock the staff account from the danger zone, after a check: their sign-in stops at once, their record is kept',
          vi: 'Khóa tài khoản nhân viên từ vùng nguy hiểm, sau khi hỏi lại: đăng nhập dừng ngay, hồ sơ vẫn được giữ',
        },
        question:
          'Is “Lock staff account” the word for stopping someone’s access, and is the check clear?',
      },
      {
        id: 'staff-8-left',
        number: 8,
        path: 'main',
        scene: { path: staffAt({ status: 'inactive' }) },
        sentence: {
          en: 'Locked: locked accounts, by the status choice',
          vi: 'Đã khóa: tài khoản đã khóa, theo lựa chọn trạng thái',
        },
        question: 'Should the admin find locked accounts this way?',
      },
      {
        id: 'staff-9-code-taken',
        number: 9,
        path: 'wrong',
        scene: {
          path: '/staff/new',
          steps: [
            { fill: 'addPerson.name', text: 'Mai Linh' },
            { fill: 'addPerson.code', text: 'EMP-0008' },
            { press: 'addPerson.submit' },
          ],
        },
        sentence: { en: 'The code already taken', vi: 'Mã đã được dùng' },
        question: 'Does this say what to fix?',
      },
      {
        id: 'staff-10-save-conflict',
        number: 10,
        path: 'wrong',
        scene: { path: personAt('EMP-0002'), cue: 'saveEmployee:409', steps: RENAMED },
        sentence: {
          en: 'Someone else saved first, what was typed kept',
          vi: 'Người khác đã lưu trước, nội dung đã nhập vẫn còn',
        },
        question: 'Would the admin know someone else saved first, and how to see what they saved?',
      },
      {
        id: 'staff-11-save-failed',
        number: 11,
        path: 'wrong',
        scene: { path: personAt('EMP-0002'), cue: 'saveEmployee:503', steps: RENAMED },
        sentence: {
          en: 'A save that failed, what was typed kept',
          vi: 'Lưu không thành công, nội dung đã nhập vẫn còn',
        },
        question: 'Would the admin know the save did not happen, and that nothing typed is lost?',
      },
      {
        id: 'staff-12-own-fields',
        number: 12,
        path: 'main',
        scene: { path: '/staff/new', steps: FILLED_OWN },
        sentence: {
          en: 'Adding a person with the company’s own fields and a second phone; the code numbered',
          vi: 'Thêm một người với các mục riêng của công ty và điện thoại thứ hai; mã tự đánh số',
        },
        question: 'Does the form hold what this company keeps?',
      },
      {
        id: 'staff-13-photo',
        number: 13,
        path: 'main',
        scene: { path: personAt('EMP-0003'), steps: [{ press: 'person.photoChange' }] },
        sentence: {
          en: 'A person’s photo, in the dialog the avatar’s camera opens (on a phone the camera shows while the page is edited): as it will be kept',
          vi: 'Ảnh của một người, trong hộp thoại mở từ máy ảnh trên ảnh đại diện (trên điện thoại máy ảnh chỉ hiện khi đang sửa): như sẽ được lưu',
        },
        question: 'Is the photo where the admin would look for it?',
      },
      {
        id: 'staff-14-search',
        number: 14,
        path: 'main',
        scene: {
          path: '/staff',
          steps: [
            { fill: 'staff.search', text: 'phong' },
            { wait: 'staff.filtersClear' },
            { choose: 'staff.filterPosition', option: 'Quản lý', via: 'staff.filterMore' },
          ],
        },
        sentence: {
          en: 'The list searched and filtered; the address keeps them',
          vi: 'Danh sách đã tìm và lọc; địa chỉ giữ lại các lựa chọn',
        },
        question: 'Would the admin find a person this way?',
      },
      {
        id: 'staff-15-code-changed',
        number: 15,
        path: 'main',
        scene: {
          path: personAt('EMP-0004'),
          steps: [
            { press: 'person.edit' },
            { fill: 'person.code', text: 'nv-12' },
            { press: 'settings.save' },
            { see: 'person.saved' },
          ],
        },
        sentence: {
          en: 'A code changed with the name’s own save: the person signs in with the new one',
          vi: 'Đã đổi mã cùng lần lưu của tên: người đó đăng nhập bằng mã mới',
        },
        question:
          'Is the code changed where the name is, and is it clear the person signs in with it next time?',
      },
      {
        id: 'staff-16-field-refused',
        number: 16,
        path: 'wrong',
        scene: {
          path: '/staff/new',
          steps: [
            { fill: 'addPerson.name', text: 'Mai Linh' },
            MORE,
            { fill: 'field.dependants', text: 'two' },
            { press: 'addPerson.submit' },
          ],
        },
        sentence: {
          en: 'A value the company’s own field refuses',
          vi: 'Giá trị mà mục riêng của công ty không nhận',
        },
        question: 'Does this say what to fix?',
      },
      {
        id: 'staff-17-email',
        number: 17,
        path: 'main',
        scene: {
          path: personAt('EMP-0002'),
          steps: [
            { press: 'person.tab.signIn' },
            { press: 'person.emailAdd' },
            { fill: 'person.emailNew', text: 'hung@minh-phat.example' },
            { press: 'parts.save' },
          ],
        },
        sentence: {
          en: 'An email given in its dialog: the person may sign in with it',
          vi: 'Đã cấp email: người đó có thể đăng nhập bằng email',
        },
        question: 'Is it clear the email is a second way to sign in, and that no mail is sent?',
      },
      {
        id: 'staff-18-qr',
        number: 18,
        path: 'main',
        scene: { path: personAt('EMP-0004'), steps: [{ press: 'person.openQr' }] },
        sentence: {
          en: 'A QR code to copy as a picture and its address to copy, for one sign-in within 15 minutes',
          vi: 'Mã QR để sao chép thành ảnh và đường dẫn để sao chép, đăng nhập một lần trong 15 phút',
        },
        question: 'Would the admin know to show or send it, and that it works once?',
      },
      {
        id: 'staff-19-import',
        number: 19,
        path: 'main',
        scene: { path: '/staff/import', steps: [{ attach: 'import.file', file: 'import' }] },
        sentence: {
          en: 'Import: the template, and the file chosen',
          vi: 'Nhập từ Excel: tệp mẫu và tệp đã chọn',
        },
        question: 'Would the admin know to fill the template and choose it?',
      },
      {
        id: 'staff-20-preview',
        number: 20,
        path: 'main',
        scene: { path: '/staff/import', steps: [...IMPORT_CHOSEN, { press: 'import.read' }] },
        sentence: {
          en: 'Before saving: each row read, with the reasons for the refused',
          vi: 'Trước khi lưu: từng dòng đã đọc, kèm lý do cho các dòng bị từ chối',
        },
        question: 'Would the admin know which rows will be added and why others are not?',
      },
      {
        id: 'staff-21-imported',
        number: 21,
        path: 'main',
        scene: {
          path: '/staff/import',
          steps: [
            ...IMPORT_CHOSEN,
            { press: 'import.read' },
            { press: 'import.add', with: { count: '3' } },
          ],
        },
        sentence: {
          en: 'Imported: the people added, without sign-ins yet',
          vi: 'Đã nhập: những người được thêm, chưa có tên đăng nhập',
        },
        question: 'Would the admin know each still needs a sign-in?',
      },
      {
        id: 'staff-22-no-name',
        number: 22,
        path: 'wrong',
        scene: {
          path: '/staff/import',
          steps: [{ attach: 'import.file', file: 'import-no-name' }, { press: 'import.read' }],
        },
        sentence: { en: 'A file without the name column', vi: 'Tệp không có cột tên' },
        question: 'Does this say what to fix?',
      },
      {
        id: 'staff-23-back-on',
        number: 23,
        path: 'main',
        scene: {
          path: personAt('EMP-0008'),
          steps: [{ press: 'person.switchOn' }, { press: 'person.switchOnConfirm' }],
        },
        sentence: {
          en: 'A locked account, unlocked: the record as it was, and they sign in as before',
          vi: 'Tài khoản đã khóa, được mở khóa: hồ sơ như cũ, và họ đăng nhập như trước',
        },
        question: 'Is anything lost from the record of someone unlocked?',
      },
      {
        id: 'staff-24-email-sign-in',
        number: 24,
        path: 'main',
        scene: {
          path: personAt('EMP-0002'),
          steps: [
            { press: 'person.tab.signIn' },
            { press: 'person.emailAdd' },
            { fill: 'person.emailNew', text: 'hung@minh-phat.example' },
            { press: 'parts.save' },
            // A phone's record page has no app bar: its dock's list press (or the title row's way back) goes to the list, which has the menu.
            { press: 'staff.back', or: 'nav.staff' },
            { press: 'root', text: true },
            { press: 'user.signOut' },
            { fill: 'auth.username', text: 'hung@minh-phat.example' },
            { fill: 'auth.password', text: 'Fake-password-1!' },
          ],
        },
        sentence: {
          en: 'A person the root gave an email signs in by it, in the box where others type their code',
          vi: 'Người được tài khoản quản trị cấp email đăng nhập bằng email đó, ở ô mà người khác gõ mã của họ',
        },
        question:
          'Would a person whose root gave them an email sign in by it here, in the box where others type their code?',
      },
      {
        id: 'staff-25-add-passkey',
        number: 25,
        path: 'main',
        scene: { path: '/passkey', as: 'EMP-0002', steps: [{ see: 'ownPasskey.title' }] },
        sentence: {
          en: 'A person adds a passkey from the user menu: what it is, and that the password stays',
          vi: 'Người dùng thêm khóa truy cập từ menu người dùng: khóa là gì, và mật khẩu vẫn dùng được',
        },
        question:
          'Would a person know from this page what a passkey is, and that their password stays?',
      },
      {
        id: 'staff-26-passkey-added',
        number: 26,
        path: 'main',
        scene: {
          path: '/passkey',
          as: 'EMP-0002',
          steps: [
            { fill: 'ownPassword.current', text: 'Old-password-1!' },
            { press: 'ownPasskey.submit' },
            { see: 'ownPasskey.title' },
          ],
        },
        sentence: {
          en: 'The passkey added, after the touch, and how to use it next time',
          vi: 'Khóa truy cập đã được thêm sau khi chạm, và cách dùng lần sau',
        },
        question: 'Does it say plainly that the passkey is added, and how to use it next time?',
      },
      {
        id: 'staff-27-passkey-sign-in',
        number: 27,
        path: 'main',
        scene: {
          path: '/passkey',
          as: 'EMP-0002',
          steps: [
            { fill: 'ownPassword.current', text: 'Old-password-1!' },
            { press: 'ownPasskey.submit' },
            { press: 'Trần Văn Hùng', text: true },
            { press: 'user.signOut' },
            { press: 'auth.passkey' },
            { see: 'ownPasskey.title' },
          ],
        },
        sentence: {
          en: 'Signed out, the passkey button pressed: the person is signed in again as themselves, nothing typed',
          vi: 'Đã đăng xuất, bấm nút khóa truy cập: người đó đăng nhập lại đúng tài khoản của mình, không gõ gì',
        },
        question: 'Did the passkey sign the person in as themselves, with nothing typed?',
      },
      {
        id: 'staff-28-passkey-not-given',
        number: 28,
        path: 'wrong',
        scene: {
          path: '/staff',
          out: true,
          cue: 'passkey:notGiven',
          steps: [{ press: 'auth.passkey' }, { see: 'passkey.notGiven' }],
        },
        sentence: {
          en: 'The door, the device giving no passkey: told, and the form kept',
          vi: 'Cửa đăng nhập, thiết bị không đưa khóa truy cập: được báo, và biểu mẫu được giữ',
        },
        question: 'Would a person know to try again?',
      },
      {
        id: 'staff-29-passkey-refused',
        number: 29,
        path: 'wrong',
        scene: {
          path: '/staff',
          out: true,
          cue: 'passkeySignIn:401',
          steps: [{ press: 'auth.passkey' }, { see: 'auth.passkeyRefused' }],
        },
        sentence: {
          en: 'The door, a passkey that opens nothing here: told to use the password',
          vi: 'Cửa đăng nhập, khóa truy cập không mở được tài khoản nào ở đây: được báo dùng mật khẩu',
        },
        question: 'Would a person whose passkey is not taken know to use their password?',
      },
      {
        id: 'staff-30-no-passkey',
        number: 30,
        path: 'main',
        scene: { path: '/passkeys', as: 'EMP-0002', steps: [{ see: 'ownPasskeys.title' }] },
        sentence: {
          en: 'A person with no passkey yet: told so, and the way to add one',
          vi: 'Người chưa có khóa truy cập nào: được báo, và có cách để thêm',
        },
        question: 'Would a person with no passkey know how to add one?',
      },
      {
        id: 'staff-31-person-passkeys',
        number: 31,
        path: 'main',
        scene: {
          path: personAt('EMP-0001'),
          steps: [{ press: 'person.tab.signIn' }, { see: 'person.passkeysTitle' }],
        },
        sentence: {
          en: 'The root on a person’s page: the passkeys they hold, and when to remove them all',
          vi: 'Tài khoản quản trị xem trang của một người: số khóa truy cập họ có, và khi nào nên gỡ hết',
        },
        question:
          'Would the root see that this person holds passkeys, and how to remove them for a lost phone?',
      },
      {
        id: 'staff-32-person-passkeys-asked',
        number: 32,
        path: 'main',
        scene: {
          path: personAt('EMP-0001'),
          steps: [{ press: 'person.passkeysRemoveAll', via: 'person.moreActs' }],
        },
        sentence: {
          en: 'Removing a person’s passkeys asks first',
          vi: 'Gỡ khóa truy cập của một người thì được hỏi trước',
        },
        question: 'Does it say the person will be signed out everywhere?',
      },
      {
        id: 'staff-33-person-passkeys-removed',
        number: 33,
        path: 'main',
        scene: {
          path: personAt('EMP-0001'),
          steps: [
            { press: 'person.passkeysRemoveAll', via: 'person.moreActs' },
            { press: 'person.passkeysConfirm' },
            { see: 'person.passkeysRemoved', with: { name: 'Lan' } },
          ],
        },
        sentence: {
          en: 'The person’s passkeys removed, and the person signed out everywhere',
          vi: 'Đã gỡ khóa truy cập của người đó, và họ bị đăng xuất khỏi mọi nơi',
        },
        question: 'Does it say the passkeys are gone and the person signed out?',
      },
      {
        id: 'staff-34-history',
        number: 34,
        path: 'main',
        scene: {
          path: personAt('EMP-0002'),
          steps: [
            { press: 'person.edit' },
            { fill: 'person.phone', text: '0909 555 777' },
            { press: 'settings.save' },
            { see: 'person.saved' },
            { press: 'person.tab.history' },
            { see: 'history.did.save' },
          ],
        },
        sentence: {
          en: 'What was done to a person: the save, the field it changed by name, who and when',
          vi: 'Những gì đã làm với một người: lần lưu, tên mục đã đổi, ai làm và khi nào',
        },
        question: 'Does the history read right: what was done, the fields by name, who and when?',
      },
      {
        id: 'staff-35-no-personal',
        number: 35,
        path: 'main',
        scene: { path: personAt('EMP-0005'), as: 'EMP-0003' },
        sentence: {
          en: 'The same person as someone without “See personal information”: no personal card, and none of it sent',
          vi: 'Cùng người đó khi xem bằng tài khoản không có quyền “Xem thông tin cá nhân”: không có thẻ thông tin cá nhân, và máy chủ cũng không gửi',
        },
        question: 'Is the personal information out of sight for someone who may not see it?',
      },
      {
        id: 'staff-36-code-taken',
        number: 36,
        path: 'wrong',
        scene: {
          path: personAt('EMP-0004'),
          steps: [
            { press: 'person.edit' },
            { fill: 'person.code', text: 'EMP-0003' },
            { press: 'settings.save' },
          ],
        },
        sentence: {
          en: 'A new code already taken: refused at its field, naming whose it is',
          vi: 'Mã mới đã có người dùng: bị từ chối ngay tại ô nhập, nêu tên người đang giữ mã',
        },
        question: 'Does it say whose the code is, and that another must be chosen?',
      },
      {
        id: 'staff-37-editing',
        number: 37,
        path: 'main',
        scene: {
          path: personAt('EMP-0001'),
          steps: [
            { press: 'person.edit' },
            { fill: 'person.phone', text: '0903 111 009' },
            { fill: 'person.note', text: 'Phụ trách sổ sách kho Bình Dương.' },
          ],
        },
        sentence: {
          en: 'A person edited in place: the details as boxes, and a bar at the foot counting the changes',
          vi: 'Sửa một người ngay trên trang: thông tin thành ô nhập, và thanh ở chân trang đếm số thay đổi',
        },
        question: 'Does the bar say what changed, and is it clear how to save or undo?',
      },
      {
        id: 'staff-38-quick-view',
        number: 38,
        path: 'main',
        scene: { path: '/staff', steps: [{ press: 'Trần Văn Hùng', text: true }] },
        sentence: {
          en: 'A person’s quick view from the list: their contact, personal information and sign-in, and the acts to take',
          vi: 'Xem nhanh một người từ danh sách: liên hệ, thông tin cá nhân, đăng nhập và các việc có thể làm',
        },
        question: 'Does the quick view say enough about a person without opening their page?',
      },
      {
        id: 'staff-39-row-menu',
        number: 39,
        path: 'main',
        // The list is in given-name order, so Lan's row is found by her name typed in the search, as the walk's step 39
        // opens her menu: the ⋯ is then the one row's.
        scene: {
          path: '/staff',
          steps: [
            { fill: 'staff.search', text: 'Nguyễn Thị Lan' },
            { wait: 'staff.filtersClear' },
            { press: 'person.moreActs' },
          ],
        },
        sentence: {
          en: 'A row’s menu: the quick view, the page, editing and the login email',
          vi: 'Menu của một dòng: xem nhanh, mở hồ sơ, sửa và đổi email đăng nhập',
        },
        question: 'Are these the acts the admin wants from a row?',
      },
      {
        id: 'staff-40-switch-asks',
        number: 40,
        path: 'main',
        scene: {
          path: '/staff',
          steps: [{ press: 'staff.switchFor', with: { name: 'Đặng Hoài Nam' } }],
        },
        sentence: {
          en: 'A row’s switch pressed: the question opens, and the switch stays on until it is answered',
          vi: 'Bấm công tắc của một dòng: câu hỏi hiện ra, và công tắc vẫn bật cho đến khi trả lời',
        },
        question: 'Does the switch always ask first, and is the question clear?',
      },
      {
        id: 'staff-41-email-failed',
        number: 41,
        path: 'wrong',
        scene: {
          path: personAt('EMP-0002'),
          cue: 'setEmail:503',
          steps: [
            { press: 'person.tab.signIn' },
            { press: 'person.emailAdd' },
            { fill: 'person.emailNew', text: 'hung@minh-phat.example' },
            { press: 'parts.save' },
          ],
        },
        sentence: {
          en: 'The login email’s save failed: said inside the dialog, what was typed kept',
          vi: 'Lưu email đăng nhập không thành công: báo ngay trong hộp thoại, nội dung đã nhập vẫn còn',
        },
        question: 'Would the admin know the email was not saved, and that it can be tried again?',
      },
      {
        id: 'staff-42-sorted',
        number: 42,
        path: 'main',
        scene: { path: staffAt({ sort: { by: 'name', down: true } }) },
        sentence: {
          en: 'The staff list sorted by name from Z to A: the heading’s button shows the order',
          vi: 'Danh sách nhân viên xếp theo tên từ Z đến A: nút ở tiêu đề cho biết thứ tự',
        },
        question:
          'Does the staff list sort by name from Z to A, and does the heading’s button say so?',
      },
      {
        id: 'staff-43-filtered',
        number: 43,
        path: 'main',
        scene: {
          path: staffAt({
            values: { contract: ['probation', '~'] },
            formulas: { started: '>=01/01/2024' },
          }),
        },
        sentence: {
          en: 'The staff list narrowed from its headings: some contract types, and contracts signed from 1 January 2024',
          vi: 'Danh sách nhân viên được thu hẹp từ tiêu đề cột: vài loại hợp đồng, và hợp đồng ký từ 01/01/2024',
        },
        question:
          'Does the list narrow by contract type and by a contract date formula, and do the headings’ buttons show it?',
      },
      {
        id: 'staff-45-chip-sheet',
        number: 45,
        path: 'main',
        // the drawer exists on a phone alone: the screen is drawn at the phone's width, "Lọc" pressed
        device: 'phone',
        scene: {
          path: '/staff',
          steps: [{ press: 'staff.filterButton' }, { see: 'staff.filterDrawerTitle' }],
        },
        sentence: {
          en: 'On a phone, “Lọc” pressed: its drawer of one section a filter, the department’s choices “all” first and “no department” last',
          vi: 'Trên điện thoại, bấm “Lọc”: ngăn lọc mỗi bộ lọc một phần, phòng ban có “tất cả” đầu tiên và “chưa có phòng ban” cuối cùng',
        },
        question: 'Does the drawer list every department, and is “no department” easy to find?',
      },
      {
        id: 'staff-44-delete',
        number: 44,
        path: 'main',
        scene: {
          path: personAt('EMP-0007'),
          steps: [
            { press: 'person.delete', via: 'person.moreActs' },
            { fill: 'person.deleteCodeLabel', text: 'EMP-0007' },
          ],
        },
        sentence: {
          en: 'Deleting a person: the question says what goes and what stays, and the red button waits for the staff code',
          vi: 'Xóa một nhân viên: câu hỏi nói rõ cái gì mất và cái gì còn, và nút đỏ chờ mã nhân viên',
        },
        question: 'Is deleting a person guarded enough, and does it say what stays?',
      },
    ],
  },
  {
    id: 'office-staff',
    person: 'office',
    part: 'staff',
    title: {
      en: 'Look up and add staff, as allowed',
      vi: 'Tra cứu và thêm nhân viên, theo quyền được cấp',
    },
    screens: [
      {
        id: 'office-1-menu',
        number: 1,
        path: 'main',
        scene: { path: '/staff', as: 'EMP-0001' },
        navigation: true,
        sentence: {
          en: 'Signed in with a code: the menu and the buttons their permissions allow',
          vi: 'Đăng nhập bằng mã: menu và các nút theo quyền của họ',
        },
        question: 'Should office staff see and do this, and nothing more?',
      },
      {
        id: 'office-2-add',
        number: 2,
        path: 'main',
        scene: {
          path: '/staff/new',
          as: 'EMP-0001',
          steps: [
            ...FILLED_ADD_BY_OFFICE,
            { press: 'addPerson.submit' },
            { press: 'person.tab.signIn' },
          ],
        },
        sentence: {
          en: 'Adding a person without a sign-in, which the root gives',
          vi: 'Thêm một người chưa có đăng nhập, do tài khoản quản trị cấp',
        },
        question: 'Is it clear who gives the sign-in?',
      },
      {
        id: 'office-11-history-by',
        number: 11,
        path: 'main',
        scene: {
          path: '/staff/new',
          as: 'EMP-0001',
          steps: [
            ...FILLED_ADD_BY_OFFICE,
            { press: 'addPerson.submit' },
            { press: 'person.tab.signIn' },
            { press: 'staff.back', or: 'nav.staff' },
            // The list is in given-name order, so her row is found by her name typed in the search: the ⋯ is then
            // the one row's.
            { fill: 'staff.search', text: 'Nguyễn Thị Lan' },
            { wait: 'staff.filtersClear' },
            { press: 'person.moreActs' },
            { press: 'staff.openProfile' },
            { press: 'person.tab.history' },
            { see: 'history.did.create' },
          ],
        },
        sentence: {
          en: 'A person’s history in one list: who did what, and when',
          vi: 'Lịch sử của một người trong một danh sách: ai đã làm gì, và khi nào',
        },
        question: 'Does the one list read right: who did what, to whom by name, and when?',
      },
      {
        id: 'office-3-forbidden',
        number: 3,
        path: 'wrong',
        scene: { path: '/settings/staff', as: 'EMP-0001' },
        sentence: {
          en: 'A page this person may not open',
          vi: 'Một trang người này không được mở',
        },
        question: 'Does this say why, and whom to ask?',
      },
      {
        id: 'office-4-nothing',
        number: 4,
        path: 'wrong',
        scene: { path: '/staff', as: 'EMP-0005', noDrivers: true },
        sentence: {
          en: 'Someone allowed nothing: nothing to work on yet',
          vi: 'Người chưa được phép làm gì: chưa có việc nào',
        },
        question: 'Would the person know to ask their admin?',
      },
      {
        id: 'office-5-settings',
        number: 5,
        path: 'main',
        scene: { path: '/settings', as: 'EMP-0003' },
        navigation: true,
        sentence: {
          en: 'Allowed to change the settings: Settings in the menu',
          vi: 'Được đổi thiết lập: có mục Thiết lập trong menu',
        },
        question: 'Is it clear this person may change the company’s settings?',
      },
      {
        id: 'office-6-password',
        number: 6,
        path: 'main',
        scene: { path: '/password', as: 'EMP-0001', steps: NEW_PASSWORD },
        sentence: {
          en: 'Changing one’s own password',
          vi: 'Tự đổi mật khẩu của mình',
        },
        question: 'Would a person find this, and know what to type?',
      },
      {
        id: 'office-7-password-wrong',
        number: 7,
        path: 'wrong',
        scene: {
          path: '/password',
          as: 'EMP-0001',
          cue: 'changePassword:403',
          steps: NEW_PASSWORD,
        },
        sentence: {
          en: 'The current password wrong',
          vi: 'Mật khẩu hiện tại không đúng',
        },
        question: 'Does this say what to fix?',
      },
      {
        id: 'office-8-passkeys',
        number: 8,
        path: 'main',
        scene: { path: '/passkeys', as: 'EMP-0001', steps: [{ see: 'ownPasskeys.title' }] },
        sentence: {
          en: 'One’s own passkeys: an iPhone’s, last used on 3 November, and a PC’s, never used',
          vi: 'Các khóa truy cập của chính mình: của iPhone, dùng lần cuối ngày 3 tháng 11, và của máy tính, chưa dùng lần nào',
        },
        question: 'Would a person tell their passkeys apart, and see how to remove one?',
      },
      {
        id: 'office-9-passkey-remove-asked',
        number: 9,
        path: 'main',
        scene: {
          path: '/passkeys',
          as: 'EMP-0001',
          steps: [{ press: 'person.moreActs' }, { press: 'passkey.remove' }],
        },
        sentence: {
          en: 'Removing a passkey from its ⋯ menu asks first',
          vi: 'Gỡ một khóa truy cập từ menu ⋯ thì được hỏi trước',
        },
        question: 'Does the question say plainly what removing it does?',
      },
      {
        id: 'office-10-passkey-removed',
        number: 10,
        path: 'main',
        scene: {
          path: '/passkeys',
          as: 'EMP-0001',
          steps: [
            { press: 'person.moreActs' },
            { press: 'passkey.remove' },
            { press: 'ownPasskeys.removeConfirm' },
            { see: 'ownPasskeys.title' },
          ],
        },
        sentence: {
          en: 'The passkey removed: one row left, and the message',
          vi: 'Đã gỡ khóa truy cập: còn một dòng, kèm thông báo',
        },
        question: 'Does it say the passkey is gone and the other ways in still work?',
      },
      {
        id: 'office-12-profile',
        number: 12,
        path: 'main',
        scene: {
          path: '/staff/new',
          as: 'EMP-0001',
          steps: [
            ...FILLED_ADD_BY_OFFICE,
            { press: 'addPerson.submit' },
            { press: 'person.tab.signIn' },
            { press: 'Nguyễn Thị Lan', text: true },
            { press: 'user.profile' },
            { see: 'history.did.create' },
          ],
        },
        sentence: {
          en: 'My profile: the person’s own card, the acts that are theirs, their basic information, how they sign in and their ten last acts',
          vi: 'Hồ sơ của tôi: thẻ của chính người đó, các thao tác của họ, thông tin cơ bản, cách họ đăng nhập và mười việc làm gần nhất',
        },
        question:
          'Is this what “My profile” should open: your card at the top, your acts, your basic information, how you sign in and what you did lately, nothing to fill in?',
      },
    ],
  },
  {
    id: 'phone-sign-in',
    person: 'driver',
    part: 'staff',
    title: { en: 'Sign in by a QR code', vi: 'Đăng nhập bằng mã QR' },
    screens: [
      {
        id: 'phone-1-signed-in',
        number: 1,
        path: 'main',
        scene: { path: qrLinkWith(DEMO_QR_SECRET), out: true },
        sentence: {
          en: 'Signed in on a phone by the code, on the home page',
          vi: 'Đăng nhập trên điện thoại bằng mã, vào trang chủ',
        },
        question: 'Is the home page where a phone should land after the code?',
      },
      {
        id: 'phone-2-code-used',
        number: 2,
        path: 'wrong',
        scene: { path: qrLinkWith('used-before-qr-code'), out: true },
        sentence: {
          en: 'A code used before, or past its 15 minutes',
          vi: 'Mã đã dùng rồi, hoặc đã quá 15 phút',
        },
        question: SIGN_IN_LOOK,
      },
      {
        id: 'phone-3-scan',
        number: 3,
        path: 'main',
        scene: { path: '/login/qr', out: true, steps: [{ see: 'qrScan.title' }] },
        sentence: {
          en: 'The scan page: scan the code with the camera, or enter it by hand',
          vi: 'Trang quét mã: quét bằng máy ảnh, hoặc nhập thủ công',
        },
        question: 'Would a person know to scan the code the root shows them?',
      },
      {
        id: 'phone-4-signed-in',
        number: 4,
        path: 'main',
        scene: {
          path: '/login/qr',
          out: true,
          steps: [...QR_PASTED(DEMO_QR_SECRET), { see: 'qrScan.signedIn' }],
        },
        sentence: {
          en: 'The code pasted: signed in, with a green tick before the first page',
          vi: 'Đã dán mã: đăng nhập xong, có dấu tích xanh trước trang đầu tiên',
        },
        question: 'Does the tick tell the person they are signed in?',
      },
      {
        id: 'phone-5-scan-code-used',
        number: 5,
        path: 'wrong',
        scene: {
          path: '/login/qr',
          out: true,
          steps: [...QR_PASTED('used-before-qr-code'), { see: 'qrSignIn.refusedText' }],
        },
        sentence: {
          en: 'A code used before, or past its 15 minutes, pasted on the scan page: refused, with the way back to the password',
          vi: 'Mã đã dùng rồi, hoặc đã quá 15 phút, được dán vào trang quét: bị từ chối, kèm cách quay lại mật khẩu',
        },
        question: 'Does this say what to do next?',
      },
      {
        id: 'phone-6-no-camera',
        number: 6,
        path: 'wrong',
        scene: {
          path: '/login/qr',
          out: true,
          steps: [{ press: 'qrScan.scan' }, { see: 'qrScan.noCamera' }],
        },
        sentence: {
          en: 'The camera cannot be used here: told, with the picture and the pasted link left',
          vi: 'Không dùng được máy ảnh: được báo, còn lại đọc từ ảnh và dán đường dẫn',
        },
        question: 'Would a person know to read a picture or paste the link instead?',
      },
    ],
  },
  {
    id: 'admin-lists',
    person: 'admin',
    part: 'setup',
    title: {
      en: 'Customers and products from Excel',
      vi: 'Khách hàng và sản phẩm từ Excel',
    },
    screens: [
      {
        id: 'lists-1-customers',
        number: 1,
        path: 'main',
        scene: { path: '/customers' },
        sentence: {
          en: 'The customer list: name with its code, phone, address and the company’s own customer group; on a computer, “Cột” chooses the columns',
          vi: 'Danh sách khách hàng: tên kèm mã, điện thoại, địa chỉ và nhóm khách hàng riêng của công ty; trên máy tính, nút “Cột” để chọn cột',
        },
        question: 'Is this what the office needs to see about its customers at a glance?',
      },
      {
        id: 'lists-2-customers-import',
        number: 2,
        path: 'main',
        scene: { path: '/customers/import', steps: CUSTOMERS_CHOSEN },
        sentence: {
          en: 'Import: the template, and the file chosen',
          vi: 'Nhập từ Excel: tệp mẫu và tệp đã chọn',
        },
        question: 'Would the admin know to fill the template and choose it?',
      },
      {
        id: 'lists-3-customers-preview',
        number: 3,
        path: 'main',
        scene: {
          path: '/customers/import',
          steps: [...CUSTOMERS_CHOSEN, { press: 'import.read' }],
        },
        sentence: {
          en: 'Before saving: each row read, with the reasons for the refused',
          vi: 'Trước khi lưu: từng dòng đã đọc, kèm lý do cho các dòng bị từ chối',
        },
        question: 'Would the admin know which customers will be added, and why the others are not?',
      },
      {
        id: 'lists-4-customers-added',
        number: 4,
        path: 'main',
        scene: {
          path: '/customers/import',
          steps: [
            ...CUSTOMERS_CHOSEN,
            { press: 'import.read' },
            { press: 'lists.customers.add', with: { count: '3' } },
          ],
        },
        sentence: {
          en: 'Imported: the customers added',
          vi: 'Đã nhập: những khách hàng được thêm',
        },
        question: 'Would the admin know they are now in the list?',
      },
      {
        id: 'lists-5-no-code',
        number: 5,
        path: 'wrong',
        scene: {
          path: '/customers/import',
          steps: [{ attach: 'import.file', file: 'customers-no-code' }, { press: 'import.read' }],
        },
        sentence: { en: 'A file without the code column', vi: 'Tệp không có cột mã' },
        question: 'Does this say what to fix?',
      },
      {
        id: 'lists-6-products',
        number: 6,
        path: 'main',
        scene: { path: '/products' },
        sentence: {
          en: 'The product list: name with its code, unit, price, stock and the company’s own brand; on a computer, “Cột” chooses the columns, the stock’s two figures among them',
          vi: 'Danh sách sản phẩm: tên kèm mã, đơn vị tính, giá, tồn kho và thương hiệu riêng của công ty; trên máy tính, nút “Cột” để chọn cột, trong đó có hai số tồn kho',
        },
        question: 'Is this what the office needs to see about its products at a glance?',
      },
      {
        id: 'lists-7-products-preview',
        number: 7,
        path: 'main',
        scene: {
          path: '/products/import',
          steps: [...PRODUCTS_CHOSEN, { press: 'import.read' }],
        },
        sentence: {
          en: 'Before saving: a price that is no price, refused',
          vi: 'Trước khi lưu: một giá không phải là giá, bị từ chối',
        },
        question: 'Would the admin know which products will be added, and what to fix in a price?',
      },
      {
        id: 'lists-8-products-added',
        number: 8,
        path: 'main',
        scene: {
          path: '/products/import',
          steps: [
            ...PRODUCTS_CHOSEN,
            { press: 'import.read' },
            { press: 'lists.products.add', with: { count: '3' } },
          ],
        },
        sentence: {
          en: 'Imported: the products added',
          vi: 'Đã nhập: những sản phẩm được thêm',
        },
        question: 'Would the admin know they are now in the list?',
      },
      {
        id: 'lists-9-more',
        number: 9,
        path: 'main',
        // a PC has no More: its address opens the first page, so the screen is drawn at the phone's width
        device: 'phone',
        scene: { path: '/more' },
        sentence: {
          en: 'More: the pages the phone’s bar leaves out, then the language, the text size, My profile and sign-out',
          vi: 'Thêm: các trang thanh dưới của điện thoại không có, rồi ngôn ngữ, cỡ chữ, hồ sơ của tôi và đăng xuất',
        },
        question: 'Would a person on a phone find the other pages and sign-out here?',
      },
      {
        id: 'lists-10-customer',
        number: 10,
        path: 'main',
        scene: { path: `/customers/${NOTED_CUSTOMER.id}` },
        sentence: {
          en: 'A customer’s page, read first: code, name, phone and address on the left; the note, the company’s own fields and the danger zone on the right; Edit beside the name',
          vi: 'Trang khách hàng, mở ra để đọc: mã, tên, điện thoại, địa chỉ bên trái; ghi chú, thông tin tùy chỉnh và khu vực nguy hiểm bên phải; nút Sửa cạnh tên',
        },
        question: 'Does this show the office what the old app showed about a customer?',
      },
      {
        id: 'lists-11-customer-no-note',
        number: 11,
        path: 'main',
        scene: {
          path: `/customers/${PLAIN_CUSTOMER.id}`,
          steps: [
            { press: 'person.edit' },
            // The press opens the form; its empty note box is waited for by filling nothing into it.
            { fill: 'lists.customers.note', text: '' },
          ],
        },
        sentence: {
          en: 'A customer with no note, being edited: an empty note box to write one into',
          vi: 'Khách hàng chưa có ghi chú, đang sửa: ô ghi chú còn trống để viết vào',
        },
        question: 'Does a customer with no note offer an empty note to write one into?',
      },
      {
        id: 'lists-12-product',
        number: 12,
        path: 'main',
        scene: { path: `/products/${NOTED_PRODUCT.id}` },
        sentence: {
          en: 'A product’s page, read first: code, name, unit, price and the stock on the left: what is in the warehouse, what is held for orders, “Kiểm đếm” and the last 30 days’ changes; the note, the company’s own fields and the danger zone on the right; Edit beside the name',
          vi: 'Trang sản phẩm, mở ra để đọc: mã, tên, đơn vị, giá và tồn kho bên trái: số trong kho, số đang giữ cho đơn, nút “Kiểm đếm” và thay đổi trong 30 ngày qua; ghi chú, thông tin tùy chỉnh và khu vực nguy hiểm bên phải; nút Sửa cạnh tên',
        },
        question: 'Does this show the office what the old app showed about a product?',
      },
      {
        id: 'lists-13-product-no-note',
        number: 13,
        path: 'main',
        scene: {
          path: `/products/${PLAIN_PRODUCT.id}`,
          steps: [
            { press: 'person.edit' },
            // The press opens the form; its empty note box is waited for by filling nothing into it.
            { fill: 'lists.products.note', text: '' },
          ],
        },
        sentence: {
          en: 'A product with no note, being edited: an empty note box to write one into',
          vi: 'Sản phẩm chưa có ghi chú, đang sửa: ô ghi chú còn trống để viết vào',
        },
        question: 'Does a product with no note offer an empty note to write one into?',
      },
      {
        id: 'lists-14-customer-saved',
        number: 14,
        path: 'main',
        scene: { path: `/customers/${PLAIN_CUSTOMER.id}`, steps: NOTE_WRITTEN },
        sentence: {
          en: 'A customer saved: a note written and saved, a green notice',
          vi: 'Khách hàng đã lưu: ghi chú vừa viết đã được lưu, có thông báo màu xanh',
        },
        question: 'Would the office know the change was saved?',
      },
      {
        id: 'lists-15-customer-conflict',
        number: 15,
        path: 'wrong',
        scene: {
          path: `/customers/${NOTED_CUSTOMER.id}`,
          cue: 'saveCustomer:409',
          steps: PHONE_CHANGED,
        },
        sentence: {
          en: 'Someone else saved the customer first, what was typed kept',
          vi: 'Người khác đã lưu khách hàng trước, nội dung đã nhập vẫn còn',
        },
        question: 'Would the office know someone else saved first, and how to see what they saved?',
      },
      {
        id: 'lists-16-product-saved',
        number: 16,
        path: 'main',
        scene: { path: `/products/${PLAIN_PRODUCT.id}`, steps: PRICE_TYPED },
        sentence: {
          en: 'A product saved: a new price typed and saved, a green notice',
          vi: 'Sản phẩm đã lưu: giá mới vừa gõ đã được lưu, có thông báo màu xanh',
        },
        question: 'Would the office know the change was saved?',
      },
      {
        id: 'lists-17-product-conflict',
        number: 17,
        path: 'wrong',
        scene: {
          path: `/products/${NOTED_PRODUCT.id}`,
          cue: 'saveProduct:409',
          steps: PRICE_TYPED,
        },
        sentence: {
          en: 'Someone else saved the product first, what was typed kept',
          vi: 'Người khác đã lưu sản phẩm trước, nội dung đã nhập vẫn còn',
        },
        question: 'Would the office know someone else saved first, and how to see what they saved?',
      },
      {
        id: 'lists-18-customer-new',
        number: 18,
        path: 'main',
        scene: { path: '/customers/new' },
        sentence: {
          en: 'Adding a customer: a window over the list, the name first, the code and the note folded away',
          vi: 'Thêm khách hàng: cửa sổ mở trên danh sách, tên ở đầu, mã và ghi chú gấp lại',
        },
        question: 'Would the office know the name of a new customer is enough here?',
      },
      {
        id: 'lists-19-code-taken',
        number: 19,
        path: 'wrong',
        scene: { path: '/customers/new', cue: 'addCustomer:409', steps: TAKEN_CUSTOMER_STEPS },
        sentence: {
          en: 'A code the list already holds: refused, everything typed kept',
          vi: 'Mã đã có trong danh sách: bị từ chối, mọi thứ đã gõ vẫn còn',
        },
        question: 'Would the office know the code is in use, and that nothing typed was lost?',
      },
      {
        id: 'lists-20-product-new',
        number: 20,
        path: 'main',
        scene: { path: '/products/new' },
        sentence: {
          en: 'Adding a product: a window over the list, the name, price and unit to type in, the code, the stock switch and the note folded away',
          vi: 'Thêm sản phẩm: cửa sổ mở trên danh sách, tên, giá và đơn vị tính để gõ vào, mã, công tắc tồn kho và ghi chú gấp lại',
        },
        question: 'Would the office know what a new product needs before it can be added?',
      },
      {
        id: 'lists-21-customer-added',
        number: 21,
        path: 'main',
        scene: { path: '/customers/new', steps: ADDED_CUSTOMER_STEPS },
        sentence: {
          en: 'A customer added: on its own page, read first',
          vi: 'Đã thêm khách hàng: mở trang riêng của khách, mở ra để đọc',
        },
        question: 'Would the office know the customer is now in the list?',
      },
      {
        id: 'lists-22-customers-search',
        number: 22,
        path: 'main',
        scene: {
          path: '/customers',
          steps: [{ fill: 'staff.search', text: 'hung thinh' }, { wait: 'staff.filtersClear' }],
        },
        sentence: {
          en: 'The customers searched: the rows narrowed to what is typed, the address keeping it',
          vi: 'Khách hàng đã tìm: chỉ còn những dòng khớp, địa chỉ giữ lại lựa chọn',
        },
        question: 'Would the office find a customer this way?',
      },
      {
        id: 'lists-23-customer-delete-asked',
        number: 23,
        path: 'main',
        scene: {
          path: `/customers/${NOTED_CUSTOMER.id}`,
          steps: [
            { press: 'lists.customers.delete' },
            // The dialog's heading holds the customer's code too: its own act, the submit, is seen.
            { see: 'lists.customers.delete' },
          ],
        },
        sentence: {
          en: 'A customer to delete for good: the question asked first, naming the customer, with its cancel',
          vi: 'Xóa hẳn một khách hàng: câu hỏi hiện ra trước, nêu tên khách hàng, kèm nút hủy',
        },
        question: 'Is the question before a delete clear enough?',
      },
    ],
  },
  {
    id: 'office-orders',
    person: 'office',
    part: 'orders',
    title: { en: 'An order, sent to a driver', vi: 'Một đơn hàng, giao cho tài xế' },
    screens: [
      {
        id: 'orders-1-list',
        number: 1,
        path: 'main',
        scene: { path: '/orders', as: 'EMP-0001' },
        sentence: {
          en: 'Orders: the last 7 days’, with number, customer, total, state and driver',
          vi: 'Đơn hàng: 7 ngày gần đây, kèm số, khách hàng, tổng tiền, trạng thái và tài xế',
        },
        question: 'Is this what the office needs to see of its week’s orders at a glance?',
      },
      {
        id: 'orders-2-new',
        number: 2,
        path: 'main',
        scene: { path: '/orders/new', as: 'EMP-0001', steps: FILLED_ORDER },
        sentence: {
          en: 'A new order: a customer, two products at their prices, the total',
          vi: 'Đơn hàng mới: một khách hàng, hai sản phẩm theo giá, và tổng tiền',
        },
        question: 'Is this how the office would take an order?',
      },
      {
        id: 'orders-3-confirm',
        number: 3,
        path: 'main',
        scene: {
          path: DRAFT_PATH,
          as: 'EMP-0001',
          steps: [
            CONFIRM_ALONE,
            { press: 'orders.confirm' },
            { choose: 'orders.driver', option: DRIVER_CHOICE },
          ],
        },
        sentence: {
          en: 'Giving the order to a driver: the driver and the day, today chosen',
          vi: 'Giao đơn hàng cho tài xế: chọn tài xế và ngày, hôm nay đã được chọn sẵn',
        },
        question: 'Would the office know whom it goes to, and when?',
      },
      {
        id: 'orders-4-confirmed',
        number: 4,
        path: 'main',
        scene: {
          path: DRAFT_PATH,
          as: 'EMP-0001',
          steps: [
            CONFIRM_ALONE,
            { press: 'orders.confirm' },
            { choose: 'orders.driver', option: DRIVER_CHOICE },
            { press: 'orders.confirmSubmit' },
          ],
        },
        sentence: {
          en: 'Sent to the driver: the order’s number and its request’s',
          vi: 'Đã gửi cho tài xế: số đơn hàng và số yêu cầu giao hàng của nó',
        },
        question: 'Would the office know the order is confirmed and with the driver?',
      },
      {
        id: 'orders-5-requests',
        number: 5,
        path: 'main',
        scene: { path: '/deliveries', as: 'EMP-0001' },
        sentence: {
          en: 'Delivery requests: today’s, by driver',
          vi: 'Yêu cầu giao hàng: của hôm nay, theo tài xế',
        },
        question: 'Is this how the office would see who delivers what today?',
      },
      {
        id: 'orders-6-request',
        number: 6,
        path: 'main',
        scene: { path: `/deliveries/${WAITING_TODAY.id}`, as: 'EMP-0001' },
        sentence: {
          en: 'A delivery request opened: customer, address, lines, total to collect, and its day, which can be changed while it waits',
          vi: 'Một yêu cầu giao hàng: khách hàng, địa chỉ, các dòng hàng, số tiền cần thu, và ngày giao, đổi được khi còn chờ',
        },
        question: 'Is anything missing that the office or the driver needs?',
      },
      {
        id: 'orders-7-cancelled',
        number: 7,
        path: 'main',
        scene: {
          path: `/deliveries/${WAITING_TODAY.id}`,
          as: 'EMP-0001',
          steps: [
            { press: 'orders.cancelRequest' },
            { press: 'orders.reasonAway' },
            { press: 'orders.cancelNoteConfirm' },
            // the cancelled note's way to its order is the order's number in its head
            { press: WAITING_TODAY.order.number, text: true, link: true },
            // the order's page is read before its give again is drawn
            { wait: 'orders.sendAgain' },
          ],
        },
        sentence: {
          en: 'A request cancelled: its order offers to send it again',
          vi: 'Một yêu cầu đã hủy: đơn hàng của nó cho phép gửi lại',
        },
        question: 'Would the office know how to send it again?',
      },
      {
        id: 'orders-8-conflict',
        number: 8,
        path: 'wrong',
        scene: {
          path: DRAFT_PATH,
          as: 'EMP-0001',
          cue: 'saveOrder:409',
          steps: [...CHANGED_DRAFT, { press: 'orders.saveDraft' }],
        },
        sentence: {
          en: 'Someone else saved the draft first, what was typed kept',
          vi: 'Có người đã lưu bản nháp trước, những gì đã nhập vẫn còn',
        },
        question: 'Would the office know someone else saved first, and how to see it?',
      },
      {
        id: 'orders-9-confirm-failed',
        number: 9,
        path: 'wrong',
        scene: {
          path: DRAFT_PATH,
          as: 'EMP-0001',
          cue: 'confirmOrder:503',
          steps: [CONFIRM_ALONE],
        },
        sentence: {
          en: 'A confirm that failed, what was typed kept',
          vi: 'Xác nhận không thành công, những gì đã nhập vẫn còn',
        },
        question: 'Would the office know nothing was sent, and nothing typed is lost?',
      },
      {
        id: 'orders-10-no-drivers',
        number: 10,
        path: 'wrong',
        scene: {
          path: DRAFT_PATH,
          as: 'EMP-0001',
          noDrivers: true,
          steps: [CONFIRM_ALONE, { press: 'orders.confirm' }],
        },
        sentence: {
          en: 'No one is allowed to deliver yet: said, with the way to the staff list',
          vi: 'Chưa ai được phép giao hàng: trang nói rõ, kèm nút mở danh sách nhân viên',
        },
        question: 'Would the office know to ask the admin?',
      },
      {
        id: 'orders-11-fulfilled',
        number: 11,
        path: 'main',
        scene: { path: FULFILLED_PATH, as: 'EMP-0001' },
        sentence: {
          en: 'An order fulfilled: its request delivered',
          vi: 'Một đơn hàng đã hoàn tất: yêu cầu giao hàng của nó đã được giao',
        },
        question: 'Would the office know this order is delivered and done?',
      },
      {
        id: 'orders-12-proof',
        number: 12,
        path: 'main',
        scene: {
          path: `/deliveries/${DELIVERED_TODAY.id}`,
          as: 'EMP-0001',
        },
        sentence: {
          en: 'A delivered request, with the driver’s photo',
          vi: 'Một yêu cầu đã giao, kèm ảnh của tài xế',
        },
        question: 'Would the office take this photo as proof of delivery?',
      },
      {
        id: 'orders-13-moved-price',
        number: 13,
        path: 'main',
        scene: { path: DRAFT_YESTERDAY_PATH, as: 'EMP-0001' },
        sentence: {
          en: 'A draft taken before a price changed: its own prices, and the line that has moved',
          vi: 'Một bản nháp lập trước khi giá đổi: giá của chính nó, và dòng đã đổi giá',
        },
        question:
          'Would the office see which line’s price has moved, and what saving would make it?',
      },
      {
        id: 'orders-14-repriced',
        number: 14,
        path: 'main',
        scene: {
          path: DRAFT_YESTERDAY_PATH,
          as: 'EMP-0001',
          steps: [{ press: 'orders.saveDraft' }],
        },
        sentence: {
          en: 'The draft saved again: the moved line repriced, and a new total',
          vi: 'Bản nháp được lưu lại: dòng đã đổi giá được tính lại, và tổng tiền mới',
        },
        question: 'Would the office know the saved draft now carries today’s price and total?',
      },
      {
        id: 'orders-15-photo-missing',
        number: 15,
        path: 'wrong',
        scene: {
          path: `/deliveries/${WAITING_TODAY.id}`,
          as: 'EMP-0001',
          photoLost: true,
        },
        sentence: {
          en: 'A delivered request whose photo did not arrive, said where the photo would be',
          vi: 'Một yêu cầu đã giao mà ảnh không đến: trang nói rõ ở chỗ lẽ ra có ảnh',
        },
        question: 'Does this line tell the office enough to ask the driver for the photo?',
      },
      {
        id: 'orders-16-search',
        number: 16,
        path: 'main',
        scene: {
          path: '/orders',
          as: 'EMP-0001',
          steps: [{ fill: 'staff.search', text: 'phuoc loc' }, { wait: 'staff.filtersClear' }],
        },
        sentence: {
          en: 'The orders searched: the weeks’ orders narrowed to what is typed',
          vi: 'Đơn hàng đã tìm: các đơn đang hiện chỉ còn những đơn khớp',
        },
        question: 'Would the office find an order this way?',
      },
      {
        id: 'orders-17-products-read',
        number: 17,
        path: 'main',
        scene: { path: '/products', as: 'EMP-0004' },
        sentence: {
          en: 'Products, for a person who may see them and not change them: the list, with no button to add one',
          vi: 'Sản phẩm, cho người được xem mà không được thay đổi: danh sách, không có nút thêm',
        },
        question: 'Is it clear this person reads the products and cannot add one?',
      },
      {
        id: 'orders-18-product-read',
        number: 18,
        path: 'main',
        scene: { path: `/products/${NOTED_PRODUCT.id}`, as: 'EMP-0004' },
        sentence: {
          en: 'A product’s page for the same person: read, the stock’s two figures with no “Kiểm đếm”, and no Edit, no Save and no danger zone',
          vi: 'Trang sản phẩm của chính người đó: chỉ đọc, có hai số tồn kho nhưng không có nút “Kiểm đếm”, không có nút Sửa, nút lưu hay khu vực nguy hiểm',
        },
        question: 'Is it clear this person reads the product and cannot change it?',
      },
      {
        id: 'orders-19-order-read',
        number: 19,
        path: 'main',
        scene: {
          path: `/orders/${WAITING_TODAY.order.id}`,
          as: 'EMP-0004',
        },
        sentence: {
          en: 'A confirmed order for the same person: its request a link to follow, with no cancel and no step',
          vi: 'Đơn hàng đã xác nhận cho chính người đó: yêu cầu giao hàng là đường dẫn để mở, không có nút hủy và không có bước nào',
        },
        question: 'Is it clear this person reads the order and cannot change or cancel it?',
      },
      {
        id: 'orders-20-customers-refused',
        number: 20,
        path: 'wrong',
        scene: { path: '/customers', as: 'EMP-0004' },
        sentence: {
          en: 'The customers’ address typed in by the same person, who may not see customers: the page answers with a notice',
          vi: 'Địa chỉ danh sách khách hàng do chính người đó gõ vào, người không được xem khách hàng: trang trả lời bằng một thông báo',
        },
        question: 'Is the notice enough for the person to know why the page did not open?',
      },
      {
        id: 'orders-21-quick-view',
        number: 21,
        path: 'main',
        // the panel exists from 768 alone: a phone's press opens the page, so the screen is drawn at the PC's width
        device: 'pc',
        scene: {
          path: '/orders',
          as: 'EMP-0004',
          steps: [
            { press: WAITING_TODAY.order.number, text: true, link: true },
            { see: 'orders.orderTitle', with: { number: WAITING_TODAY.order.number } },
          ],
        },
        sentence: {
          en: 'A confirmed order’s number pressed in the list, for the same person: a panel over the list with its customer, its goods as rows, the total and its request, and the full page one press away',
          vi: 'Bấm mã đơn hàng đã xác nhận trong danh sách, với chính người đó: một bảng trượt phủ danh sách có khách hàng, sản phẩm dạng dòng, tổng tiền và yêu cầu giao hàng, trang đầy đủ cách một lần bấm',
        },
        question:
          'Is it clear what the order holds at a glance, and that the page is one press more?',
      },
    ],
  },
  {
    id: 'driver-deliveries',
    person: 'driver',
    part: 'delivery',
    title: { en: 'Delivering with a photo', vi: 'Giao hàng kèm ảnh' },
    screens: [
      {
        id: 'driver-7-home',
        number: 7,
        path: 'main',
        scene: {
          path: qrLinkWith(DEMO_DRIVER_QR_SECRET, DRIVER),
          out: true,
          steps: [{ see: 'nav.home' }],
        },
        sentence: {
          en: 'The driver’s home: how many notes are left and their cash, the next note with its customer, address, money, call and map; below a PC’s width also “Open the note”',
          vi: 'Trang chủ của tài xế: còn bao nhiêu phiếu và tiền cần thu, phiếu tiếp theo kèm khách, địa chỉ, tiền, gọi và bản đồ; trên điện thoại và máy tính bảng còn có “Mở phiếu giao”',
        },
        question:
          'Does the driver’s home show first the next note to deliver, with its call and map, and nothing else?',
      },
      {
        id: 'driver-1-today',
        number: 1,
        path: 'main',
        scene: {
          path: qrLinkWith(DEMO_DRIVER_QR_SECRET, DRIVER),
          out: true,
          // The code lands on the home page; the driver goes on from the menu (the bottom bar on a phone, the side menu from 768).
          steps: [
            { press: 'nav.myDeliveries', link: true, via: 'nav.showMenu' },
            { see: 'nav.myDeliveries' },
          ],
        },
        sentence: {
          en: 'Signed in by the code, then my deliveries from the menu: the driver’s deliveries in tabs by status with their counts, the waiting tab open first, grouped by how soon',
          vi: 'Đăng nhập bằng mã rồi vào đơn giao của tôi từ menu: các phiếu giao của tài xế chia thẻ theo trạng thái kèm số lượng, thẻ đơn đang chờ mở trước, chia nhóm theo ngày giao',
        },
        question: 'Would the driver know what to deliver today, and where?',
      },
      {
        id: 'driver-2-request',
        number: 2,
        path: 'main',
        scene: {
          path: `/my-deliveries/${WAITING_OF_DRIVER.id}`,
          as: DRIVER,
        },
        sentence: {
          en: 'A request opened: customer, phone, address, goods, money to collect',
          vi: 'Một yêu cầu: khách hàng, điện thoại, địa chỉ, sản phẩm, số tiền cần thu',
        },
        question: 'Would the driver know what to hand over and what to collect?',
      },
      {
        id: 'driver-3-camera',
        number: 3,
        path: 'main',
        // the camera is the phone's alone: from 768 the press opens the file chooser, which no picture shows
        device: 'phone',
        scene: {
          path: `/my-deliveries/${WAITING_OF_DRIVER.id}`,
          as: DRIVER,
          steps: CAMERA_OPENED,
        },
        sentence: {
          en: 'On a phone, Delivered pressed: the app’s own camera over the whole screen, its picture whole, a round shutter and a way to close, and no way to an old picture',
          vi: 'Trên điện thoại, bấm “Chụp ảnh giao hàng”: máy ảnh của ứng dụng phủ kín màn hình, ảnh hiện đủ khung, có nút chụp tròn và nút đóng, không có đường vào ảnh cũ',
        },
        question:
          'Would the driver know the round button takes the photo, and how to close the camera?',
      },
      {
        id: 'driver-3-photo',
        number: 3,
        path: 'main',
        scene: {
          path: `/my-deliveries/${WAITING_OF_DRIVER.id}`,
          as: DRIVER,
          steps: PHOTO_TAKEN,
        },
        sentence: {
          en: 'The photo taken, before it is sent',
          vi: 'Ảnh đã chụp, trước khi gửi',
        },
        question: 'Would the driver know to send it, or to take it again?',
      },
      {
        id: 'driver-4-delivered',
        number: 4,
        path: 'main',
        scene: {
          path: `/my-deliveries/${WAITING_OF_DRIVER.id}`,
          as: DRIVER,
          steps: SENT,
        },
        sentence: {
          en: 'Delivered: the request with its photo',
          vi: 'Đã giao: yêu cầu kèm ảnh của nó',
        },
        question: 'Would the driver know it is done?',
      },
      {
        id: 'driver-5-send-failed',
        number: 5,
        path: 'wrong',
        scene: {
          path: `/my-deliveries/${WAITING_OF_DRIVER.id}`,
          as: DRIVER,
          cue: 'deliver:503',
          steps: SENT,
        },
        sentence: {
          en: 'A send that failed, the photo kept',
          vi: 'Gửi không thành công, ảnh vẫn còn',
        },
        question: 'Would the driver know nothing was lost, and to try again?',
      },
      {
        id: 'driver-6-cancelled',
        number: 6,
        path: 'wrong',
        scene: {
          path: `/my-deliveries/${WAITING_OF_DRIVER.id}`,
          as: DRIVER,
          cue: 'deliver:409',
          steps: SENT,
        },
        sentence: {
          en: 'The office cancelled it first',
          vi: 'Văn phòng đã hủy trước',
        },
        question: 'Would the driver know not to deliver it?',
      },
    ],
  },
  {
    id: 'office-reconcile',
    person: 'office',
    part: 'day-end',
    title: { en: 'Each driver’s day settled', vi: 'Đối soát ngày của từng tài xế' },
    screens: [
      {
        id: 'reconcile-1-requests',
        number: 1,
        path: 'main',
        scene: { path: '/deliveries', as: 'EMP-0001' },
        sentence: {
          en: 'Delivery requests: each driver’s cash to bring back, delivered n of m, the day open',
          vi: 'Yêu cầu giao hàng: tiền mặt tài xế cần mang về, đã giao n trên m, ngày chưa chốt',
        },
        question:
          'Would the office know whose day is still to settle, and what each should bring back?',
      },
      {
        id: 'reconcile-2-day',
        number: 2,
        path: 'main',
        scene: { path: DRIVER_DAY_PATH, as: 'EMP-0001' },
        sentence: {
          en: 'A driver’s day: the delivered requests and their sum, the one still waiting apart',
          vi: 'Ngày của một tài xế: các yêu cầu đã giao và tổng của chúng, yêu cầu còn chờ để riêng',
        },
        question:
          'Would the office know how much this driver should hand in, and for which deliveries?',
      },
      {
        id: 'reconcile-3-cash',
        number: 3,
        path: 'main',
        scene: { path: DRIVER_DAY_PATH, as: 'EMP-0001', steps: CASH_TYPED },
        sentence: {
          en: 'The cash typed: short by 20,000 đồng',
          vi: 'Đã nhập tiền mặt: thiếu 20.000 đồng',
        },
        question: 'Would the office see at once what is missing?',
      },
      {
        id: 'reconcile-4-check',
        number: 4,
        path: 'main',
        scene: { path: DRIVER_DAY_PATH, as: 'EMP-0001', steps: CLOSE_ASKED },
        sentence: {
          en: 'Close the day: the check names the cash, the gap and the request still waiting, which the close cancels so that its order can be sent again',
          vi: 'Chốt ngày: bước kiểm tra nêu tiền mặt, chênh lệch và yêu cầu còn chờ, mà khi chốt sẽ bị hủy để điều phối lại',
        },
        question: 'Would the office know what closing the day does?',
      },
      {
        id: 'reconcile-5-closed',
        number: 5,
        path: 'main',
        scene: { path: DRIVER_DAY_PATH, as: 'EMP-0001', steps: CLOSE_CONFIRMED },
        sentence: {
          en: 'Closed: to collect, handed in, the gap and who closed it',
          vi: 'Đã chốt: cần thu, đã nộp, chênh lệch và người chốt',
        },
        question: 'Would the office know this day is settled for good?',
      },
      {
        id: 'reconcile-6-yesterday',
        number: 6,
        path: 'main',
        scene: { path: `/deliveries?day=${addDays(DEMO_TODAY, -1)}`, as: 'EMP-0001' },
        sentence: {
          en: 'Yesterday: every driver’s day closed, one short',
          vi: 'Hôm qua: ngày của mọi tài xế đã chốt, một ngày thiếu tiền',
        },
        question: 'Would the office trust that the past days are settled?',
      },
      {
        id: 'reconcile-7-moved',
        number: 7,
        path: 'wrong',
        scene: {
          path: DRIVER_DAY_PATH,
          as: 'EMP-0001',
          cue: 'closeDay:409',
          steps: CLOSE_CONFIRMED,
        },
        sentence: {
          en: 'A delivery made meanwhile: the new figures, nothing closed',
          vi: 'Có yêu cầu vừa được giao: số liệu mới, chưa chốt gì',
        },
        question: 'Would the office know to count again before closing?',
      },
      {
        id: 'reconcile-8-failed',
        number: 8,
        path: 'wrong',
        scene: {
          path: DRIVER_DAY_PATH,
          as: 'EMP-0001',
          cue: 'closeDay:503',
          steps: CLOSE_CONFIRMED,
        },
        sentence: {
          en: 'A close that failed, the cash kept',
          vi: 'Chốt không thành công, tiền mặt đã nhập vẫn còn',
        },
        question: 'Would the office know nothing was closed, and to try again?',
      },
      {
        id: 'reconcile-9-week',
        number: 9,
        path: 'main',
        scene: {
          path: `/deliveries?day=${addDays(DEMO_TODAY, -6)}&to=${DEMO_TODAY}`,
          as: 'EMP-0001',
        },
        sentence: {
          en: 'A week’s delivery requests: by day, each naming its driver, with no cash to bring back and no close',
          vi: 'Yêu cầu giao hàng của một tuần: theo ngày, mỗi yêu cầu ghi tài xế, không có tiền mang về và chốt ngày',
        },
        question: 'Would the office find the week’s deliveries and who carries each?',
      },
    ],
  },

  {
    id: 'operator-root-password',
    person: 'operator',
    part: 'setup',
    title: {
      en: 'Set a client’s root password anew',
      vi: 'Đặt lại mật khẩu tài khoản quản trị của công ty',
    },
    screens: [
      {
        id: 'rp-1-form',
        number: 1,
        path: 'main',
        scene: { path: ROOT_PASSWORD_PATH, operator: true, steps: ROOT_TYPED },
        sentence: {
          en: 'The page: the company, its code typed, the password twice, what it ends',
          vi: 'Trang này: tên công ty, mã đã nhập, mật khẩu hai lần, điều nó chấm dứt',
        },
        question:
          'Would you know whose password this changes, that their root is signed out, and that leaving it empty makes one?',
      },
      {
        id: 'rp-2-rule',
        number: 2,
        path: 'wrong',
        scene: {
          path: ROOT_PASSWORD_PATH,
          operator: true,
          steps: [
            ROOT_CODE,
            { fill: 'person.passwordNew', text: 'weak' },
            { fill: 'person.passwordAgain', text: 'weak' },
            { press: 'operator.rootSet' },
          ],
        },
        sentence: {
          en: 'A typed password refused on the form, the rule said',
          vi: 'Mật khẩu nhập bị từ chối ngay trên biểu mẫu, quy tắc được nêu rõ',
        },
        question: 'Does this say what to fix?',
      },
      {
        id: 'rp-3-made',
        number: 3,
        path: 'main',
        scene: {
          path: ROOT_PASSWORD_PATH,
          operator: true,
          steps: [ROOT_CODE, { press: 'operator.rootSet' }],
        },
        sentence: {
          en: 'Left empty, made: the new password, once, to copy and send',
          vi: 'Để trống, ứng dụng tạo: mật khẩu mới, chỉ một lần, để sao chép và gửi',
        },
        question: 'Would you know to send it to the root, and that it is not shown again?',
      },
      {
        id: 'rp-4-failed',
        number: 4,
        path: 'wrong',
        scene: {
          path: ROOT_PASSWORD_PATH,
          operator: true,
          cue: 'setRootPassword:503',
          steps: [...ROOT_TYPED, { press: 'operator.rootSet' }],
        },
        sentence: {
          en: 'Not set: the service failed, the password as it was',
          vi: 'Chưa đặt được: dịch vụ lỗi, mật khẩu vẫn như cũ',
        },
        question: 'Would you know nothing changed, and to try again?',
      },
    ],
  },

  {
    id: 'operator-team',
    person: 'operator',
    part: 'setup',
    title: {
      en: 'Who else may sign in here',
      vi: 'Ai khác được đăng nhập vào đây',
    },
    screens: [
      {
        id: 'tm-1-list',
        number: 1,
        path: 'main',
        scene: { path: '/operator/operators', operator: true },
        sentence: {
          en: 'The operators: name with who added them (the day alone once that one is deleted) and when, passkeys, last sign-in, a tag only on an invited one; you tagged; an invited one offers New link, every other row but yours a Replacement link (for a lost passkey) and a Delete in its ⋯ menu',
          vi: 'Các quản trị viên: tên kèm ai thêm (chỉ ngày khi người đó đã bị xóa) và khi nào, khóa truy cập, lần đăng nhập gần nhất, nhãn chỉ ở người đang được mời; bạn được gắn nhãn; người đang được mời có Tạo đường dẫn mới, mỗi dòng còn lại trừ dòng của bạn có Đường dẫn thay khóa và Xóa trong menu ⋯',
        },
        question:
          'Is this who you expect may sign in, and would you find the delete of a row in its menu?',
      },
      {
        id: 'tm-2-name',
        number: 2,
        path: 'main',
        scene: {
          path: '/operator/operators/new',
          operator: true,
          steps: [NEW_OPERATOR_NAME],
        },
        sentence: {
          en: 'Creating an operator: a name',
          vi: 'Thêm quản trị viên: một cái tên',
        },
        question: 'Would you know that a name is all you give, and that your passkey is asked?',
      },
      {
        id: 'tm-3-added',
        number: 3,
        path: 'main',
        scene: {
          path: '/operator/operators/new',
          operator: true,
          steps: [NEW_OPERATOR_NAME, { press: 'team.make' }],
        },
        sentence: {
          en: 'Added: the join link, once, to send',
          vi: 'Đã thêm: đường dẫn tham gia, chỉ một lần, để gửi đi',
        },
        question:
          'Would you know to send the link to your colleague, and that it is not shown again?',
      },
      {
        id: 'tm-4-link',
        number: 4,
        path: 'main',
        scene: {
          path: '/operator/operators',
          operator: true,
          steps: [{ press: 'team.newLink' }, { press: 'team.linkMake' }],
        },
        sentence: {
          en: 'A new link for a colleague, asked in a sheet over the list: shown once, to copy and send',
          vi: 'Đường dẫn mới cho đồng nghiệp, hỏi trong một bảng trên danh sách: chỉ hiện một lần, để sao chép và gửi đi',
        },
        question:
          'Would you know the link is shown only once, and that it is to send to your colleague?',
      },
      {
        id: 'tm-5-delete',
        number: 5,
        path: 'main',
        scene: {
          path: '/operator/operators',
          operator: true,
          steps: [{ press: 'person.moreActs' }, { press: 'team.delete' }],
        },
        sentence: {
          en: 'Deleting a colleague, asked in a sheet over the list: what goes, and that it cannot be undone',
          vi: 'Xóa một đồng nghiệp, hỏi trong một bảng trên danh sách: những gì sẽ mất, và không thể hoàn tác',
        },
        question: 'Would you know this cannot be undone, and that your passkey will be asked?',
      },
      {
        id: 'tm-6-taken',
        number: 6,
        path: 'wrong',
        scene: {
          path: '/operator/operators/new',
          operator: true,
          steps: [
            { fill: 'team.nameLabel', text: DEMO_INVITED_NAME.toLowerCase() },
            { press: 'team.make' },
          ],
        },
        sentence: {
          en: 'The name taken',
          vi: 'Tên đã có người dùng',
        },
        question: 'Would you know the name is taken, that no one was added, and to choose another?',
      },
    ],
  },

  {
    id: 'operator-delete-client',
    person: 'operator',
    part: 'setup',
    title: {
      en: 'Delete a client and everything it owns',
      vi: 'Xóa một công ty và mọi thứ của họ',
    },
    screens: [
      {
        id: 'dc-1-page',
        number: 1,
        path: 'main',
        scene: {
          path: DELETE_CLIENT_PATH,
          operator: true,
          steps: [{ see: 'operator.deleteCompany' }],
        },
        sentence: {
          en: 'The delete page before anything is pressed: the company, what goes and cannot come back, the code to type, the red button',
          vi: 'Trang xóa trước khi bấm gì: tên công ty, những gì sẽ mất và không thể khôi phục, mã cần nhập, nút đỏ',
        },
        question:
          'Does this read as a wall: would you know everything of this client goes for good, and that you must type its code first?',
      },
      {
        id: 'dc-2-code',
        number: 2,
        path: 'wrong',
        scene: {
          path: DELETE_CLIENT_PATH,
          operator: true,
          steps: [{ fill: 'operator.deleteClientCodeLabel', text: 'binh-an' }],
        },
        sentence: {
          en: 'The wrong code typed: the red button stays shut, nothing can be sent',
          vi: 'Nhập sai mã: nút đỏ vẫn khóa, không thể gửi gì cả',
        },
        question: 'Would you know the client was not deleted, and to type the right code?',
      },
      {
        id: 'dc-3-failed',
        number: 3,
        path: 'wrong',
        scene: {
          path: DELETE_CLIENT_PATH,
          operator: true,
          cue: 'deleteClient:503',
          steps: [
            DELETE_CODE,
            { press: 'operator.deleteClientMake' },
            { see: 'operator.deleteClientFailed' },
            { see: 'operator.deleteClientResume' },
          ],
        },
        sentence: {
          en: 'The service failed: the client may not be fully deleted, look at the list and press again',
          vi: 'Dịch vụ lỗi: công ty có thể chưa bị xóa hết, hãy xem danh sách và bấm lại',
        },
        question:
          'Would you know the client may be only partly deleted, and that pressing again picks up where it stopped?',
      },
      {
        id: 'dc-4-gone',
        number: 4,
        path: 'main',
        scene: {
          path: DELETE_CLIENT_PATH,
          operator: true,
          steps: [DELETE_CODE, { press: 'operator.deleteClientMake' }, { see: 'nav.clients' }],
        },
        sentence: {
          en: 'Deleted: the clients list comes back without the client',
          vi: 'Đã xóa: danh sách công ty hiện lại, không còn công ty đó',
        },
        question: 'Does the list read as finished: is the client gone from it?',
      },
    ],
  },
];

type DrawnState = MockScreen['states'][number];

/** A scene as the build draws it: the screen it is, in the walk it is in. */
export type DrawnScene = { id: string; walk: string; scene: Scene; device?: Device };

/** What a walk screen draws: a state of the mock, or a scene of the app. */
export type Drawn = DrawnState | DrawnScene;

/**
 * What each walk screen draws, under `walk:screen`: the mock's state a screen names, or its scene.
 * A screen naming a state the mock lacks stops the build, naming the walk, the screen and the
 * state.
 */
export function resolveDrawn(walks: readonly Walk[], mock: readonly MockScreen[]) {
  const drawn = new Map<string, Drawn>();
  for (const walk of walks) {
    for (const screen of walk.screens) {
      if (screen.scene) {
        drawn.set(`${walk.id}:${screen.id}`, {
          id: screen.id,
          walk: walk.id,
          scene: screen.scene,
          ...(screen.device && { device: screen.device }),
        });
        continue;
      }
      const found = mock
        .find((candidate) => candidate.number === screen.mock.screen)
        ?.states.find((state) => state.id === screen.mock.state);
      if (!found) {
        throw new Error(
          `walk ${walk.id}, screen ${screen.id}: the mock draws no state "${screen.mock.screen} ${screen.mock.state}"`,
        );
      }
      drawn.set(`${walk.id}:${screen.id}`, found);
    }
  }
  return drawn;
}
