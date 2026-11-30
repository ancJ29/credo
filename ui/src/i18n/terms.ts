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
      { at: 'nav.short.customers', why: "a company's own customers, in the tab bar" },
      { at: 'settings.group.customers', why: "a company's own customers, a settings group" },
      {
        at: 'permissions.orders_canView',
        why: "a company's own customers, in a permission's line",
      },
      { at: 'history.by.customer', why: "a company's own customers, in the history" },
      { at: 'lists.customers', why: "a company's own customers, their list and import" },
      { at: 'orders.customer', why: "an order's customer, its column" },
      { at: 'orders.chooseCustomer', why: "an order's customer, the choice" },
    ],
  },
  {
    thing: 'an operator',
    use: 'quản trị viên',
    variants: [/người vận hành/i, /quản trị viên (hệ thống|console)/i],
  },
  {
    thing: 'a web address',
    use: 'đường dẫn',
    variants: [/liên kết/i],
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
    use: 'tài khoản chủ',
    variants: [/\broot\b/i],
    kept: [
      {
        at: 'operator.methodCodeLine',
        why: 'the sign-in name "root" itself, typed as it is',
      },
      {
        at: 'signUp.sentText',
        why: 'the sign-in name "root" itself, which a company that signed up by itself types at the door and is told nowhere else',
      },
    ],
  },
  { thing: 'the console', use: 'bảng điều khiển', variants: [/\bconsole\b/i] },
  { thing: 'a build', use: 'phiên bản', variants: [/\bbuild\b/i] },
  { thing: 'the command line', use: 'dòng lệnh', variants: [/\bCLI\b/] },
  {
    thing: 'the services',
    use: 'máy chủ trung gian, kho dữ liệu',
    variants: [/\bBFF\b/, /c-storage/],
    kept: [
      { at: 'services.bffNote', why: 'the technical name, in the small grey note' },
      { at: 'services.storageNote', why: 'the technical name, in the small grey note' },
    ],
  },
  { thing: 'a file', use: 'tệp', variants: [/\bfile\b/i] },
  { thing: 'delete', use: 'xóa', variants: [/xoá/i] },
  { thing: 'lock', use: 'khóa', variants: [/khoá/i] },
  { thing: 'cancel', use: 'hủy', variants: [/huỷ/i] },
  {
    thing: 'a button that opens a dialog',
    use: 'its words with no trailing "…" (real truncation ends in one)',
    variants: [/…$/],
  },
];
