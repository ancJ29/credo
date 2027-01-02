/**
 * The app's word list: each thing's one Vietnamese name, and the variants it replaces. The test
 * over `vi.ts` (terms.test.ts) fails on a variant left in a value, so a new line cannot bring an
 * old name back. `kept` lists the keys (by their dotted path's start) where a variant is a
 * different thing that happens to share the word, each with its reason.
 */
export interface Term {
  /** What the thing is, in English. */
  thing: string;
  /** Its one Vietnamese name. */
  use: string;
  /** The names it replaces, matched in every value of the Vietnamese dictionary. */
  variants: RegExp[];
  /** Where a variant stays, and why. */
  kept?: { at: string; why: string }[];
}

export const TERMS: Term[] = [
  {
    thing: "an operator's client",
    use: 'công ty',
    variants: [/khách hàng/i, /Tên khi tạo/],
    kept: [
      { at: 'nav.customers', why: "a company's own customers, in the menu" },
      { at: 'operator.deleteClientIntro', why: "a company's own customers, named by its delete" },
      { at: 'nav.short.customers', why: "a company's own customers, in the tab bar" },
      { at: 'settings.group.customers', why: "a company's own customers, a settings group" },
      {
        at: 'settings.groupsPeople',
        why: "a company's own staff and customers, a heading of its settings",
      },
      {
        at: 'permissions.area.customers',
        why: "a company's own customers, in a permission's heading",
      },
      {
        at: 'permissions.customers_',
        why: "a company's own customers, in a permission's line",
      },
      { at: 'history.by.customer', why: "a company's own customers, in the history" },
      { at: 'lists.customers', why: "a company's own customers, their list and import" },
      { at: 'orders.customer', why: "an order's customer, its column" },
      { at: 'orders.barAllCustomer', why: "an order's customer, the filter's word for every one" },
      { at: 'orders.unsavedNobody', why: "an order's customer, none chosen yet" },
      { at: 'orders.copyCustomerGone', why: "a copied order's customer, gone" },
      {
        at: 'landing.home.howto1',
        why: "a company's own customers, which the sales page tells a visitor to add",
      },
      {
        at: 'contact.keep',
        why: "a company's own customer, the press that saves an address for them and the line when their addresses are full",
      },
      {
        at: 'notesBar.customer',
        why: "a delivery note's customer, its filter and the filter's “all”",
      },
    ],
  },
  {
    thing: "the section of a record that holds the company's own fields",
    use: 'thông tin thêm',
    variants: [/thông tin riêng của công ty/i, /thông tin (tùy|tuỳ) chỉnh/i],
  },
  {
    thing: 'an operator',
    use: 'quản trị viên',
    variants: [/người vận hành/i, /quản trị viên (hệ thống|console)/i],
  },
  {
    thing: "a company's owner, the person who signs it up",
    use: 'quản trị',
    variants: [/chủ công ty/i, /chủ tài khoản/i],
  },
  {
    thing: 'what a staff person is sent to sign in',
    use: 'thông tin đăng nhập',
    variants: [/lời mời/i],
    kept: [
      {
        at: 'team.invited',
        why: "an operator's own invitation in the console, not a staff person's sign-in",
      },
      {
        at: 'team.make',
        why: "an operator's own invitation in the console, not a staff person's sign-in",
      },
      {
        at: 'team.addedTitle',
        why: "an operator's own invitation in the console, not a staff person's sign-in",
      },
      {
        at: 'team.deleteIntro',
        why: "an operator's own invitation in the console, not a staff person's sign-in",
      },
      {
        at: 'passkey.joinFor',
        why: "an operator's own invitation in the console, not a staff person's sign-in",
      },
      {
        at: 'passkey.joinMadeByNone',
        why: "an operator's own invitation in the console, not a staff person's sign-in",
      },
      {
        at: 'passkey.dead',
        why: "an operator's own invitation in the console, not a staff person's sign-in",
      },
    ],
  },
  {
    thing: "writing a person's name",
    use: 'nhập tên',
    variants: [/đặt tên/i],
    kept: [
      { at: 'passkey.keyOf', why: 'naming a passkey, not writing a person’s name' },
      { at: 'passkey.renameEmpty', why: 'naming a passkey, not writing a person’s name' },
    ],
  },
  {
    thing: 'the money a delivery is to collect',
    use: 'tiền cần thu',
    variants: [/tiền cần nộp/i, /\bCOD\b/],
  },
  {
    thing: 'a delivery note',
    use: 'phiếu giao',
    variants: [/đơn giao/i, /lượt giao/i],
    kept: [
      {
        at: 'history.by.deliveryCancel',
        why: 'a key of the partner’s words file, changed when it is back',
      },
      {
        at: 'nav.myDeliveries',
        why: "the driver's menu name, in the partner's words file, changed when it is back",
      },
      { at: 'myDeliveries.back', why: 'the way back, named by that menu as every way back is' },
    ],
  },
  { thing: 'a product', use: 'sản phẩm', variants: [/hàng hóa/i] },
  {
    thing: 'a web address',
    use: 'đường dẫn',
    variants: [/liên kết/i, /sao chép địa chỉ/i, /địa chỉ này đã có người/i, /(?<!\{\{)\blink\b/i],
    kept: [
      {
        at: 'auth.passkeyRefused',
        why: '"liên kết" as linked to an account, not a web address',
      },
    ],
  },
  {
    thing: 'a person whose account is locked',
    use: 'khóa tài khoản, đã khóa',
    variants: [/nghỉ/i, /cho làm lại/i],
  },
  {
    thing: "a company's owner account",
    use: 'tài khoản quản trị',
    variants: [/tài khoản chủ/i, /tài khoản root/i],
    kept: [
      { at: 'forbidden.text', why: 'a key of the partner’s words file, changed when it is back' },
    ],
  },
  { thing: 'a position', use: 'vị trí', variants: [/chức vụ/i] },
  { thing: 'a delivery past its day', use: 'quá hạn', variants: [/trễ/i] },
  { thing: 'the console', use: 'bảng điều khiển', variants: [/\bconsole\b/i] },
  { thing: 'a build', use: 'phiên bản', variants: [/\bbuild\b/i] },
  { thing: 'the command line', use: 'dòng lệnh', variants: [/\bCLI\b/] },
  {
    thing: 'the services',
    use: 'máy chủ trung gian, kho dữ liệu',
    variants: [/\bBFF\b/, /c-storage/],
  },
  { thing: 'a file', use: 'tệp', variants: [/\bfile\b/i] },
  { thing: 'delete', use: 'xóa', variants: [/xoá/i] },
  { thing: 'lock', use: 'khóa', variants: [/khoá/i] },
  { thing: 'cancel', use: 'hủy', variants: [/huỷ/i] },
  { thing: "the product's name", use: 'Credo', variants: [/\bcredo\b/] },
  {
    thing: 'a button that opens a dialog',
    use: 'its words with no trailing "…" (real truncation ends in one)',
    variants: [/…$/],
    kept: [
      {
        at: 'orders.placeLinkHint',
        why: 'a link’s example in its field, which ends in “…” as the link’s start does; no button',
      },
      {
        at: 'speak.step.',
        why: 'what the microphone is doing while it lasts, a status; no button',
      },
    ],
  },
];
