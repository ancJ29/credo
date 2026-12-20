import type { Language } from '@credo/shared';
import { useTranslation } from 'react-i18next';

/** The colour slot (1 to 9) of the sample department, so its name's words, its avatars and its filter dot are one colour. */
export const SAMPLE_SLOT = 1;

/** The language the gallery's stage draws in: the one its provider was started with. */
export function useLanguage(): Language {
  return useTranslation().i18n.language === 'en' ? 'en' : 'vi';
}

/**
 * A record's own data, what the app stores and never translates: a person's name, department and
 * position, a company's and a customer's name, a good's name. The picked language does not move it,
 * so words or an avatar drawn from it keeps its colour in either language.
 */
const RECORD = {
  person: 'Nguyễn Văn An',
  shortName: 'An',
  shortNameTwo: 'An V.',
  phone: '0901 234 567',
  people: [
    { name: 'Nguyễn Văn An', phone: '0901 234 567' },
    { name: 'Trần Thị Bình', phone: '0902 345 678' },
    { name: 'Lê Minh Chi', phone: '0903 456 789' },
  ],
  lines: [
    { name: 'Gạo nếp', quantity: 12, amount: 480000 },
    { name: 'Nước mắm', quantity: 6, amount: 270000 },
    { name: 'Trà nhài', quantity: 3, amount: 195000 },
  ],
  // A company's own steps, a driver's tabs: stored data, never translated (the last is a 40-character word).
  stepTabs: ['Chờ lấy hàng · 1', 'Đang giao · 0', 'Đã giao · 5', 'Không giao · 1'],
  longStepTab: 'Chờ khách xác nhận lại địa chỉ giao · 1',
  staffMember: 'Nhân viên',
  shop: 'Công ty An Phát',
  longShop: 'Công ty trách nhiệm hữu hạn Thương mại và Dịch vụ An Phát Thịnh Vượng',
  shopFormatted: '<b>An</b><br><span style="color:#1d3557">Phát</span>',
  shopDescription: 'Gạo và thực phẩm, giao tận nơi',
  shopAddress: '12 Lê Lợi',
  departmentValue: 'Kinh doanh',
} as const;

/**
 * The words a gallery sample says that no screen says (a person, a shop, a message), in both
 * languages. A word a screen says is read from the dictionary by its key, never written here, and
 * nothing of the data set is imported: the app's bundle holds this file in the gallery's chunk.
 */
export const SAMPLES: Record<
  Language,
  {
    person: string;
    shortName: string;
    shortNameTwo: string;
    phone: string;
    people: readonly { name: string; phone: string }[];
    stepTabs: readonly string[];
    longStepTab: string;
    lines: readonly { name: string; quantity: number; amount: number }[];
    staffMember: string;
    actions: string;
    changesKept: string;
    shop: string;
    longShop: string;
    shopFormatted: string;
    shopDescription: string;
    shopAddress: string;
    address: string;
    email: string;
    save: string;
    cancel: string;
    saveDraft: string;
    send: string;
    deleteRecord: string;
    mainAction: string;
    otherAction: string;
    quietAction: string;
    aField: string;
    aBadge: string;
    or: string;
    linkTitle: string;
    linkSubtitle: string;
    scanQr: string;
    enterCode: string;
    backToSignIn: string;
    codeValue: string;
    secretValue: string;
    passwordHint: string;
    codeHint: string;
    sectionLine: string;
    fileHint: string;
    departmentHint: string;
    departmentError: string;
    colourHint: string;
    colourError: string;
    departmentValue: string;
    messages: Record<string, string>;
  }
> = {
  en: {
    ...RECORD,
    actions: 'Actions',
    changesKept: 'Changes are kept when you save.',
    address: 'Address',
    email: 'Email',
    save: 'Save',
    cancel: 'Cancel',
    saveDraft: 'Save a draft',
    send: 'Send',
    deleteRecord: 'Delete the record',
    mainAction: 'Main action',
    otherAction: 'Other action',
    quietAction: 'Quiet action',
    aField: 'A field',
    aBadge: 'A badge',
    or: 'or',
    linkTitle: 'Sign in with a link',
    linkSubtitle: 'Scan the QR code or enter the sign-in code to sign in',
    scanQr: 'Scan the QR code',
    enterCode: 'Enter the code by hand',
    backToSignIn: 'Back to sign-in',
    codeValue: 'NV-001',
    secretValue: 'a-long-secret',
    passwordHint: 'At least eight characters.',
    codeHint: 'Leave empty to get one made.',
    sectionLine: 'Saved as soon as it is chosen.',
    fileHint: 'A spreadsheet in .xlsx or .csv.',
    departmentHint: 'The department the person works in.',
    departmentError: 'Pick a department first.',
    colourHint: 'A hex value such as the palette gives.',
    colourError: 'Enter the colour as # and six hex digits.',
    messages: {
      Error: 'The name could not be saved.',
      Warning: 'Someone changed this record first.',
      Success: 'The order was sent.',
      Info: 'Prices change on the first of the month.',
      Saved: 'Saved.',
      Standing: 'This client has no staff yet, so nothing can move.',
      'Not found': 'This address names no page.',
    },
  },
  vi: {
    ...RECORD,
    actions: 'Thao tác',
    changesKept: 'Thay đổi được lưu khi bạn bấm lưu.',
    address: 'Địa chỉ',
    email: 'Email',
    save: 'Lưu',
    cancel: 'Hủy',
    saveDraft: 'Lưu nháp',
    send: 'Gửi',
    deleteRecord: 'Xóa bản ghi',
    mainAction: 'Thao tác chính',
    otherAction: 'Thao tác khác',
    quietAction: 'Thao tác phụ',
    aField: 'Một ô nhập',
    aBadge: 'Một nhãn',
    or: 'hoặc',
    linkTitle: 'Đăng nhập bằng đường dẫn',
    linkSubtitle: 'Quét mã QR hoặc nhập mã đăng nhập để đăng nhập',
    scanQr: 'Quét mã QR',
    enterCode: 'Nhập mã thủ công',
    backToSignIn: 'Quay lại đăng nhập',
    codeValue: 'NV-001',
    secretValue: 'mat-khau-dai',
    passwordHint: 'Ít nhất tám ký tự.',
    codeHint: 'Để trống để hệ thống tự tạo.',
    sectionLine: 'Lưu ngay khi được chọn.',
    fileHint: 'Bảng tính dạng .xlsx hoặc .csv.',
    departmentHint: 'Phòng ban mà nhân viên làm việc.',
    departmentError: 'Hãy chọn phòng ban trước.',
    colourHint: 'Mã màu như bảng màu cho.',
    colourError: 'Nhập màu dạng # và sáu chữ số hex.',
    messages: {
      Error: 'Không thể lưu tên.',
      Warning: 'Người khác đã sửa bản ghi này trước.',
      Success: 'Đã gửi đơn hàng.',
      Info: 'Giá thay đổi vào ngày đầu mỗi tháng.',
      Saved: 'Đã lưu.',
      Standing: 'Công ty này chưa có nhân viên nên chưa thể thao tác.',
      'Not found': 'Địa chỉ này không có trang nào.',
    },
  },
};

/** What a sample's press does: nothing. The one handler every sample that takes one is given. */
export const NOTHING = (): void => undefined;
