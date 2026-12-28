import { describe, expect, it } from 'vitest';
import { clientCodeSchema, recordKeys } from './records';
import {
  CODE_TRIES,
  codeCandidates,
  codeFromName,
  codeTyped,
  freeCode,
  SIGN_UP_WAITING,
  SIGN_UPS_WAITING_MAX,
  signUpApprovedReplySchema,
  signUpListReplySchema,
  signUpReplySchema,
  signUpRequestSchema,
  signUpRoutes,
  storedSignUpSchema,
  waitingSignUpSchema,
  typedNameSchema,
  typedPhoneSchema,
} from './signups';

const HASH = 'ab'.repeat(32);
const OK = {
  name: 'Gạch Men Phú Quý',
  contactName: 'Nguyễn Văn An',
  contactPhone: '+84 901 234 567',
};

describe('a company’s sign-up on the wire', () => {
  it('takes the company’s name, her own name and the phone, and no address, no password and no key', () => {
    expect(signUpRequestSchema.parse(OK)).toEqual(OK);
    expect(signUpRequestSchema.safeParse({ ...OK, code: 'phu-quy' }).success).toBe(false);
    expect(signUpRequestSchema.safeParse({ ...OK, password: 'Correct-horse-9!' }).success).toBe(
      false,
    );
    expect(signUpRequestSchema.safeParse({ ...OK, box: 'home' }).success).toBe(false);
    for (const field of Object.keys(OK)) {
      const { [field as keyof typeof OK]: _left, ...rest } = OK;
      expect(signUpRequestSchema.safeParse(rest).success, field).toBe(false);
    }
  });

  it('bounds each field: the name 1 to 200, the phone a real one', () => {
    const bad = (change: object) => signUpRequestSchema.safeParse({ ...OK, ...change }).success;
    expect(bad({ name: '   ' })).toBe(false);
    expect(bad({ name: 'x'.repeat(201) })).toBe(false);
    expect(bad({ name: 'x'.repeat(200) })).toBe(true);
    expect(bad({ contactName: '   ' })).toBe(false);
    expect(bad({ contactName: 'x'.repeat(201) })).toBe(false);
    expect(bad({ contactName: 'Hoa' })).toBe(true);
    expect(bad({ contactPhone: '' })).toBe(false);
    expect(bad({ contactPhone: '0'.repeat(21) })).toBe(false);
    expect(bad({ contactPhone: '0901' })).toBe(false);
    expect(bad({ contactPhone: '0901234567' })).toBe(true);
    expect(bad({ contactPhone: '84901234567' })).toBe(false);
    expect(bad({ contactPhone: '090-123' })).toBe(false);
    expect(bad({ contactPhone: '090 12a' })).toBe(false);
    expect(bad({ keyHash: HASH })).toBe(false);
  });

  it('trims the name and the phone', () => {
    const read = signUpRequestSchema.parse({
      ...OK,
      name: '  Phú Quý  ',
      contactName: ' An ',
      contactPhone: ' 0901234567 ',
    });
    expect([read.name, read.contactName, read.contactPhone]).toEqual([
      'Phú Quý',
      'An',
      '0901234567',
    ]);
  });

  it('the record keeps no password, an old record’s hash is read and dropped, and the list and the answers carry none', () => {
    const stored = {
      name: OK.name,
      contactName: OK.contactName,
      contactPhone: '0901234567',
      sentAt: 1,
    };
    expect(storedSignUpSchema.parse(stored)).toEqual(stored);
    expect(storedSignUpSchema.parse({ ...stored, passwordHash: 'scrypt$aa$bb' }).passwordHash).toBe(
      'scrypt$aa$bb',
    );
    expect(storedSignUpSchema.safeParse({ ...stored, password: 'Correct-horse-9!' }).success).toBe(
      false,
    );
    expect(storedSignUpSchema.safeParse({ ...stored, id: 'x' }).success).toBe(false);
    const shown = stored;
    const item = { code: 'phu-quy', ...shown };
    expect(waitingSignUpSchema.parse(item)).toEqual(item);
    expect(waitingSignUpSchema.safeParse({ ...item, passwordHash: 'x' }).success).toBe(false);
    expect(waitingSignUpSchema.safeParse({ ...item, keyHash: HASH }).success).toBe(false);
    expect(storedSignUpSchema.parse({ ...stored, keyHash: HASH }).keyHash).toBe(HASH);
    expect(signUpListReplySchema.parse({ signUps: [item] })).toEqual({ signUps: [item] });
    expect(signUpListReplySchema.safeParse({ signUps: [{ ...item, password: 'x' }] }).success).toBe(
      false,
    );
    expect(signUpReplySchema.parse({ code: 'phu-quy' })).toEqual({ code: 'phu-quy' });
    expect(signUpReplySchema.safeParse({ code: 'phu-quy', password: 'x' }).success).toBe(false);
    expect(signUpApprovedReplySchema.parse({ link: '/login?client-code=phu-quy' })).toEqual({
      link: '/login?client-code=phu-quy',
    });
    expect(
      signUpApprovedReplySchema.parse({
        link: '/login?client-code=phu-quy',
        password: 'k7@Qm4xT!p2W',
      }).password,
    ).toBe('k7@Qm4xT!p2W');
  });

  it('a request parses and is listed with its owner’s name; one with no owner’s name does not', () => {
    const bare = {
      name: OK.name,
      contactName: 'Nguyễn Văn An',
      contactPhone: '0901 234 567',
      sentAt: 1,
    };
    expect(storedSignUpSchema.parse(bare)).toEqual(bare);
    const shown = bare;
    expect(waitingSignUpSchema.parse({ code: 'phu-quy', ...shown }).contactName).toBe(
      'Nguyễn Văn An',
    );
    const { contactName: _name, ...nameless } = bare;
    expect(storedSignUpSchema.safeParse(nameless).success).toBe(false);
  });

  it('no more than 20 requests wait at once', () => {
    expect(SIGN_UPS_WAITING_MAX).toBe(20);
  });

  it('The routes are the public send, and the operator’s list, approval and refusal, by the code', () => {
    expect(signUpRoutes.send).toBe('/api/sign-up');
    expect(signUpRoutes.list).toBe('/api/operator/sign-ups');
    expect(signUpRoutes.one('phu-quy')).toBe('/api/operator/sign-ups/phu-quy');
    expect(signUpRoutes.approve('phu-quy')).toBe('/api/operator/sign-ups/phu-quy/approve');
    expect(SIGN_UP_WAITING).toBe('waiting');
  });

  it('a waiting request is one record beside the client index, under a prefix of its own', () => {
    expect(recordKeys.signUp('phu-quy')).toBe('sign-up.phu-quy');
    expect(recordKeys.signUp('phu-quy').startsWith(recordKeys.clientPrefix)).toBe(false);
    expect(recordKeys.signUp('phu-quy').startsWith(recordKeys.signUpPrefix)).toBe(true);
    expect(recordKeys.client('phu-quy').startsWith(recordKeys.signUpPrefix)).toBe(false);
  });
});

describe('the address a name proposes', () => {
  it.each([
    ['Vật liệu Hưng Thịnh', 'vat-lieu-hung-thinh'],
    ['Vật liệu Hoa Phát Đạt 1213-1405', 'vat-lieu-hoa-phat-dat-1213-1405'],
    ['Công ty TNHH Hưng Thịnh', 'hung-thinh'],
    ['CÔNG TY CỔ PHẦN Gạch Men Phú Quý', 'gach-men-phu-quy'],
    ['Công ty TNHH MTV CP Đại Phát', 'dai-phat'],
    ['Hộ kinh doanh Minh Anh', 'minh-anh'],
    ['DNTN Thành Công', 'thanh-cong'],
    ['Phú Quý Công ty', 'phu-quy-cong-ty'],
    ['  Bình   An!!  ', 'binh-an'],
  ])('%s is %s', (name, code) => {
    expect(codeFromName(name)).toBe(code);
    expect(clientCodeSchema.safeParse(code).success).toBe(true);
  });

  it('keeps a legal form where nothing else is left, and a name of digits and a form gets its letters back', () => {
    expect(codeFromName('Công ty TNHH')).toBe('cong-ty-tnhh');
    expect(codeFromName('Công ty 123')).toBe('cong-ty-123');
  });

  it('puts cty- before a name that starts with a digit or is too short', () => {
    expect(codeFromName('24h Giao Hàng')).toBe('cty-24h-giao-hang');
    expect(codeFromName('7 Màu')).toBe('cty-7-mau');
    expect(codeFromName('An')).toBe('cty-an');
    expect(codeFromName('ab')).toBe('cty-ab');
    expect(codeFromName('abc')).toBe('abc');
  });

  it('lets the front words leave past 32 characters, and cuts one word longer than that', () => {
    expect(codeFromName('Vật liệu xây dựng tổng hợp Hưng Thịnh Phát')).toBe(
      'dung-tong-hop-hung-thinh-phat',
    );
    expect(codeFromName('Vật liệu xây dựng tổng hợp Hưng Thịnh Phát')!.length).toBeLessThanOrEqual(
      32,
    );
    expect(codeFromName('x'.repeat(40))).toBe('x'.repeat(32));
    expect(codeFromName('7 ' + 'y'.repeat(40))).toBe('y'.repeat(32));
    expect(codeFromName('7 ' + 'y'.repeat(29))).toBe(`cty-${'y'.repeat(28)}`);
    const edge = codeFromName('aaaa bbbb cccc dddd eeee ffff gggg hhhh iiii');
    expect(edge!.length).toBeLessThanOrEqual(32);
    expect(edge!.endsWith('-')).toBe(false);
  });

  it('proposes nothing where the name holds no Latin letter', () => {
    for (const name of ['', '   ', '123', '!!!', '公司', '١٢٣'])
      expect(codeFromName(name), name).toBeNull();
  });

  it('tries the proposal, then -2 to -9, each shortened to fit 32', () => {
    const tried = codeCandidates('vat-lieu-hung-thinh');
    expect(tried).toHaveLength(CODE_TRIES);
    expect(tried.slice(0, 3)).toEqual([
      'vat-lieu-hung-thinh',
      'vat-lieu-hung-thinh-2',
      'vat-lieu-hung-thinh-3',
    ]);
    expect(tried.at(-1)).toBe('vat-lieu-hung-thinh-9');
    const full = 'vat-lieu-hoa-phat-dat-1213-14055';
    expect(full).toHaveLength(32);
    const shortened = codeCandidates(full);
    expect(shortened[1]).toBe('vat-lieu-hoa-phat-dat-1213-140-2');
    expect(shortened.every((one) => clientCodeSchema.safeParse(one).success)).toBe(true);
    expect(codeCandidates('abc-')[1]).toBe('abc-2');
  });
});

describe('what a company is added with', () => {
  it('folds every run of spaces in a typed name, then reads it as a name', () => {
    expect(typedNameSchema.parse('  Công ty   Minh \t Phát ')).toBe('Công ty Minh Phát');
    expect(typedNameSchema.safeParse('   ').success).toBe(false);
    expect(signUpRequestSchema.parse({ ...OK, name: 'Phú   Quý' }).name).toBe('Phú Quý');
  });

  it('takes a typed phone by the sign-up’s own rule', () => {
    expect(typedPhoneSchema.parse(' +84 901 234 567 ')).toBe('+84 901 234 567');
    for (const bad of ['', '0901', '0901-234-567', 'abc']) {
      expect(typedPhoneSchema.safeParse(bad).success, bad).toBe(false);
    }
  });

  it('turns what is typed into a code’s box into a code’s signs, keeping one hyphen at the end', () => {
    expect(codeTyped('  Đông Á  & Co. ')).toBe('dong-a-co-');
    expect(codeTyped('An--Nhiên')).toBe('an-nhien');
    expect(codeTyped('9x')).toBe('9x');
    expect(codeTyped('a'.repeat(40))).toHaveLength(32);
  });

  it('gives the first free address of a name, or none where all nine are held', () => {
    expect(freeCode('an-nhien', new Set())).toBe('an-nhien');
    expect(freeCode('an-nhien', new Set(['an-nhien', 'an-nhien-2']))).toBe('an-nhien-3');
    expect(freeCode('an-nhien', new Set(codeCandidates('an-nhien')))).toBeNull();
  });
});
