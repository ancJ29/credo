import { describe, expect, it } from 'vitest';
import {
  ALL_SHOWN,
  changesHiddenGroup,
  CREDO_COLOUR,
  GROUP_FIELDS,
  isHexColour,
  languagesAreValid,
  logoIsValid,
  MAX_DESCRIPTION,
  MAX_FORMATTED_NAME,
  MAX_LOGO_BYTES,
  MAX_REASON,
  MAX_REASONS,
  PICTURE_KINDS,
  pictureKindSchema,
  pricesOn,
  quantityPicksOf,
  reasonsOf,
  reconcileOn,
  SETTING_GROUP,
  SETTINGS,
  settingsShownOf,
  settingsShownSchema,
  SHOWN_GROUPS,
  slipOn,
  speaksToType,
  speaksMessage,
  saysGoods,
  changesDriver,
  owesLate,
  repacksOnCorrect,
  keepsUsualPlaces,
  marksChanged,
  placesFromPhoto,
  deliversTomorrow,
  offersOrderAgain,
  walksInUnnamed,
  keepsMemos,
  ordersByMessage,
  STARTING_SETTINGS,
  STARTING_SHOWN,
  startingConfig,
  stockOn,
  storedPictureSchema,
  tenantConfigSchema,
  photoYearsOf,
  PHOTO_YEARS,
} from './config';
import { QUANTITY_MAX } from './numberText';
import { storedOf } from './stored';

describe('isHexColour', () => {
  it('accepts #rrggbb in either case and nothing else', () => {
    expect(isHexColour('#2f7d6D')).toBe(true);
    expect(isHexColour('#2f7d6')).toBe(false);
    expect(isHexColour('2f7d6d')).toBe(false);
    expect(isHexColour('#2f7d6dff')).toBe(false);
  });
});

describe('languagesAreValid', () => {
  it('holds one language or both, each once, with the default among them', () => {
    expect(languagesAreValid({ languages: ['vi'], defaultLanguage: 'vi' })).toBe(true);
    expect(languagesAreValid({ languages: ['vi', 'en'], defaultLanguage: 'en' })).toBe(true);
  });

  it('refuses none, a repeat, or a default that is not offered', () => {
    expect(languagesAreValid({ languages: [], defaultLanguage: 'vi' })).toBe(false);
    expect(languagesAreValid({ languages: ['vi', 'vi'], defaultLanguage: 'vi' })).toBe(false);
    expect(languagesAreValid({ languages: ['vi'], defaultLanguage: 'en' })).toBe(false);
  });
});

const imageOf = (bytes: number, type = 'png') => {
  // A base64 payload of exactly `bytes` decoded bytes: groups of 3 bytes are 4 characters.
  const full = 'A'.repeat(Math.floor(bytes / 3) * 4);
  const rest = bytes % 3;
  return `data:image/${type};base64,${full}${rest === 0 ? '' : rest === 1 ? 'AA==' : 'AAA='}`;
};

describe('A logo is an image of at most 200 KB; anything else is refused', () => {
  it('accepts an image of exactly 200 KB, any image type, with its padding counted', () => {
    expect(logoIsValid(imageOf(MAX_LOGO_BYTES))).toBe(true);
    expect(logoIsValid(imageOf(MAX_LOGO_BYTES - 1, 'svg+xml'))).toBe(true);
    expect(logoIsValid(imageOf(MAX_LOGO_BYTES - 2, 'webp'))).toBe(true);
  });

  it('refuses an image one byte over 200 KB', () => {
    expect(logoIsValid(imageOf(MAX_LOGO_BYTES + 1))).toBe(false);
    expect(logoIsValid(imageOf(MAX_LOGO_BYTES + 2))).toBe(false);
    expect(logoIsValid(imageOf(MAX_LOGO_BYTES + 3))).toBe(false);
  });

  it('refuses what is not a base64 image data URL', () => {
    expect(logoIsValid('https://example.com/logo.png')).toBe(false);
    expect(logoIsValid('data:text/html;base64,AAAA')).toBe(false);
    expect(logoIsValid('data:image/png;base64,')).toBe(false);
    expect(logoIsValid('data:image/png;base64,AAA')).toBe(false);
    expect(logoIsValid('data:image/png;utf8,<svg/>')).toBe(false);
  });
});

describe('the mark letters of a config', () => {
  const base = {
    name: 'Công ty A',
    colour: '#2f7d6d',
    languages: ['vi'],
    defaultLanguage: 'vi',
  };

  it('are optional, one or two drawn capitals or digits, and belong to Branding', () => {
    expect('markLetters' in tenantConfigSchema.parse(base)).toBe(false);
    expect(tenantConfigSchema.parse({ ...base, markLetters: 'TH' }).markLetters).toBe('TH');
    for (const bad of ['th', 'ABC', '']) {
      const refused = tenantConfigSchema.safeParse({ ...base, markLetters: bad });
      expect(refused.success).toBe(false);
      expect(refused.error?.issues[0].path).toEqual(['markLetters']);
    }
    expect(SETTING_GROUP.markLetters).toBe('branding');
  });
});

describe('A config that does not parse is refused on save and stops the boot', () => {
  const good = {
    name: 'Công ty A',
    colour: '#2f7d6d',
    languages: ['vi', 'en'],
    defaultLanguage: 'vi',
  };

  const off = { whiteHeader: false, whiteMenu: false, menuIcons: false };
  const empty = { formattedName: '', description: '' };

  it('parses a whole config and trims the name', () => {
    expect(tenantConfigSchema.parse({ ...good, ...off, name: '  Công ty A ' })).toEqual({
      ...good,
      ...off,
      ...empty,
    });
  });

  it('reads a record stored before the frame switches with all three off', () => {
    expect(tenantConfigSchema.parse(good)).toEqual({ ...good, ...off, menuIcons: true, ...empty });
  });

  it('keeps the formatted name as typed and the description trimmed', () => {
    const typed = '  <b>Công</b><br> ty  ';
    const parsed = tenantConfigSchema.parse({
      ...good,
      formattedName: typed,
      description: '  Vật liệu  ',
    });
    expect(parsed.formattedName).toBe(typed);
    expect(parsed.description).toBe('Vật liệu');
  });

  it('reads a record stored before both existed as both empty', () => {
    const parsed = tenantConfigSchema.parse(good);
    expect([parsed.formattedName, parsed.description]).toEqual(['', '']);
  });

  it('refuses a formatted name past 1,000 characters and a description past 200, and keeps the bounds', () => {
    expect([MAX_FORMATTED_NAME, MAX_DESCRIPTION]).toEqual([1000, 200]);
    const long = (length: number) => 'a'.repeat(length);
    expect(
      tenantConfigSchema.safeParse({ ...good, formattedName: long(1000), description: long(200) })
        .success,
    ).toBe(true);
    expect(tenantConfigSchema.safeParse({ ...good, formattedName: long(1001) }).success).toBe(
      false,
    );
    expect(tenantConfigSchema.safeParse({ ...good, description: long(201) }).success).toBe(false);
    // the bound is on the trimmed description: spaces round it do not count
    expect(tenantConfigSchema.safeParse({ ...good, description: ` ${long(200)} ` }).success).toBe(
      true,
    );
  });

  it('refuses a blank name, a bad colour, a bad language set and a stray key', () => {
    for (const bad of [
      { ...good, name: '   ' },
      { ...good, colour: 'green' },
      { ...good, languages: [] },
      { ...good, languages: ['vi'], defaultLanguage: 'en' },
      { ...good, languages: ['fr'] },
      { ...good, extra: 1 },
      { ...good, logo: null },
      { ...good, logo: 'https://example.com/x.png' },
    ]) {
      expect(tenantConfigSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe('the company’s pictures', () => {
  it('names four kinds, and stores an image data URL within the bound alone', () => {
    expect(PICTURE_KINDS).toEqual(['logo', 'logo-on-colour', 'tab-icon', 'app-icon']);
    expect(pictureKindSchema.safeParse('logo').success).toBe(true);
    expect(pictureKindSchema.safeParse('banner').success).toBe(false);
    expect(
      storedPictureSchema.safeParse({ picture: 'data:image/png;base64,iVBORw0KGgo=' }).success,
    ).toBe(true);
    expect(storedPictureSchema.safeParse({ picture: 'nope' }).success).toBe(false);
    expect(storedPictureSchema.safeParse({ picture: null }).success).toBe(false);
  });
});

describe('The groups of its Settings a company is shown', () => {
  const eleven = [
    'branding',
    'languages',
    'staff',
    'customers',
    'orders',
    'deliveries',
    'reconcile',
    'products',
    'prices',
    'stock',
    'flow',
  ];

  it('name the eleven sections, and all are shown where none were saved', () => {
    expect([...SHOWN_GROUPS]).toEqual(eleven);
    expect(Object.keys(ALL_SHOWN)).toEqual(eleven);
    expect(Object.values(ALL_SHOWN).every(Boolean)).toBe(true);
    expect(settingsShownOf()).toEqual(ALL_SHOWN);
    expect(settingsShownOf(null)).toEqual(ALL_SHOWN);
    const some = { ...STARTING_SHOWN, languages: true };
    expect(settingsShownOf(some)).toEqual(some);
  });

  it('start a new company with Branding alone', () => {
    expect(Object.keys(STARTING_SHOWN)).toEqual(eleven);
    expect(Object.entries(STARTING_SHOWN).filter(([, on]) => on)).toEqual([['branding', true]]);
  });

  it('read a section no tick names as closed, and refuse a key that is none', () => {
    const shown = { ...STARTING_SHOWN, languages: true, staff: true };
    expect(settingsShownSchema.parse(shown)).toEqual(shown);
    expect(settingsShownSchema.safeParse({ ...shown, pictures: true }).success).toBe(false);
    const before = { branding: false, languages: true, staff: false };
    const after = { ...STARTING_SHOWN, ...before };
    expect(settingsShownSchema.parse(before)).toEqual(after);
    expect(storedOf(settingsShownSchema).parse(before)).toEqual(after);
    expect(settingsShownSchema.parse({})).toEqual(
      Object.fromEntries(eleven.map((group) => [group, false])),
    );
  });
});

describe('the shop’s place', () => {
  const base = { name: 'Hoa Sen', colour: '#3e618c', languages: ['vi'], defaultLanguage: 'vi' };
  const shopPlace = { address: '12 Nguyễn Trãi', lat: 10.86, lng: 106.63 };

  it('is an address with its point, both whole', () => {
    expect(tenantConfigSchema.parse({ ...base, shopPlace }).shopPlace).toEqual(shopPlace);
    for (const bad of [
      { address: 'A', lat: 1 },
      { address: '', lat: 1, lng: 1 },
      { lat: 1, lng: 1 },
      { ...shopPlace, lat: 91 },
    ]) {
      expect(tenantConfigSchema.safeParse({ ...base, shopPlace: bad }).success).toBe(false);
    }
  });

  it('is no key of a company that set none', () => {
    expect(Object.keys(tenantConfigSchema.parse(base))).not.toContain('shopPlace');
    expect(Object.keys(startingConfig('Hoa Sen'))).not.toContain('shopPlace');
  });
});

describe('the rules of an order', () => {
  const base = startingConfig('Hoa Sen');

  it.each([
    ['owedLate', owesLate],
    ['repackOnCorrect', repacksOnCorrect],
    ['usualPlaces', keepsUsualPlaces],
    ['orderMemos', keepsMemos],
    ['deliverTomorrow', deliversTomorrow],
    ['orderAgain', offersOrderAgain],
    ['rowGoods', saysGoods],
    ['walkInNoName', walksInUnnamed],
    ['orderByMessage', ordersByMessage],
    ['changedMark', marksChanged],
  ] as const)('%s is off until the company ticks it, and an older record is read', (key, reads) => {
    expect(reads(tenantConfigSchema.parse({ ...base, [key]: true }))).toBe(true);
    expect(reads(tenantConfigSchema.parse({ ...base, [key]: false }))).toBe(false);
    expect(reads(tenantConfigSchema.parse(base))).toBe(false);
    expect(Object.keys(tenantConfigSchema.parse(base))).not.toContain(key);
    expect(Object.keys(startingConfig('Hoa Sen'))).not.toContain(key);
    expect(tenantConfigSchema.safeParse({ ...base, [key]: 'yes' }).success).toBe(false);
  });
});

describe('a place from a delivery photo', () => {
  const base = startingConfig('Hoa Sen');
  const shopPlace = { address: '1 Lê Lợi', lat: 10.77, lng: 106.7 };

  it('is on only where the company ticked it and set the shop’s place, and is no key of a company that did not', () => {
    const reads = (over: object) => placesFromPhoto(tenantConfigSchema.parse({ ...base, ...over }));
    expect(reads({ placeFromPhoto: true, shopPlace })).toBe(true);
    expect(reads({ placeFromPhoto: true })).toBe(false);
    expect(reads({ placeFromPhoto: false, shopPlace })).toBe(false);
    expect(reads({ shopPlace })).toBe(false);
    expect(Object.keys(startingConfig('Hoa Sen'))).not.toContain('placeFromPhoto');
    expect(tenantConfigSchema.safeParse({ ...base, placeFromPhoto: 'yes' }).success).toBe(false);
  });
});

describe('the change of a note’s driver', () => {
  const base = startingConfig('Hoa Sen');

  it('is off until the company ticks it, and an older record is read', () => {
    expect(changesDriver(tenantConfigSchema.parse({ ...base, changeDriver: true }))).toBe(true);
    expect(changesDriver(tenantConfigSchema.parse({ ...base, changeDriver: false }))).toBe(false);
    expect(changesDriver(tenantConfigSchema.parse(base))).toBe(false);
    expect(Object.keys(tenantConfigSchema.parse(base))).not.toContain('changeDriver');
    expect(Object.keys(startingConfig('Hoa Sen'))).not.toContain('changeDriver');
    expect(tenantConfigSchema.safeParse({ ...base, changeDriver: 'yes' }).success).toBe(false);
  });
});

describe('the paper slip', () => {
  const base = startingConfig('Hoa Sen');

  it('is off until the company ticks it, and keeps the phone of a tick taken off', () => {
    const read = (deliverySlip: unknown) => tenantConfigSchema.parse({ ...base, deliverySlip });
    expect(slipOn(read({ on: true }))).toBe(true);
    expect(slipOn(read({ on: false, phone: '0907500001' }))).toBe(false);
    expect(read({ on: false, phone: '0907500001' }).deliverySlip?.phone).toBe('0907500001');
    expect(slipOn(tenantConfigSchema.parse(base))).toBe(false);
    expect(Object.keys(tenantConfigSchema.parse(base))).not.toContain('deliverySlip');
    expect(Object.keys(startingConfig('Hoa Sen'))).not.toContain('deliverySlip');
  });

  it('refuses a wrong phone', () => {
    for (const phone of ['', '12345', '090750000123456']) {
      const config = { ...base, deliverySlip: { on: true, phone } };
      expect(tenantConfigSchema.safeParse(config).success, phone).toBe(false);
    }
  });
});

describe('speaking in place of typing', () => {
  const base = { name: 'Hoa Sen', colour: '#3e618c', languages: ['vi'], defaultLanguage: 'vi' };

  it('is on only where the company ticked it, and no key of one that never chose', () => {
    expect(speaksToType(tenantConfigSchema.parse({ ...base, speakToType: true }))).toBe(true);
    expect(speaksToType(tenantConfigSchema.parse({ ...base, speakToType: false }))).toBe(false);
    expect(speaksToType(tenantConfigSchema.parse(base))).toBe(false);
    expect(Object.keys(tenantConfigSchema.parse(base))).not.toContain('speakToType');
    expect(Object.keys(startingConfig('Hoa Sen'))).not.toContain('speakToType');
    expect(tenantConfigSchema.safeParse({ ...base, speakToType: 'yes' }).success).toBe(false);
  });
});

describe('speaking what the customer sent', () => {
  it('is on only where the company ticked it, and no key of one that never chose', () => {
    const base = startingConfig('Hoa Sen');
    expect(speaksMessage(tenantConfigSchema.parse({ ...base, speakMessage: true }))).toBe(true);
    expect(speaksMessage(tenantConfigSchema.parse({ ...base, speakMessage: false }))).toBe(false);
    expect(speaksMessage(tenantConfigSchema.parse({ ...base, speakToType: true }))).toBe(false);
    expect(Object.keys(tenantConfigSchema.parse(base))).not.toContain('speakMessage');
    expect(tenantConfigSchema.safeParse({ ...base, speakMessage: 'yes' }).success).toBe(false);
  });
});

describe('A save that changes a group the company is not shown', () => {
  const stored = tenantConfigSchema.parse({
    name: 'Hoa Sen',
    colour: '#3e618c',
    languages: ['en', 'vi'],
    defaultLanguage: 'vi',
  });
  const noBranding = { ...ALL_SHOWN, branding: false };
  const noLanguages = { ...ALL_SHOWN, languages: false };
  const noPrices = { ...ALL_SHOWN, prices: false };

  it('name the fields each group saves, one home', () => {
    expect(GROUP_FIELDS.branding).toContain('colour');
    expect(GROUP_FIELDS.languages).toEqual(['languages', 'defaultLanguage']);
    expect(GROUP_FIELDS.staff).toEqual([]);
    expect(GROUP_FIELDS.customers).toEqual([]);
    expect(GROUP_FIELDS.orders).toEqual([
      'cancelReasons',
      'quantityPicks',
      'owedLate',
      'repackOnCorrect',
      'usualPlaces',
      'orderMemos',
      'deliverTomorrow',
      'orderAgain',
      'walkInNoName',
      'orderByMessage',
      'speakMessage',
      'rowGoods',
      'customerTracking',
    ]);
    expect(GROUP_FIELDS.deliveries).toEqual([
      'failReasons',
      'photoYears',
      'shopPlace',
      'placeFromPhoto',
      'speakToType',
      'changeDriver',
      'changedMark',
      'deliverySlip',
    ]);
    expect(GROUP_FIELDS.products).toEqual([]);
    expect(GROUP_FIELDS.prices).toEqual(['prices']);
    expect(GROUP_FIELDS.stock).toEqual(['stock']);
    expect(GROUP_FIELDS.reconcile).toEqual(['reconcile']);
    expect(GROUP_FIELDS.flow).toEqual([]);
  });

  it('names a group for every setting the schema holds, and the groups hold those settings in the schema order', () => {
    expect(Object.keys(SETTING_GROUP).sort()).toEqual([...SETTINGS].sort());
    expect(SETTINGS).toEqual([
      'name',
      'colour',
      'whiteHeader',
      'whiteMenu',
      'menuIcons',
      'languages',
      'defaultLanguage',
      'formattedName',
      'description',
      'markLetters',
      'prices',
      'stock',
      'reconcile',
      'failReasons',
      'cancelReasons',
      'quantityPicks',
      'photoYears',
      'shopPlace',
      'placeFromPhoto',
      'speakToType',
      'changeDriver',
      'owedLate',
      'repackOnCorrect',
      'usualPlaces',
      'orderMemos',
      'deliverTomorrow',
      'orderAgain',
      'walkInNoName',
      'orderByMessage',
      'speakMessage',
      'rowGoods',
      'changedMark',
      'deliverySlip',
      'customerTracking',
    ]);
    const grouped = SETTINGS.filter((field) => SETTING_GROUP[field] !== null);
    expect(
      [
        ...GROUP_FIELDS.branding,
        ...GROUP_FIELDS.languages,
        ...GROUP_FIELDS.staff,
        ...GROUP_FIELDS.customers,
        ...GROUP_FIELDS.orders,
        ...GROUP_FIELDS.deliveries,
        ...GROUP_FIELDS.products,
        ...GROUP_FIELDS.prices,
        ...GROUP_FIELDS.stock,
        ...GROUP_FIELDS.reconcile,
        ...GROUP_FIELDS.flow,
      ].sort(),
    ).toEqual([...grouped].sort());
  });

  it('pass a field changed in a group shown, and a hidden group sent as stored', () => {
    expect(changesHiddenGroup(ALL_SHOWN, stored, { ...stored, name: 'Other' })).toBe(false);
    expect(
      changesHiddenGroup(noBranding, stored, {
        ...stored,
        languages: ['en'],
        defaultLanguage: 'en',
      }),
    ).toBe(false);
  });

  it('refuse a field changed in a hidden group, a list included', () => {
    expect(changesHiddenGroup(noBranding, stored, { ...stored, colour: '#112233' })).toBe(true);
    expect(changesHiddenGroup(noBranding, stored, { ...stored, markLetters: 'TH' })).toBe(true);
    expect(changesHiddenGroup(noLanguages, stored, { ...stored, languages: ['vi'] })).toBe(true);
    expect(changesHiddenGroup(noLanguages, stored, { ...stored, defaultLanguage: 'en' })).toBe(
      true,
    );
  });

  it('refuse the prices changed while Giá bán is closed, and pass them as stored', () => {
    expect(changesHiddenGroup(noPrices, stored, { ...stored, prices: false })).toBe(true);
    expect(changesHiddenGroup(noPrices, stored, { ...stored })).toBe(false);
    expect(changesHiddenGroup(noPrices, stored, { ...stored, name: 'Other' })).toBe(false);
  });
});

describe('stock', () => {
  const base = startingConfig('Acme');
  const noStock = { ...ALL_SHOWN, stock: false };
  const stored = { ...base, stock: true };

  it('reads the switch as on until the company chose off: absent is on', () => {
    expect(base).not.toHaveProperty('stock');
    expect(stockOn(base)).toBe(true);
    expect(stockOn({ ...base, stock: true })).toBe(true);
    expect(stockOn({ ...base, stock: false })).toBe(false);
    expect(tenantConfigSchema.safeParse({ ...base, stock: false }).data?.stock).toBe(false);
    expect(tenantConfigSchema.safeParse({ ...base, stock: 'no' }).success).toBe(false);
  });

  it('is written off for a company made from now on, and nothing else with it', () => {
    expect(STARTING_SETTINGS.stock).toBe(false);
    expect(startingConfig('Acme', STARTING_SETTINGS)).toEqual({
      ...base,
      stock: false,
      reconcile: false,
    });
    expect(STARTING_SHOWN.stock).toBe(false);
  });

  it('refuses the switch changed while Tồn kho is closed, and passes it as stored', () => {
    expect(changesHiddenGroup(noStock, stored, { ...stored, stock: false })).toBe(true);
    expect(changesHiddenGroup(noStock, stored, { ...stored })).toBe(false);
    expect(changesHiddenGroup(noStock, stored, { ...stored, prices: false })).toBe(false);
  });
});

describe('reconcile', () => {
  const base = startingConfig('Acme');
  const noReconcile = { ...ALL_SHOWN, reconcile: false };
  const stored = { ...base, reconcile: true };

  it('reconcile-toggle#3: reads the switch as on until the company chose off: absent is on', () => {
    expect(base).not.toHaveProperty('reconcile');
    expect(reconcileOn(base)).toBe(true);
    expect(reconcileOn({ ...base, reconcile: true })).toBe(true);
    expect(reconcileOn({ ...base, reconcile: false })).toBe(false);
    expect(tenantConfigSchema.safeParse({ ...base, reconcile: false }).data?.reconcile).toBe(false);
    expect(tenantConfigSchema.safeParse({ ...base, reconcile: 'no' }).success).toBe(false);
    // a company made from now on starts with it off, and nothing else beyond stock's
    expect(STARTING_SETTINGS).toEqual({ stock: false, reconcile: false });
    expect(reconcileOn(startingConfig('Acme', STARTING_SETTINGS))).toBe(false);
    expect(STARTING_SHOWN.reconcile).toBe(false);
    expect(ALL_SHOWN.reconcile).toBe(true);
  });

  it('refuses the switch changed while Đối soát is closed, and passes it as stored', () => {
    expect(changesHiddenGroup(noReconcile, stored, { ...stored, reconcile: false })).toBe(true);
    expect(changesHiddenGroup(noReconcile, stored, { ...stored })).toBe(false);
    expect(changesHiddenGroup(noReconcile, stored, { ...stored, prices: false })).toBe(false);
  });
});

describe('startingConfig', () => {
  it('is a new company: its name, credo’s colour, no logo, Vietnamese alone, and what is laid over it', () => {
    expect(startingConfig('Acme')).toEqual({
      name: 'Acme',
      colour: CREDO_COLOUR,
      whiteHeader: false,
      whiteMenu: false,
      menuIcons: true,
      languages: ['vi'],
      defaultLanguage: 'vi',
      formattedName: '',
      description: '',
    });
    expect(startingConfig('Acme', { colour: '#112233' }).colour).toBe('#112233');
    expect(tenantConfigSchema.safeParse(startingConfig('Acme')).success).toBe(true);
    // a new company has made no choice about prices yet
    expect(startingConfig('Acme')).not.toHaveProperty('prices');
  });

  it('reads the price switch as on until the company chose off: absent is on', () => {
    const base = startingConfig('Acme');
    expect(pricesOn(base)).toBe(true);
    expect(pricesOn({ ...base, prices: true })).toBe(true);
    expect(pricesOn({ ...base, prices: false })).toBe(false);
    expect(tenantConfigSchema.safeParse({ ...base, prices: false }).data?.prices).toBe(false);
    expect(tenantConfigSchema.safeParse({ ...base, prices: 'no' }).success).toBe(false);
  });
});

describe.each(['failReasons', 'cancelReasons'] as const)('the company’s own list, %s', (field) => {
  const taken = (reasons: string[]) =>
    tenantConfigSchema.safeParse({ ...startingConfig('Acme'), [field]: reasons });

  it('takes a list, each reason trimmed, at the most and the longest, and an empty one', () => {
    expect(taken([' Sai hàng ', 'Kẹt xe']).data?.[field]).toEqual(['Sai hàng', 'Kẹt xe']);
    const most = Array.from({ length: MAX_REASONS }, (_, at) => `Lý do ${at}`);
    expect(taken(most).success).toBe(true);
    expect(taken(['a'.repeat(MAX_REASON)]).success).toBe(true);
    expect(taken([]).success).toBe(true);
  });

  it('refuses two alike whatever the case, too many, one too long and an empty one', () => {
    expect(taken(['Kẹt xe', ' KẸT XE']).success).toBe(false);
    expect(taken(Array.from({ length: MAX_REASONS + 1 }, (_, at) => `Lý do ${at}`)).success).toBe(
      false,
    );
    expect(taken(['a'.repeat(MAX_REASON + 1)]).success).toBe(false);
    expect(taken(['  ']).success).toBe(false);
  });

  it('reads the standard ones while none is saved, and the company’s own list once saved, an empty one too', () => {
    expect(startingConfig('Acme')).not.toHaveProperty(field);
    expect(reasonsOf(undefined, ['Khách vắng'])).toEqual(['Khách vắng']);
    expect(reasonsOf(['Sai hàng'], ['Khách vắng'])).toEqual(['Sai hàng']);
    expect(reasonsOf([], ['Khách vắng'])).toEqual([]);
  });
});

describe('the company’s ready numbers of a quantity', () => {
  const base = startingConfig('Acme');
  const taken = (quantityPicks: unknown) =>
    tenantConfigSchema.safeParse({ ...base, quantityPicks });

  it('offers none by default, and a settings record stored before the setting is still read', () => {
    expect(base).not.toHaveProperty('quantityPicks');
    const read = tenantConfigSchema.parse(base);
    expect(Object.keys(read)).not.toContain('quantityPicks');
    expect(quantityPicksOf(read)).toEqual([]);
    expect(storedOf(tenantConfigSchema).parse(base)).not.toHaveProperty('quantityPicks');
  });

  it('reads them from the smallest, at most six, an empty list too', () => {
    expect(quantityPicksOf(taken([1000, 10, 100, 20, 50, QUANTITY_MAX]).data!)).toEqual([
      10,
      20,
      50,
      100,
      1000,
      QUANTITY_MAX,
    ]);
    expect(taken([]).success).toBe(true);
  });

  it('refuses a seventh, one twice, a part, one under 1 or above the most, and a word', () => {
    for (const bad of [[1, 2, 3, 4, 5, 6, 7], [10, 10], [2.5], [0], [QUANTITY_MAX + 1], ['10']])
      expect(taken(bad).success).toBe(false);
  });
});

describe('how long a company keeps its delivery and order photos', () => {
  const base = startingConfig('Acme');
  const taken = (photoYears: unknown) => tenantConfigSchema.safeParse({ ...base, photoYears });

  it('is for ever by default, and a settings record stored before the setting is still read', () => {
    expect(base).not.toHaveProperty('photoYears');
    expect(photoYearsOf(tenantConfigSchema.parse(base))).toBeUndefined();
    expect(storedOf(tenantConfigSchema).parse(base)).not.toHaveProperty('photoYears');
  });

  it('takes 1, 2, 3 or 5 whole years and nothing else, saved with Settings > Delivery notes', () => {
    for (const years of PHOTO_YEARS) expect(photoYearsOf(taken(years).data!)).toBe(years);
    expect(PHOTO_YEARS).toEqual([1, 2, 3, 5]);
    for (const bad of [0, 4, 0.5, 10, '1', null]) {
      expect(taken(bad).success, JSON.stringify(bad)).toBe(false);
    }
    expect(SETTING_GROUP.photoYears).toBe('deliveries');
  });
});
