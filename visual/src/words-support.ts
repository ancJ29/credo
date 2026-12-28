// What the words.*.test.tsx files share: the proofs of the piece-2 walks' screens (a line only a scene whose steps
// ran can hold), the reader of a dictionary key left showing, and the three shares the proofs' cases are cut in.
import { addDays, LANGUAGES, phoneShown, PROOF_MAX } from '@credo/shared';
import {
  DEMO_CUSTOMERS,
  DEMO_DELIVERIES,
  DEMO_EMPLOYEES,
  DEMO_NEXT_REQUEST_NUMBER,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { SCREENS } from '@credo/ui/mock';
import { DICTIONARIES } from '@credo/ui/words';
import { expect } from 'vitest';
import { resolveDrawn, WALKS } from './walks';
import { readWords } from './words';

/** The minute the fake stamps a scene's delivery with (the data set's day at ten, UTC), as the machine that draws it reads its own zone: 17:00 in Vietnam, 10:00 on a runner. */
const STORY_MINUTE = new Date(`${DEMO_TODAY}T10:00:00Z`).toTimeString().slice(0, 5);

/** A key with no words shows as the key: a dotted name that starts with a group, bar a file name. */
const KEY = new RegExp(
  `(?<![A-Za-z_.])(${Object.keys(DICTIONARIES.en).join('|')})(?!\\.(?:xlsx|csv)\\b)(\\.[a-z][A-Za-z0-9_]*)+`,
);
export const showsKey = (line: string) => KEY.test(line);

/** Whether a record has a note the page draws: a text that is not empty, never an array index. */
const hasNote = (one: { extra: Record<string, unknown> }) =>
  typeof one.extra['note'] === 'string' && one.extra['note'] !== '';

/** The driver the orders' scenes choose, by the id the fake's choice holds, and the request they cancel. */
const DRIVER = DEMO_EMPLOYEES.find((person) => person.code === 'EMP-0005')!;
// the driver as the confirm panel's drop-down shows it: the name alone (the code is a grey line in the list)
const DRIVER_SHOWN = DRIVER.name;
const WAITING = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0006',
)!;

/** The request the driver's scenes open, and the one the data set delivered, which the office's scenes open. */
const WAITING_OF_DRIVER = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === 'EMP-0005',
)!;
const DRAFT_YESTERDAY = DEMO_ORDERS.find(
  (one) => one.day === addDays(DEMO_TODAY, -1) && one.state === 'draft',
)!;
const DELIVERED = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'delivered',
)!;

/** A number as a language writes it, and an amount of đồng with the language's unit. */
const numberIn = (w: (typeof DICTIONARIES)['en'], amount: number) =>
  new Intl.NumberFormat(w === DICTIONARIES.vi ? 'vi' : 'en').format(amount);
const moneyIn = (w: (typeof DICTIONARIES)['en'], amount: number) =>
  w.orders.money.replace('{{amount}}', numberIn(w, amount));

/** A line only a scene whose steps ran can hold, for each piece-2 screen, in a language's words. */
export const PROOF: Record<string, (w: (typeof DICTIONARIES)['en']) => string | string[]> = {
  'admin-staff-setup:setup-1-departments-positions': (w) =>
    `heading: ${w.settings.group.staff.name}`,
  // the field just added has no key yet; the saved ones show theirs
  'admin-staff-setup:setup-2-fields': (w) => `textbox "${w.setup.ownKey}"`,
  'admin-staff:staff-1-list': (w) => `heading: ${w.staff.title}`,
  'admin-staff:staff-2-add': (w) => `textbox "${w.addPerson.name}" = "Mai Linh"`,
  'admin-staff:staff-3-added': (w) => `textbox "${w.addPerson.firstPassword}" = "Tbnkhmvrqc!4827"`,
  'admin-staff:staff-4-person': () => `main: ${phoneShown('0903 111 002')}`,
  'admin-staff:staff-5-permissions': (w) => `checkbox "${w.permissions.staff_canDelete}" checked`,
  'admin-staff:staff-6-password': (w) => `textbox "${w.person.passwordShown}" = "Tbnkhmvrqc!4827"`,
  'admin-staff:staff-7-archive': (w) => `button: ${w.person.switchOffConfirm}`,
  'admin-staff:staff-8-left': () => 'button: Hoàng Gia Huy',
  'admin-staff:staff-9-code-taken': (w) => `alert: ${w.addPerson.taken}`,
  'admin-staff:staff-10-save-conflict': (w) => `alert: ${w.person.conflict}`,
  'admin-staff:staff-11-save-failed': (w) => `alert: ${w.person.saveFailed}`,
  'admin-staff:staff-12-own-fields': (w) => `textbox "${w.addPerson.personalPhone}" = "0909555666"`,
  'admin-staff:staff-13-photo': (w) => `button: ${w.person.photoSave}`,
  'admin-staff:staff-14-search': (w) =>
    `textbox "${w.staff.search}" = "phong" placeholder "${w.staff.searchPlaceholder}"`,
  'admin-staff:staff-15-code-changed': (w) => `status: ${w.person.saved}`,
  'admin-staff:staff-16-field-refused': (w) => `region: ${w.fields.invalidNumber}`,
  'admin-staff:staff-19-import': () => 'button: import.xlsx',
  'admin-staff:staff-20-preview': (w) => `heading: ${w.import.previewTitle}`,
  'admin-staff:staff-21-imported': (w) => `heading: ${w.import.doneTitle}`,
  'admin-staff:staff-22-no-name': (w) =>
    `alert: ${w.import.noName.replaceAll('{{name}}', w.addPerson.name)}`,
  'admin-staff:staff-23-back-on': (w) => `button: ${w.person.openPassword}`,
  'admin-staff:staff-24-email-sign-in': (w) =>
    `textbox "${w.auth.username}" = "hung@minh-phat.example"`,
  'admin-staff:staff-25-add-passkey': (w) => `heading: ${w.ownPasskey.title}`,
  'admin-staff:staff-26-passkey-added': (w) => `status: ${w.ownPasskey.added}`,
  'admin-staff:staff-27-passkey-sign-in': (w) => `heading: ${w.ownPasskey.title}`,
  'admin-staff:staff-28-passkey-not-given': (w) => `alert: ${w.passkey.notGiven}`,
  'admin-staff:staff-29-passkey-refused': (w) => `alert: ${w.auth.passkeyRefused}`,
  'admin-staff:staff-30-no-passkey': (w) => `heading: ${w.ownPasskeys.title}`,
  'admin-staff:staff-31-person-passkeys': (w) => `heading: ${w.person.passkeysTitle}`,
  'admin-staff:staff-32-person-passkeys-asked': (w) => `button: ${w.person.passkeysConfirm}`,
  'admin-staff:staff-33-person-passkeys-removed': (w) =>
    `status: ${w.person.passkeysRemoved.replace('{{name}}', 'Lan')}`,
  'admin-staff:staff-34-history': (w) => `heading: ${w.history.did.save}`,
  'admin-staff:staff-35-no-personal': () => 'heading: Võ Thanh Tùng',
  'admin-staff:staff-36-code-taken': (w) => `textbox "${w.person.code}" = "EMP-0003"`,
  'admin-staff:staff-37-editing': (w) => `form: ${w.settings.dirtyMany.replace('{{count}}', '2')}`,
  'admin-staff:staff-38-quick-view': (w) => `button: ${w.staff.openFull}`,
  'admin-staff:staff-39-row-menu': (w) => `menuitem: ${w.staff.viewQuick}`,
  'admin-staff:staff-40-switch-asks': (w) => `heading: ${w.person.switchOffTitle}`,
  'office-staff:office-1-menu': (w) => `link: ${w.nav.staff}`,
  'office-staff:office-2-add': (w) => `region: ${w.person.signInNotYet}`,
  'office-staff:office-11-history-by': (w) => `heading: ${w.history.did.create}`,
  'office-staff:office-3-forbidden': (w) => `heading: ${w.forbidden.title}`,
  'office-staff:office-4-nothing': (w) => `heading: ${w.nothing.title}`,
  'office-staff:office-5-settings': (w) => `link: ${w.nav.settings}`,
  'admin-staff:staff-17-email': (w) =>
    `region: ${w.person.signInReadyEmail
      .replace('{{code}}', 'EMP-0002')
      .replace('{{email}}', 'hung@minh-phat.example')}`,
  'admin-staff:staff-41-email-failed': (w) => `alert: ${w.person.emailFailed}`,
  'admin-staff:staff-42-sorted': (w) =>
    `button: ${w.staff.filterRemove.replace('{{name}}', w.column.sortedDown.replace('{{column}}', w.staff.colPerson))}`,
  // below 1200 a formula is a chip, named by the field's own name (the data's, in each language) and the formula
  'admin-staff:staff-43-filtered': (w) =>
    `button: ${w.staff.filterRemove.replace('{{name}}', `${w === DICTIONARIES.vi ? 'Ngày ký hợp đồng' : 'Contract date'} >=01/01/2024`)}`,
  'admin-staff:staff-45-chip-sheet': (w) => `dialog: ${w.staff.filterDrawerTitle}`,
  'admin-staff:staff-44-delete': (w) => `textbox "${w.person.deleteCodeLabel}" = "EMP-0007"`,
  'admin-staff:staff-18-qr': (w) => `img: ${w.person.qrImage}`,
  'office-staff:office-6-password': (w) => `status: ${w.ownPassword.changed}`,
  'office-staff:office-7-password-wrong': (w) => `form: ${w.ownPassword.wrong}`,
  'office-staff:office-8-passkeys': (w) => `heading: ${w.ownPasskeys.title}`,
  'office-staff:office-9-passkey-remove-asked': (w) => `button: ${w.ownPasskeys.removeConfirm}`,
  'office-staff:office-10-passkey-removed': (w) => `status: ${w.ownPasskeys.removed}`,
  'office-staff:office-12-profile': () => `heading: Nguyễn Thị Lan`,
  'phone-sign-in:phone-1-signed-in': (w) => `heading: ${w.nav.home}`,
  'phone-sign-in:phone-2-code-used': (w) => `heading: ${w.qrSignIn.refusedTitle}`,
  'phone-sign-in:phone-3-scan': (w) => `heading: ${w.qrScan.title}`,
  'phone-sign-in:phone-4-signed-in': (w) => `status: ${w.qrScan.signedIn}`,
  'phone-sign-in:phone-5-scan-code-used': (w) => `alert: ${w.qrSignIn.refusedText}`,
  'phone-sign-in:phone-6-no-camera': (w) => `alert: ${w.qrScan.noCamera}`,
  'admin-lists:lists-1-customers': (w) => `heading: ${w.nav.customers}`,
  'admin-lists:lists-2-customers-import': () => 'button: customers.xlsx',
  'admin-lists:lists-3-customers-preview': (w) => `heading: ${w.import.previewTitle}`,
  'admin-lists:lists-4-customers-added': (w) => `heading: ${w.lists.customers.doneTitle}`,
  'admin-lists:lists-5-no-code': (w) =>
    `alert: ${w.lists.noColumn.replaceAll('{{name}}', w.lists.columns.code)}`,
  'admin-lists:lists-6-products': (w) => `heading: ${w.nav.products}`,
  'admin-lists:lists-7-products-preview': (w) => `heading: ${w.import.previewTitle}`,
  'admin-lists:lists-8-products-added': (w) => `heading: ${w.lists.products.doneTitle}`,
  'admin-lists:lists-9-more': (w) => `heading: ${w.nav.more}`,
  'admin-lists:lists-10-customer': () => `heading: ${DEMO_CUSTOMERS.find(hasNote)!.name}`,
  'admin-lists:lists-11-customer-no-note': () =>
    `heading: ${DEMO_CUSTOMERS.find((one) => !hasNote(one))!.name}`,
  'admin-lists:lists-12-product': () => `heading: ${DEMO_PRODUCTS.find(hasNote)!.name}`,
  'admin-lists:lists-13-product-no-note': () =>
    `heading: ${DEMO_PRODUCTS.find((one) => !hasNote(one))!.name}`,
  'admin-lists:lists-14-customer-saved': (w) => `status: ${w.lists.customers.saved}`,
  'admin-lists:lists-15-customer-conflict': (w) => `alert: ${w.lists.customers.conflict}`,
  'admin-lists:lists-16-product-saved': (w) => `status: ${w.lists.products.saved}`,
  'admin-lists:lists-17-product-conflict': (w) => `alert: ${w.lists.products.conflict}`,
  'admin-lists:lists-18-customer-new': (w) => `heading: ${w.lists.customers.newTitle}`,
  'admin-lists:lists-19-code-taken': (w) => `region: ${w.lists.customers.codeTaken}`,
  'admin-lists:lists-20-product-new': (w) => `heading: ${w.lists.products.newTitle}`,
  'admin-lists:lists-21-customer-added': () => 'heading: Cửa hàng Hải Âu',
  'admin-lists:lists-22-customers-search': (w) =>
    `textbox "${w.staff.search}" = "hung thinh" placeholder "${w.lists.customers.searchPlaceholder}"`,
  'admin-lists:lists-23-customer-delete-asked': (w) => `button: ${w.lists.customers.delete}`,
  'office-orders:orders-1-list': (w) => `heading: ${w.nav.orders}`,
  // the second line is the one added by the steps; the form's own list holds the product too, as an option
  'office-orders:orders-2-new': () => 'cell: VT-002 · Cát xây tô',
  'office-orders:orders-3-confirm': (w) =>
    `combobox "${w.orders.driver}" = "${DRIVER_SHOWN}" placeholder "${w.orders.chooseDriver}"`,
  // the draft is confirmed alone, then given: the message of a give, with the request the give made
  // the message's number is a link of its own, so the message and the number are two lines
  'office-orders:orders-4-confirmed': (w) => [
    `status: ${w.orders.done.given.split(' {{number}}')[0]}`,
    `link: ${DEMO_NEXT_REQUEST_NUMBER}`,
  ],
  'office-orders:orders-5-requests': (w) => `heading: ${w.nav.deliveries}`,
  'office-orders:orders-6-request': () => `heading: ${WAITING.number}`,
  // the order's give again is a button of the status row, at every width
  'office-orders:orders-7-cancelled': (w) => `button: ${w.orders.sendAgain}`,
  // their save changed what was typed over: the form says what changed, line by line
  'office-orders:orders-8-conflict': (w) => `alert: ${w.orders.moved}`,
  'office-orders:orders-9-confirm-failed': (w) => `alert: ${w.orders.stepFailed}`,
  'office-orders:orders-10-no-drivers': (w) => `alert: ${w.orders.noDrivers}`,
  'office-orders:orders-11-fulfilled': () => `heading: ${DELIVERED.order.number}`,
  // the proof is the first tab of a delivered note's page
  'office-orders:orders-12-proof': (w) => `tab: ${w.orders.proofTitle}`,
  'office-orders:orders-13-moved-price': () => `heading: ${DRAFT_YESTERDAY.number}`,
  'office-orders:orders-14-repriced': (w) => `status: ${w.orders.done.saved}`,
  // jsdom loads no picture, so the browser's error on the lost address, which draws the line
  // `orders.proofMissing`, is held by `DeliveriesPages.test.tsx`; the page's own tab is here
  'office-orders:orders-15-photo-missing': (w) => `tab: ${w.orders.proofTitle}`,
  'office-orders:orders-16-search': (w) =>
    `textbox "${w.staff.search}" = "phuoc loc" placeholder "${w.orders.searchPlaceholder}"`,
  // the warehouse person reads: the list has its rows and the notice its title, and the lines that a button would add are
  // held absent by the walk's own steps in the browser
  'office-orders:orders-17-products-read': (w) => `heading: ${w.nav.products}`,
  'office-orders:orders-18-product-read': () => `heading: ${DEMO_PRODUCTS.find(hasNote)!.name}`,
  'office-orders:orders-19-order-read': () => `heading: ${WAITING.order.number}`,
  'office-orders:orders-20-customers-refused': (w) => `heading: ${w.forbidden.title}`,
  // the panel's title reads as the page's: the screen is the panel, so its heading is the one the walk's scene waits for
  'office-orders:orders-21-quick-view': () => `heading: ${WAITING.order.number}`,
  'driver-deliveries:driver-1-today': (w) => `heading: ${w.nav.myDeliveries}`,
  'driver-deliveries:driver-2-request': () => `heading: ${WAITING_OF_DRIVER.number}`,
  // the camera's line says its picture is live, as the steps wait for
  'driver-deliveries:driver-3-camera': (w) => `status: ${w.camera.live}`,
  // the preview and its buttons exist only once the photo was chosen
  // the count is the caption
  'driver-deliveries:driver-3-photo': (w) =>
    `main: ${w.myDeliveries.photoCount.replace('{{count}}', '1').replace('{{max}}', String(PROOF_MAX))}`,
  // the line beside the badge: the story clock's minute and day
  'driver-deliveries:driver-4-delivered': (w) =>
    `main: ${w.orders.deliveredAt
      .replace('{{time}}', STORY_MINUTE)
      .replace('{{day}}', w === DICTIONARIES.vi ? '04/11/2026' : '4 Nov 2026')}`,
  // the failure is an alert with its title and its text; the service answered, so the network is not named
  'driver-deliveries:driver-5-send-failed': (w) => `alert: ${w.myDeliveries.unsentAgain}`,
  // a note the office cancelled with no reason says so by its badge alone
  'driver-deliveries:driver-6-cancelled': (w) => `main: ${w.orders.state.cancelled}`,
  // the driver's home, where a sign-in lands
  'driver-deliveries:driver-7-home': (w) => `heading: ${w.nav.home}`,
  'office-reconcile:reconcile-1-requests': (w) =>
    `link: ${w.reconcile.openFor.replace('{{name}}', 'Võ Thanh Tùng')}`,
  'office-reconcile:reconcile-2-day': (w) =>
    `region: ${w.reconcile.waitingHead.replace('{{n}}', '1')}`,
  // the cash typed (the sum to collect less 20,000), as the language writes a number
  'office-reconcile:reconcile-3-cash': (w) =>
    `textbox "${w.reconcile.cash}" = "${moneyIn(w, 47_380_000)}" placeholder "${moneyIn(w, 0)}"`,
  // the button of the check exists only once Close the day was pressed
  'office-reconcile:reconcile-4-check': (w) => `button: ${w.reconcile.closeConfirm}`,
  'office-reconcile:reconcile-5-closed': (w) => `status: ${w.reconcile.closedTitle}`,
  // the closed day's gap is a line of the driver's row, a link to the day
  'office-reconcile:reconcile-6-yesterday': (w) =>
    `link: ${w.reconcile.rowShort.replace('{{amount}}', moneyIn(w, 20_000))}`,
  'office-reconcile:reconcile-7-moved': (w) => `alert: ${w.reconcile.moved}`,
  'office-reconcile:reconcile-8-failed': (w) => `alert: ${w.reconcile.failed}`,
  // a week's range draws the page's title over its days' cards
  'office-reconcile:reconcile-9-week': (w) => `heading: ${w.nav.deliveries}`,
};

/** The piece-2 walks' screens, drawn once for the file that asks. */
export const DRAWN = resolveDrawn(WALKS.slice(4, 12), SCREENS);

/**
 * The proofs' cases in three shares of like time (about 45, 68 and 68 s of the 181 s the 121 of them take), each
 * one file's: the first share goes with the rest of words.test.tsx, the second and third are words.second.test.tsx's
 * and words.third.test.tsx's. The last takes every screen after the second, so a screen added falls into it.
 */
const SCREENS_OF_PROOF = Object.keys(PROOF);
export const PROOF_SHARES = [
  SCREENS_OF_PROOF.slice(0, 19),
  SCREENS_OF_PROOF.slice(19, 63),
  SCREENS_OF_PROOF.slice(63),
];

export const PROOF_TITLE =
  'Each piece-2 walk screen is drawn on the walks page as a fake scene, in both languages, and again the same: %s';

/** One screen's proof: drawn in both languages it holds its line, reads the same again, and shows no key. */
export async function proves(key: string) {
  const what = DRAWN.get(key)!;
  for (const language of LANGUAGES) {
    const navigation = ['office-staff:office-1-menu', 'office-staff:office-5-settings'].includes(
      key,
    );
    const words = await readWords(what, language, navigation);
    expect(words, `${key} ${language}`).toEqual(
      expect.arrayContaining([PROOF[key](DICTIONARIES[language])].flat()),
    );
    // Drawn again from a fresh start, a screen reads the same: an answer is kept by the
    // fingerprint of these words, so one that changes between builds can never stay answered.
    expect(await readWords(what, language, navigation), `${key} ${language} again`).toEqual(words);
    // A leaked dictionary key reads `word.Word`; an email's domain reads the same, so emails are
    // taken out of a line before it is looked at.
    expect(
      // a dictionary key left showing; the demo file's name is not one
      words.filter((line) => showsKey(line.replace(/\S+@\S+/g, ''))),
      key,
    ).toEqual([]);
  }
}
