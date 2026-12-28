/**
 * What is asked of the map for an address a person typed (`findPlace.ts`): pure text work, the typed address itself
 * never changed. People still write the districts the map no longer holds and the 63 provinces of before July 2025, and
 * short forms ("Q12", "TPHCM"); the address alone is asked, so a name before the street, a phone and words in brackets
 * are left out.
 */

/** A letter or a figure may not stand before, or after. */
const FREE = '(?<![\\p{L}\\p{N}/])';
const ENDS = '(?![\\p{L}\\p{N}/-])';
const short = (form: string, flags = 'giu') => new RegExp(`${FREE}${form}`, flags);

/** The short forms written out, in this order. */
const SHORT: readonly (readonly [RegExp, string])[] = [
  [short(`(?:(?:thành phố|tp)\\.?\\s*)?(?:hcm|sg)${ENDS}`), 'Thành phố Hồ Chí Minh'],
  [short('tp(?:\\.\\s*|\\s+)(?=\\p{L})'), 'Thành phố '],
  [short(`q(?:\\.\\s*|\\s)?(\\d{1,2})${ENDS}`), 'Quận $1'],
  [short('q\\.\\s*(?=\\p{L})'), 'Quận '],
  [short(`p(?:\\.\\s*|\\s)?(\\d{1,2})${ENDS}`), 'Phường $1'],
  [short('p\\.\\s*(?=\\p{L})'), 'Phường '],
  [short('đ\\.\\s*(?=[\\p{L}\\p{N}])'), 'Đường '],
  // a capital alone: a small "h." is no district
  [short('H\\.\\s*(?=\\p{L})', 'gu'), 'Huyện '],
  [short('tx(?:\\.\\s*|\\s+)(?=\\p{L})'), 'Thị xã '],
  [short('kp(?:\\.\\s*|\\s+|(?=\\d))'), 'Khu phố '],
];

/** A unit written with no comma before it. */
const NO_COMMA =
  /(?<=[\p{L}\p{N}.])(?<!(?<!\p{L})(?:đường|chợ))\s+(?=(?:quận|phường|huyện|thị xã|thị trấn|thành phố|khu phố)(?!\p{L}))/giu;

/** Today's 34 provinces and cities, each with the names merged into it on 12 June 2025 (and two other spellings). */
const PROVINCES: Readonly<Record<string, readonly string[]>> = {
  'Hà Nội': [],
  Huế: ['Thừa Thiên Huế'],
  'Lai Châu': [],
  'Điện Biên': [],
  'Sơn La': [],
  'Lạng Sơn': [],
  'Quảng Ninh': [],
  'Thanh Hóa': [],
  'Nghệ An': [],
  'Hà Tĩnh': [],
  'Cao Bằng': [],
  'Tuyên Quang': ['Hà Giang'],
  'Lào Cai': ['Yên Bái'],
  'Thái Nguyên': ['Bắc Kạn'],
  'Phú Thọ': ['Vĩnh Phúc', 'Hòa Bình'],
  'Bắc Ninh': ['Bắc Giang'],
  'Hưng Yên': ['Thái Bình'],
  'Hải Phòng': ['Hải Dương'],
  'Ninh Bình': ['Hà Nam', 'Nam Định'],
  'Quảng Trị': ['Quảng Bình'],
  'Đà Nẵng': ['Quảng Nam'],
  'Quảng Ngãi': ['Kon Tum'],
  'Gia Lai': ['Bình Định'],
  'Khánh Hòa': ['Ninh Thuận'],
  'Lâm Đồng': ['Đắk Nông', 'Bình Thuận'],
  'Đắk Lắk': ['Phú Yên'],
  'Thành phố Hồ Chí Minh': ['Hồ Chí Minh', 'Bà Rịa - Vũng Tàu', 'Bình Dương'],
  'Đồng Nai': ['Bình Phước'],
  'Tây Ninh': ['Long An'],
  'Cần Thơ': ['Sóc Trăng', 'Hậu Giang'],
  'Vĩnh Long': ['Bến Tre', 'Trà Vinh'],
  'Đồng Tháp': ['Tiền Giang'],
  'Cà Mau': ['Bạc Liêu'],
  'An Giang': ['Kiên Giang'],
};
/** The cities that are a province of their own, so that "Thành phố" before one names the province and nothing below it. */
const CITIES = ['Hà Nội', 'Huế', 'Hải Phòng', 'Đà Nẵng', 'Hồ Chí Minh', 'Cần Thơ'];

/** A name as it is compared: letter case, the two places of a tone mark and a dash's spaces aside. */
const plain = (name: string) =>
  name
    .toLowerCase()
    .replace(/oà/g, 'òa')
    .replace(/oá/g, 'óa')
    .replace(/\s*-\s*|\s+/g, ' ')
    .trim();

const TODAY = new Map(
  Object.entries(PROVINCES).flatMap(([today, merged]) =>
    [today, ...merged].map((name) => [plain(name.replace(/^Thành phố /, '')), today] as const),
  ),
);
const CITY_NAMES = new Set(CITIES.map(plain));

const bare = (part: string) => part.replace(/^(?:tỉnh|thành phố)\s+/iu, '');
/** Today's province of a part that is a province's name and nothing else. */
const provinceOf = (part: string) => TODAY.get(plain(bare(part)));

const UNIT = /^(?:phường|xã|quận|huyện|thị xã|thị trấn|thành phố)(?!\p{L})/iu;
/** The units today's map no longer finds by name, or that are too small to stand for an area. */
const NO_AREA = /^(?:phường\s*\d|khu phố|tổ|ấp|thôn)(?!\p{L})|^\d/iu;
/** The units whose name is not asked as a city's would be. */
const BELOW_CITY = /^(?:phường|xã|quận|huyện|thị trấn|khu phố|tổ|ấp|thôn)(?!\p{L})/iu;

/** A last part that holds a unit and then a province with no comma between, as two parts. */
function splitProvince(part: string): readonly string[] {
  if (!UNIT.test(part) || provinceOf(part)) return [part];
  const words = part.split(' ');
  for (let from = 2; from < words.length; from += 1) {
    const tail = words.slice(from).join(' ');
    const head = words
      .slice(0, from)
      .join(' ')
      .replace(/\s+(?:tỉnh|thành phố)$/iu, '');
    if (TODAY.has(plain(tail)) && head.replace(UNIT, '').trim() !== '') return [head, tail];
  }
  return [part];
}

/** A phone typed beside the address. */
const PHONE = /(?<!\d)(?:\+84|0)(?:[\s.-]?\d){8,10}(?!\d)/g;
/** A part that is no part of an address: the country, a postcode, a way to reach somebody. */
const NOT_ADDRESS =
  /^(?:việt nam|vietnam|vn|\d{5,6})$|^(?:sđt|sdt|đt|dt|tel|zalo|điện thoại)(?!\p{L})/iu;

/** The parts of an address as it is asked, the short forms written out. */
function partsOf(address: string): string[] {
  const clean = address
    .normalize('NFC')
    .replace(/\([^)]*\)?/g, ' ')
    .replace(PHONE, ' ')
    .replace(/\s+/g, ' ');
  const parts = SHORT.reduce((text, [form, words]) => text.replace(form, words), clean)
    .replace(NO_COMMA, ', ')
    .split(',')
    .map((part) => part.replace(/^[\s;:.–-]+|[\s;:.–-]+$/g, ''))
    .filter((part) => part !== '' && !NOT_ADDRESS.test(part));
  // "327A, Hà Huy Giáp": the number and its street are one part
  const alone = parts.findIndex((part) => /^(?:số\s*)?\d+[a-z]?(?:\/\d+[a-z]?)*$/iu.test(part));
  if (alone >= 0 && alone + 1 < parts.length)
    parts.splice(alone, 2, `${parts[alone]} ${parts[alone + 1]}`);
  return parts;
}

/** Where the street is: the first part that begins with a number, else the first that is a street's name. */
function streetAt(parts: readonly string[]) {
  const numbered = parts.findIndex((part) =>
    /^(?:(?:số|hẻm|ngõ|ngách|kiệt|lô)\s*)?[a-z]?\d/iu.test(part),
  );
  if (numbered >= 0) return numbered;
  const named = parts.findIndex((part) =>
    /^(?:đường|quốc lộ|tỉnh lộ|đại lộ|hẻm|ngõ)(?!\p{L})/iu.test(part),
  );
  return Math.max(named, 0);
}

/** What is asked for one address. */
export type Asked = {
  /** The house number typed, none where the street part names none. */
  number: string | undefined;
  /** The street part and today's province. */
  street: string;
  /** The ward or district as written and the province, none where the address names neither. */
  area: string | undefined;
  /** The address from its street part on, the short forms written out. */
  whole: string;
};

/** The questions of an address, none where it holds nothing to ask. */
export function addressAsked(address: string): Asked | undefined {
  const parts = partsOf(address);
  const from = streetAt(parts);
  const [written, ...after] = parts.slice(from);
  if (written === undefined) return undefined;
  const street = written.replace(/^số\s*(?=\d)/iu, '');
  const number = /^([a-z]?\d+[a-z]?(?:[/-][a-z]?\d+[a-z]?)*)(?=\s|$)/iu.exec(street)?.[1];
  const end = after.at(-1);
  const rest = end === undefined ? [] : [...after.slice(0, -1), ...splitProvince(end)];
  const last = rest.at(-1);
  const province = last === undefined ? undefined : provinceOf(last);
  // "Thành phố Bến Tre" is a town of its province and stays as an area of it
  if (province && !(/^thành phố /iu.test(last!) && !CITY_NAMES.has(plain(bare(last!))))) rest.pop();
  const near =
    province ??
    (last === undefined || BELOW_CITY.test(last)
      ? undefined
      : last.replace(/^(?:thành phố|thị xã)\s+/iu, ''));
  const area = rest.find((part) => !NO_AREA.test(part));
  const joined = (...words: (string | undefined)[]) => words.filter(Boolean).join(', ');
  return {
    number,
    street: joined(street, near),
    area: area === undefined ? undefined : joined(area, province),
    whole: joined(street, ...after),
  };
}
