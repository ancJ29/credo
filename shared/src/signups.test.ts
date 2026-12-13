import { describe, expect, it } from 'vitest';
import { clientCodeSchema, recordKeys } from './records';
import {
  CODE_TRIES,
  codeCandidates,
  codeFromName,
  parseSignUpKeyFragment,
  SIGN_UP_KEY_DAYS,
  SIGN_UP_WAITING,
  SIGN_UPS_WAITING_MAX,
  signUpApprovedReplySchema,
  signUpKeyFragment,
  signUpKeyRequestSchema,
  signUpListReplySchema,
  signUpReplySchema,
  signUpRequestSchema,
  signUpRoutes,
  storedSignUpKeySchema,
  storedSignUpSchema,
  waitingSignUpSchema,
} from './signups';

const HASH = 'ab'.repeat(32);
const OK = {
  name: 'Gạch Men Phú Quý',
  contactName: 'Nguyễn Văn An',
  contactPhone: '+84 901 234 567',
  password: 'Correct-horse-9!',
  keyHash: HASH,
};

describe('a company’s sign-up on the wire', () => {
  it('takes the company’s name, her own name, the phone, the password and the key’s hash, and an address only where she chose one', () => {
    expect(signUpRequestSchema.parse(OK)).toEqual(OK);
    expect(signUpRequestSchema.parse({ ...OK, code: 'phu-quy' })).toEqual({
      ...OK,
      code: 'phu-quy',
    });
    expect(signUpRequestSchema.safeParse({ ...OK, box: 'home' }).success).toBe(false);
    for (const field of Object.keys(OK)) {
      const { [field as keyof typeof OK]: _left, ...rest } = OK;
      expect(signUpRequestSchema.safeParse(rest).success, field).toBe(false);
    }
  });

  it('bounds each field: the code by the company code’s rule, the name 1 to 200, the phone a real one, the password by the app’s rule, the hash 64 hex digits', () => {
    const bad = (change: object) => signUpRequestSchema.safeParse({ ...OK, ...change }).success;
    expect(bad({ code: 'Phu Quy' })).toBe(false);
    expect(bad({ code: 'a' })).toBe(false);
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
    expect(bad({ password: 'weak' })).toBe(false);
    expect(bad({ password: 'no-digit-Here!' })).toBe(false);
    expect(bad({ password: null })).toBe(false);
    expect(bad({ keyHash: HASH.slice(1) })).toBe(false);
    expect(bad({ keyHash: HASH.toUpperCase() })).toBe(false);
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

  it('the record keeps the password as its hash alone, and the list and the answers carry none', () => {
    const stored = {
      name: OK.name,
      contactName: OK.contactName,
      contactPhone: '0901234567',
      passwordHash: 'scrypt$aa$bb',
      keyHash: HASH,
      sentAt: 1,
    };
    expect(storedSignUpSchema.parse(stored)).toEqual(stored);
    expect(storedSignUpSchema.safeParse({ ...stored, password: OK.password }).success).toBe(false);
    expect(storedSignUpSchema.safeParse({ ...stored, id: 'x' }).success).toBe(false);
    const { passwordHash: _hash, keyHash: _key, ...shown } = stored;
    const item = { code: 'phu-quy', ...shown };
    expect(waitingSignUpSchema.parse(item)).toEqual(item);
    expect(waitingSignUpSchema.safeParse({ ...item, passwordHash: 'x' }).success).toBe(false);
    expect(waitingSignUpSchema.safeParse({ ...item, keyHash: HASH }).success).toBe(false);
    expect(signUpListReplySchema.parse({ signUps: [item] })).toEqual({ signUps: [item] });
    expect(signUpListReplySchema.safeParse({ signUps: [{ ...item, password: 'x' }] }).success).toBe(
      false,
    );
    expect(signUpReplySchema.parse({ code: 'phu-quy' })).toEqual({ code: 'phu-quy' });
    expect(signUpReplySchema.safeParse({ code: 'phu-quy', password: 'x' }).success).toBe(false);
    expect(signUpApprovedReplySchema.parse({ link: '/login?client-code=phu-quy' })).toEqual({
      link: '/login?client-code=phu-quy',
    });
  });

  it('a request with no key’s hash, as the data set’s, parses and is listed with its owner’s name; one with no owner’s name does not', () => {
    const bare = {
      name: OK.name,
      contactName: 'Nguyễn Văn An',
      contactPhone: '0901 234 567',
      passwordHash: 'scrypt$aa$bb',
      sentAt: 1,
    };
    expect(storedSignUpSchema.parse(bare)).toEqual(bare);
    const { passwordHash: _hash, ...shown } = bare;
    expect(waitingSignUpSchema.parse({ code: 'phu-quy', ...shown }).contactName).toBe(
      'Nguyễn Văn An',
    );
    const { contactName: _name, ...nameless } = bare;
    expect(storedSignUpSchema.safeParse(nameless).success).toBe(false);
  });

  it('the key a company holds is a hash, a time and the root’s generation, and trades a secret of 16 to 128 safe characters', () => {
    const key = { hash: HASH, expiresAt: 5, generation: '' };
    expect(storedSignUpKeySchema.parse(key)).toEqual(key);
    expect(storedSignUpKeySchema.safeParse({ ...key, secret: 'x'.repeat(40) }).success).toBe(false);
    expect(storedSignUpKeySchema.safeParse({ ...key, hash: 'abc' }).success).toBe(false);
    expect(SIGN_UP_KEY_DAYS).toBe(7);
    const secret = 'A'.repeat(43);
    expect(signUpKeyRequestSchema.parse({ secret })).toEqual({ secret });
    expect(signUpKeyRequestSchema.safeParse({ secret: 'short' }).success).toBe(false);
    expect(signUpKeyRequestSchema.safeParse({ secret: `${secret}!` }).success).toBe(false);
    expect(signUpKeyRequestSchema.safeParse({ secret, extra: 1 }).success).toBe(false);
  });

  it('the secret travels in the part of a link after #, read back only where it is one', () => {
    const secret = 'abcdefghijklmnop_-ABCDEFGHIJKLMNOPQRSTUVWXYZ0';
    expect(signUpKeyFragment(secret)).toBe(`#key=${secret}`);
    expect(parseSignUpKeyFragment(signUpKeyFragment(secret))).toBe(secret);
    for (const hash of ['', '#', '#key=', '#key=short', '#other=' + secret, `#key=${secret}&x=1`]) {
      expect(parseSignUpKeyFragment(hash), hash).toBeNull();
    }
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
    expect(recordKeys.tenant('t1').signUpKey).toBe('tenant.t1.sign-up-key');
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
