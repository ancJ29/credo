import { describe, expect, it } from 'vitest';
import { demoId } from './demo';
import { NO_SWITCHES } from './fields';
import { storedClientSchema } from './records';
import {
  addedNewestFirst,
  addOperatorReplySchema,
  addOperatorRequestSchema,
  clientDeleteRoute,
  confirmActSchema,
  confirmActOn,
  deleteClientReplySchema,
  deleteClientRequestSchema,
  deleteOperatorRequestSchema,
  operatorLinkReplySchema,
  operatorLinkRequestSchema,
  operatorRoutes,
  bffErrorSchema,
  type ClientListItem,
  clientAddress,
  signUpAddress,
  companyOwnAddress,
  clientLinkPath,
  clientListReplySchema,
  companyOfAddress,
  noPasskeysAt,
  conflictReplySchema,
  deliveryRoutes,
  configDocSchema,
  NO_PICTURES,
  copyPictureRequestSchema,
  pictureAddress,
  pictureOfAddress,
  savePictureRequestSchema,
  smallAddress,
  createClientReplySchema,
  createClientRequestSchema,
  ownerPhoneRequestSchema,
  ownerPhoneReplySchema,
  userViewSchema,
  errorReplySchema,
  joinLinkPath,
  joinOptionsReplySchema,
  joinOptionsRequestSchema,
  joinRequestSchema,
  joinTokenSchema,
  meReplySchema,
  newestFirst,
  operatorItemSchema,
  operatorListReplySchema,
  operatorMeReplySchema,
  OPERATOR_NAME_MAX,
  operatorNameSchema,
  operatorSessionReplySchema,
  optionsReplySchema,
  confirmOptionsRequestSchema,
  passkeyAddRequestSchema,
  passkeyRemoveRequestSchema,
  passkeyListReplySchema,
  passkeyRenameRequestSchema,
  NO_RENEW_QUERY,
  passkeyRoutes,
  passkeySignInRequestSchema,
  customerRoutes,
  productRoutes,
  employeeRoutes,
  ROUTES,
  rootPasswordReplySchema,
  rootPasswordRoute,
  clientSettingsRoute,
  clientPictureRoute,
  clientCustomerSetupRoute,
  clientProductSetupRoute,
  clientStaffSetupRoute,
  clientStaffSwitchesRoute,
  saveStaffSwitchesRequestSchema,
  staffSwitchesReplySchema,
  sameOperatorName,
  saveConfigRequestSchema,
  servicesReplySchema,
  sessionReplySchema,
  signInRequestSchema,
  tokenOfFragment,
  orderRoutes,
} from './wire';

const config = {
  name: 'A',
  colour: '#000000',
  languages: ['vi'],
  defaultLanguage: 'vi',
};
const user = { name: 'root', root: true };

const TAG = demoId(99);

describe('the wire contract', () => {
  it('names every route under /api', () => {
    expect(Object.values(ROUTES).every((path) => path.startsWith('/api/'))).toBe(true);
    expect(ROUTES.config).toBe('/api/config');
  });

  it('names who presses each step under the statuses and rules', () => {
    expect(ROUTES.flowPresses).toBe(`${ROUTES.flowSetup}/presses`);
  });

  it('names a customer’s route under the customers', () => {
    expect(customerRoutes.one('i')).toBe('/api/customers/i');
    expect(customerRoutes.link('i')).toBe('/api/customers/i/link');
    expect(ROUTES.track).toBe('/api/track');
  });

  it('names a product’s route under the products', () => {
    expect(productRoutes.one('i')).toBe('/api/products/i');
    expect(productRoutes.stock('i')).toBe('/api/products/i/stock');
    expect(productRoutes.count('i')).toBe('/api/products/i/count');
    expect(productRoutes.received('i')).toBe('/api/products/i/stock/received');
  });

  it('names a person’s routes under the employees', () => {
    expect(employeeRoutes.one('i')).toBe('/api/employees/i');
    expect(employeeRoutes.archive('i')).toBe('/api/employees/i/archive');
    expect(employeeRoutes.restore('i')).toBe('/api/employees/i/restore');
    expect(employeeRoutes.delete('i')).toBe('/api/employees/i/delete');
    expect(employeeRoutes.password('i')).toBe('/api/employees/i/password');
    expect(employeeRoutes.history('i')).toBe('/api/employees/i/history');
    expect(orderRoutes.count('i')).toBe('/api/orders/i/count');
    expect(orderRoutes.short('i')).toBe('/api/orders/i/short');
    expect(orderRoutes.photoAddress('i')).toBe('/api/orders/i/photo-address');
    expect(orderRoutes.photoSent('i')).toBe('/api/orders/i/photo-sent');
    expect(orderRoutes.photos('i')).toBe('/api/orders/i/photos');
    expect(orderRoutes.memos('i')).toBe('/api/orders/i/memos');
    expect(orderRoutes.memo('i', 'm')).toBe('/api/orders/i/memos/m');
    expect(deliveryRoutes.messagePhotos('i')).toBe('/api/deliveries/i/message-photos');
    expect(employeeRoutes.historyBy('i')).toBe('/api/employees/i/history/by');
    expect(employeeRoutes.photo('i')).toBe('/api/employees/i/photo');
  });

  it('parses what the BFF sends and refuses what it never sends', () => {
    expect(signInRequestSchema.safeParse({ name: 'root', password: 'x' }).success).toBe(true);
    expect(signInRequestSchema.safeParse({ name: '', password: 'x' }).success).toBe(false);
    expect(sessionReplySchema.safeParse({ authId: 'd.s', expiresAt: 1, user }).success).toBe(true);
    expect(meReplySchema.safeParse({ user, extra: 1 }).success).toBe(false);
    expect(configDocSchema.safeParse({ config, version: 'tag' }).success).toBe(true);
    expect(saveConfigRequestSchema.safeParse({ config, version: null }).success).toBe(true);
    expect(saveConfigRequestSchema.safeParse({ config }).success).toBe(false);
    expect(conflictReplySchema.safeParse({ error: 'Conflict', current: null }).success).toBe(true);
    expect(errorReplySchema.safeParse({ error: 'Bad request', details: 'x' }).success).toBe(true);
  });

  it('the settings’ reply names the groups shown once saved, and none before', () => {
    expect(configDocSchema.parse({ config, version: 'tag' }).shown).toBeUndefined();
    const shown = {
      branding: false,
      languages: true,
      staff: true,
      customers: false,
      orders: false,
      deliveries: true,
      reconcile: true,
      products: false,
      prices: false,
      stock: true,
      flow: true,
    };
    expect(configDocSchema.parse({ config, version: 'tag', shown }).shown).toEqual(shown);
    // A reply that names three sections reads with the other eight closed.
    const three = { branding: false, languages: true, staff: true };
    expect(configDocSchema.parse({ config, version: 'tag', shown: three }).shown).toEqual({
      ...three,
      customers: false,
      orders: false,
      deliveries: false,
      reconcile: false,
      products: false,
      prices: false,
      stock: false,
      flow: false,
    });
    expect(
      configDocSchema.safeParse({ config, version: 'tag', shown: { ...shown, x: true } }).success,
    ).toBe(false);
  });

  it('the settings’ reply names each picture, and none where an older reply names none', () => {
    const parsed = configDocSchema.parse({ config, version: 'tag' });
    expect(parsed.pictures).toEqual(NO_PICTURES);
    expect(NO_PICTURES).toEqual({
      logo: null,
      'logo-on-colour': null,
      'tab-icon': null,
      'app-icon': null,
    });
    const named = {
      logo: { address: '/api/pictures/an/logo?v=t', version: 't' },
      'logo-on-colour': null,
      'tab-icon': { address: '/api/pictures/an/tab-icon?v=t', version: '' },
      'app-icon': null,
    };
    expect(configDocSchema.parse({ config, version: 'tag', pictures: named }).pictures).toEqual(
      named,
    );
    expect(
      configDocSchema.safeParse({ config, version: 'tag', pictures: { logo: null } }).success,
    ).toBe(false);
    expect(ROUTES.pictures).toBe('/api/pictures');
    expect(ROUTES.manifest).toBe('/api/manifest');
    expect(smallAddress('/api/pictures/an/app-icon?v=t')).toBe(
      '/api/pictures/an/app-icon?v=t&size=192',
    );
    expect(pictureAddress('an-phat', 'logo', 'tag')).toBe('/api/pictures/an-phat/logo?v=tag');
  });

  it('a picture’s save takes an image within the bound or null, and a tag or null', () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const save = (picture: unknown, version: unknown) =>
      savePictureRequestSchema.safeParse({ picture, version }).success;
    expect(save(png, null)).toBe(true);
    expect(save(null, TAG)).toBe(true);
    expect(save('not an image', null)).toBe(false);
    expect(save(png, 'v1')).toBe(false);
    // the phone-app icon's second size rides with it, a picture too
    const withSmall = (small: unknown) =>
      savePictureRequestSchema.safeParse({ picture: png, small, version: null }).success;
    expect(withSmall(png)).toBe(true);
    expect(withSmall('nope')).toBe(false);
  });

  it('a picture’s address read back is its code, kind and version; an outside URL, a host, another shape, no version or a size read as none', () => {
    expect(pictureOfAddress(pictureAddress('an-phat', 'logo-on-colour', TAG))).toEqual({
      code: 'an-phat',
      kind: 'logo-on-colour',
      version: TAG,
    });
    // the store's tags are ulids, capitals and digits: a real one is read back whole
    const ULID_TAG = '01KJ7Z8Q3X5M2N4P6R8T0VWXYZ';
    expect(pictureOfAddress(pictureAddress('an-phat', 'logo', ULID_TAG))).toEqual({
      code: 'an-phat',
      kind: 'logo',
      version: ULID_TAG,
    });
    expect(pictureOfAddress('/api/pictures/an-phat/logo?v=q7')).toBeNull();
    for (const text of [
      'https://example.com/logo.png',
      'https://x.test/api/pictures/an-phat/logo?v=q7',
      '/api/pictures/an-phat/logo',
      '/api/pictures/an-phat/logo?v=',
      '/api/pictures/an-phat/logo?v=q7&size=192',
      '/api/pictures/an-phat/banner?v=q7',
      '/api/pictures/An_Phat/logo?v=q7',
      ' /api/pictures/an-phat/logo?v=q7',
    ]) {
      expect(pictureOfAddress(text), text).toBeNull();
    }
  });

  it('a picture’s copy names the client and the tag it is taken from and the tag it is saved over, nothing more', () => {
    const copy = (body: unknown) => copyPictureRequestSchema.safeParse(body).success;
    expect(copy({ from: { code: 'hoa-sen', version: TAG }, version: null })).toBe(true);
    expect(copy({ from: { code: 'hoa-sen', version: TAG }, version: TAG })).toBe(true);
    expect(copy({ from: { code: 'hoa-sen', version: 'q1' }, version: null })).toBe(false);
    expect(copy({ from: { code: 'X', version: TAG }, version: null })).toBe(false);
    expect(copy({ from: { code: 'hoa-sen', version: TAG } })).toBe(false);
    expect(copy({ from: { code: 'hoa-sen', version: TAG }, version: null, picture: 'x' })).toBe(
      false,
    );
  });

  it('takes a save’s version only as a c-storage tag or null: anything else can never match', () => {
    const save = (version: unknown) => saveConfigRequestSchema.safeParse({ config, version });
    expect(save(TAG).success).toBe(true);
    for (const version of ['v1', '', 'a'.repeat(64), `${TAG}0`, TAG.slice(1), undefined]) {
      expect(save(version).success, String(version)).toBe(false);
    }
  });

  it('takes a name and password that are well-formed text of a bounded length', () => {
    const signIn = (name: string, password: string) =>
      signInRequestSchema.safeParse({ name, password }).success;
    expect(signIn('n'.repeat(200), 'p'.repeat(1024))).toBe(true);
    expect(signIn('n'.repeat(201), 'x')).toBe(false);
    expect(signIn('x', 'p'.repeat(1025))).toBe(false);
    expect(signIn('\ud800', 'x')).toBe(false);
    expect(signIn('x', 'a\udc00b')).toBe(false);
  });

  it('parses the operator’s and the client-making shapes, and refuses extras and bad codes', () => {
    const operator = { name: 'operator' };
    expect(
      operatorSessionReplySchema.safeParse({ authId: 'd.s', expiresAt: 1, operator }).success,
    ).toBe(true);
    expect(operatorMeReplySchema.safeParse({ operator, user }).success).toBe(false);
    expect(
      createClientRequestSchema.safeParse({
        code: 'acme',
        name: ' Acme ',
        ownerName: ' Nguyễn Thị Hoa ',
      }).data,
    ).toEqual({ code: 'acme', name: 'Acme', ownerName: 'Nguyễn Thị Hoa' });
    for (const bad of [
      { code: 'Acme', name: 'Acme', ownerName: 'Hoa' },
      { code: 'acme', name: '  ', ownerName: 'Hoa' },
      // the owner's full name is required, and not blank
      { code: 'acme', name: 'Acme' },
      { code: 'acme', name: 'Acme', ownerName: '  ' },
    ]) {
      expect(createClientRequestSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
    const typed = { code: 'acme', name: 'Acme   Trading', ownerName: 'Lê  Hoa' };
    expect(createClientRequestSchema.parse({ ...typed, ownerPhone: '0901 234 567' })).toEqual({
      code: 'acme',
      name: 'Acme Trading',
      ownerName: 'Lê Hoa',
      ownerPhone: '0901 234 567',
    });
    expect(createClientRequestSchema.safeParse({ ...typed, ownerPhone: '12' }).success).toBe(false);
    // a name stored before is read as it stands, its two spaces with it
    expect(storedClientSchema.parse({ id: demoId(1), name: 'Old  Name' }).name).toBe('Old  Name');
    expect(rootPasswordReplySchema.safeParse({ made: null }).success).toBe(true);
    expect(rootPasswordReplySchema.safeParse({ made: 'x', ownerPhone: '0901234567' }).success).toBe(
      true,
    );
    expect(ownerPhoneRequestSchema.safeParse({ phone: '0901' }).success).toBe(false);
    expect(
      ownerPhoneReplySchema.safeParse({
        companies: [{ code: 'acme', name: 'Acme', phone: '0901234567' }],
        whole: true,
      }).success,
    ).toBe(false);
    // the person signed in is their id in the staff's list, and a root with no person has none
    const view = { name: 'Hoa', root: true };
    expect(userViewSchema.safeParse({ ...view, person: demoId(1) }).success).toBe(true);
    expect(userViewSchema.safeParse(view).success).toBe(true);
    expect(userViewSchema.safeParse({ ...view, person: true }).success).toBe(false);
    expect(
      createClientReplySchema.safeParse({
        link: '/login?client-code=acme',
        rootName: 'root',
        password: 'p',
      }).success,
    ).toBe(true);
  });
});

describe('what a sign-in answers', () => {
  it('Sign-in and `me` answer the person’s resolved permissions; the UI’s parse defaults them to none', () => {
    const held = { name: 'lan', root: false, permissions: { 'staff.canView': true } };
    expect(
      sessionReplySchema.safeParse({ authId: 'd.s', expiresAt: 1, user: held }).data?.user,
    ).toEqual(held);
    expect(meReplySchema.safeParse({ user: held }).data?.user.permissions).toEqual({
      'staff.canView': true,
    });
    // an answer written before the field existed
    expect(
      meReplySchema.safeParse({ user: { name: 'lan', root: false } }).data?.user.permissions,
    ).toEqual({});
    expect(
      meReplySchema.safeParse({ user: { ...held, permissions: { 'staff.canFire': true } } })
        .success,
    ).toBe(false);
  });
});

describe('a company’s own address', () => {
  it('A name of three parts or more names the company of its first part; a shorter name, an IP, a kept-back code and CloudFront’s own name name none', () => {
    expect(companyOfAddress('acme.ridge.example.test')).toBe('acme');
    expect(companyOfAddress('Minh-Phat.ridge.example.test')).toBe('minh-phat');
    expect(companyOfAddress('acme.example')).toBeNull();
    expect(companyOfAddress('localhost')).toBeNull();
    expect(companyOfAddress('app.ridge.example.test')).toBeNull();
    expect(companyOfAddress('127.0.0.1')).toBeNull();
    expect(companyOfAddress('10.1.2.3.4')).toBeNull();
    expect(companyOfAddress('operator.ridge.example.test')).toBeNull();
    expect(companyOfAddress('www.ridge.example.test')).toBeNull();
    expect(companyOfAddress('ab.ridge.example.test')).toBeNull();
    expect(companyOfAddress('d111111abcdef8.cloudfront.net')).toBeNull();
    expect(companyOfAddress('acme.cloudfront.net')).toBeNull();
    expect(companyOfAddress('review--shop.netlify.app')).toBeNull();
    expect(companyOfAddress('Acme.Netlify.app')).toBeNull();
  });

  it('From the operator’s address a company’s address is its own name under the rest; from any other origin it is today’s link', () => {
    expect(clientAddress('https://operator.ridge.example.test', 'acme')).toBe(
      'https://acme.ridge.example.test/login',
    );
    expect(clientAddress('https://operator.ridge.example.test:8443', 'acme')).toBe(
      'https://acme.ridge.example.test:8443/login',
    );
    expect(clientAddress('http://localhost:5173', 'acme')).toBe(
      'http://localhost:5173/login?client-code=acme',
    );
    expect(clientAddress('https://d111111abcdef8.cloudfront.net', 'acme')).toBe(
      'https://d111111abcdef8.cloudfront.net/login?client-code=acme',
    );
    expect(clientAddress('https://operator.example', 'acme')).toBe(
      'https://operator.example/login?client-code=acme',
    );
    // The operator's function tells the query link at a company's own host, even for another code: the sign-up card needs `companyOwnAddress`.
    expect(clientAddress('https://phuquy.ridge.example.test', 'phu-quy')).toBe(
      'https://phuquy.ridge.example.test/login?client-code=phu-quy',
    );
  });
});

describe('the address a company is opened at, from any host that reaches the sign-up page', () => {
  it('is the code under the rest of a host of three parts or more, and today’s link where the host names no company’s place', () => {
    expect(companyOwnAddress('https://www.ridge.example.test', 'phu-quy')).toBe(
      'https://phu-quy.ridge.example.test/login',
    );
    // A mistyped company's host: the card still tells the address that opens the company asked for.
    expect(companyOwnAddress('https://phuquy.ridge.example.test:8443', 'phu-quy')).toBe(
      'https://phu-quy.ridge.example.test:8443/login',
    );
    expect(companyOwnAddress('https://operator.ridge.example.test', 'phu-quy')).toBe(
      'https://phu-quy.ridge.example.test/login',
    );
    expect(companyOwnAddress('http://localhost:5173', 'phu-quy')).toBe(
      'http://localhost:5173/login?client-code=phu-quy',
    );
    expect(companyOwnAddress('http://10.0.0.7:5173', 'phu-quy')).toBe(
      'http://10.0.0.7:5173/login?client-code=phu-quy',
    );
    expect(companyOwnAddress('https://d111111abcdef8.cloudfront.net', 'phu-quy')).toBe(
      'https://d111111abcdef8.cloudfront.net/login?client-code=phu-quy',
    );
    expect(companyOwnAddress('https://review--shop.netlify.app', 'phu-quy')).toBe(
      'https://review--shop.netlify.app/login?client-code=phu-quy',
    );
    expect(noPasskeysAt('Review--shop.Netlify.app')).toBe(true);
    for (const name of ['acme.ridge.example.test', 'd111111abcdef8.cloudfront.net', 'localhost']) {
      expect(noPasskeysAt(name), name).toBe(false);
    }
    expect(companyOwnAddress('https://www.example', 'phu-quy')).toBe(
      'https://www.example/login?client-code=phu-quy',
    );
  });
});

describe('the operator’s list of clients', () => {
  const item = (code: string, madeAt: number | null): ClientListItem => ({
    code,
    name: code,
    madeAt,
    link: clientLinkPath(code),
  });

  it('The link’s path is built by one function, `…/login?client-code=<code>`', () => {
    expect(clientLinkPath('acme')).toBe('/login?client-code=acme');
  });

  it('The reply holds each client’s code, name as made, made-on time (or none) and link path, and nothing more', () => {
    const good = { clients: [item('acme', 5), item('old-one', null)] };
    expect(clientListReplySchema.safeParse(good).data).toEqual(good);
    expect(
      clientListReplySchema.safeParse({ clients: [{ ...item('acme', 5), id: 'x' }] }).success,
    ).toBe(false);
    expect(clientListReplySchema.safeParse({ clients: [item('A c', 5)] }).success).toBe(false);
  });

  it('The list runs newest first, and the clients with no time come after them, by code', () => {
    const shuffled = [
      item('zeta', null),
      item('beta', 10),
      item('alpha', null),
      item('gamma', 20),
      item('delta', 10),
    ];
    expect(shuffled.sort(newestFirst).map((client) => client.code)).toEqual([
      'gamma',
      'beta',
      'delta',
      'alpha',
      'zeta',
    ]);
    expect([item('b', 1), item('a', 1)].sort(newestFirst).map((c) => c.code)).toEqual(['a', 'b']);
  });
});

describe('the operator’s passkey ceremonies', () => {
  const challenge = 'Zm9v';
  const token = 'c'.repeat(43);
  const credential = {
    id: 'cred',
    rawId: 'cred',
    type: 'public-key',
    response: { clientDataJSON: 'x', attestationObject: 'y' },
    clientExtensionResults: {},
  };

  it('A join link is a 32-byte token in the address’s fragment, built by one function', () => {
    expect(joinLinkPath(token)).toBe(`/operator/join#${token}`);
    expect(joinTokenSchema.safeParse(token).success).toBe(true);
    expect(joinTokenSchema.safeParse('c'.repeat(42)).success).toBe(false);
    expect(joinTokenSchema.safeParse(`${'c'.repeat(42)}/`).success).toBe(false);
    expect(tokenOfFragment(`#${token}`)).toBe(token);
    expect(tokenOfFragment('#nope')).toBeNull();
    expect(tokenOfFragment('')).toBeNull();
  });

  it('Names the ceremonies’ routes under /api/operator, the passkey’s own by its id', () => {
    expect(ROUTES.operatorPasskeyOptions).toBe('/api/operator/passkey/options');
    expect(ROUTES.operatorPasskeySignIn).toBe('/api/operator/passkey/sign-in');
    expect(ROUTES.operatorJoinOptions).toBe('/api/operator/join/options');
    expect(ROUTES.operatorJoin).toBe('/api/operator/join');
    expect(ROUTES.operatorPasskeys).toBe('/api/operator/passkeys');
    expect(passkeyRoutes.options).toBe('/api/operator/passkeys/options');
    expect(passkeyRoutes.confirmOptions).toBe('/api/operator/passkeys/confirm-options');
    expect(passkeyRoutes.one('k')).toBe('/api/operator/passkeys/k');
    expect(NO_RENEW_QUERY).toBe('renew=0');
  });

  it('Options come with the signed challenge’s token, and the library’s options are passed on whole', () => {
    const options = { challenge, rpId: 'localhost', userVerification: 'required', timeout: 1 };
    expect(optionsReplySchema.safeParse({ options, token: 't.s' }).data).toEqual({
      options,
      token: 't.s',
    });
    expect(optionsReplySchema.safeParse({ options: {}, token: 't.s' }).success).toBe(false);
    expect(optionsReplySchema.safeParse({ options, token: '' }).success).toBe(false);
    expect(optionsReplySchema.safeParse({ options, token: 't', more: 1 }).success).toBe(false);
  });

  it('A join’s options name whose link it is and who made it, or none when that one is deleted', () => {
    const options = { challenge };
    const base = { options, token: 't.s', name: 'Ops Two' };
    expect(joinOptionsReplySchema.safeParse({ ...base, madeBy: 'Ops One' }).success).toBe(true);
    expect(joinOptionsReplySchema.safeParse({ ...base, madeBy: null }).success).toBe(true);
    expect(joinOptionsReplySchema.safeParse(base).success).toBe(false);
  });

  it('A join’s options tell a link the terminal made from one whose maker is gone, false when an older BFF says nothing', () => {
    const base = { options: { challenge }, token: 't.s', name: 'Ops Two', madeBy: null };
    expect(joinOptionsReplySchema.parse(base).madeByTerminal).toBe(false);
    expect(joinOptionsReplySchema.parse({ ...base, madeByTerminal: true }).madeByTerminal).toBe(
      true,
    );
  });

  it('A sign-in, a join and a passkey added each send a token and the device’s answer, nothing more', () => {
    const request = { token: 't.s', response: credential };
    expect(passkeySignInRequestSchema.safeParse(request).success).toBe(true);
    expect(passkeyAddRequestSchema.safeParse(request).success).toBe(false);
    expect(passkeyAddRequestSchema.safeParse({ ...request, confirm: request }).success).toBe(true);
    expect(joinRequestSchema.safeParse({ ...request, link: token }).success).toBe(true);
    expect(joinRequestSchema.safeParse(request).success).toBe(false);
    expect(joinOptionsRequestSchema.safeParse({ link: token }).success).toBe(true);
    expect(joinOptionsRequestSchema.safeParse({ link: 'short' }).success).toBe(false);
    expect(passkeySignInRequestSchema.safeParse({ ...request, name: 'x' }).success).toBe(false);
    expect(
      passkeySignInRequestSchema.safeParse({ ...request, response: { ...credential, type: 'x' } })
        .success,
    ).toBe(false);
    expect(passkeySignInRequestSchema.safeParse({ token: '', response: credential }).success).toBe(
      false,
    );
  });

  it('An add or a remove of one’s own passkeys needs a fresh touch, named for the act, and nothing more', () => {
    const confirm = { token: 't.s', response: credential };
    expect(confirmOptionsRequestSchema.safeParse({ act: 'add' }).success).toBe(true);
    expect(confirmOptionsRequestSchema.safeParse({ act: 'remove' }).success).toBe(true);
    expect(confirmOptionsRequestSchema.safeParse({ act: 'add-operator' }).success).toBe(true);
    // An act on one company or colleague names it, once: a touch for one cannot be spent on another.
    for (const act of ['root-password', 'delete-client', 'move-client'] as const) {
      expect(confirmActOn[act]).toBe('company');
      expect(confirmOptionsRequestSchema.safeParse({ act, on: 'hoa-sen' }).success).toBe(true);
    }
    for (const act of ['operator-link', 'delete-operator'] as const) {
      expect(confirmActOn[act]).toBe('operator');
      expect(confirmOptionsRequestSchema.safeParse({ act, on: 'op-1' }).success).toBe(true);
    }
    for (const act of ['root-password', 'operator-link', 'delete-client']) {
      expect(confirmOptionsRequestSchema.safeParse({ act }).success).toBe(false);
      expect(confirmOptionsRequestSchema.safeParse({ act, on: '' }).success).toBe(false);
      expect(confirmOptionsRequestSchema.safeParse({ act, on: 'x'.repeat(65) }).success).toBe(
        false,
      );
    }
    for (const act of ['add', 'remove', 'add-operator']) {
      expect(confirmOptionsRequestSchema.safeParse({ act, on: 'x' }).success).toBe(false);
    }
    expect(confirmOptionsRequestSchema.safeParse({ act: 'delete' }).success).toBe(false);
    expect(confirmOptionsRequestSchema.safeParse({}).success).toBe(false);
    expect(passkeyRemoveRequestSchema.safeParse({ confirm }).success).toBe(true);
    expect(passkeyRemoveRequestSchema.safeParse({}).success).toBe(false);
    expect(passkeyRemoveRequestSchema.safeParse({ confirm, more: 1 }).success).toBe(false);
  });

  it('A colleague’s new link and delete are each a touch named for the act and nothing more, at the routes under the operators’, the link answering its path once', () => {
    const confirm = { token: 't.s', response: credential };
    const id = demoId(203);
    expect(operatorRoutes.one(id)).toBe(`/api/operator/operators/${id}`);
    expect(operatorRoutes.link(id)).toBe(`/api/operator/operators/${id}/link`);
    for (const schema of [operatorLinkRequestSchema, deleteOperatorRequestSchema]) {
      expect(schema.safeParse({ confirm }).success).toBe(true);
      expect(schema.safeParse({}).success).toBe(false);
      expect(schema.safeParse({ confirm, more: 1 }).success).toBe(false);
    }
    expect(operatorLinkReplySchema.safeParse({ link: '/operator/join#abc' }).success).toBe(true);
    expect(operatorLinkReplySchema.safeParse({}).success).toBe(false);
    expect(operatorLinkReplySchema.safeParse({ link: 'x', id }).success).toBe(false);
  });

  it('A client is deleted at its own path, with the touch in the body, and the answer says how many records are left', () => {
    const confirm = { token: 't.s', response: credential };
    expect(clientDeleteRoute('acme-vn')).toBe('/api/operator/clients/acme-vn');
    expect(deleteClientRequestSchema.safeParse({ confirm }).success).toBe(true);
    expect(deleteClientRequestSchema.safeParse({}).success).toBe(false);
    expect(deleteClientRequestSchema.safeParse({ confirm, more: 1 }).success).toBe(false);
    expect(deleteClientReplySchema.safeParse({ left: 0 }).success).toBe(true);
    expect(deleteClientReplySchema.safeParse({ left: 12 }).success).toBe(true);
    expect(deleteClientReplySchema.safeParse({ left: -1 }).success).toBe(false);
    expect(deleteClientReplySchema.safeParse({ left: 1.5 }).success).toBe(false);
    expect(deleteClientReplySchema.safeParse({}).success).toBe(false);
    expect(confirmActSchema.safeParse('delete-client').success).toBe(true);
  });

  it('A client’s settings are read and saved at a route named by its code', () => {
    expect(clientSettingsRoute('acme-vn')).toBe('/api/operator/clients/acme-vn/settings');
  });

  it('A client’s picture is saved at a route named by its code and the picture’s kind', () => {
    expect(clientPictureRoute('acme-vn', 'logo')).toBe(
      '/api/operator/clients/acme-vn/pictures/logo',
    );
  });

  it('A client’s staff setup is read and saved at a route named by its code', () => {
    expect(clientStaffSetupRoute('acme-vn')).toBe('/api/operator/clients/acme-vn/staff-setup');
  });

  it('A client’s customers’ own fields are read and saved at a route named by its code', () => {
    expect(clientCustomerSetupRoute('acme-vn')).toBe(
      '/api/operator/clients/acme-vn/customer-setup',
    );
  });

  it('A client’s products’ own fields likewise', () => {
    expect(clientProductSetupRoute('acme-vn')).toBe('/api/operator/clients/acme-vn/product-setup');
  });

  it('A client’s staff switches are read and saved at a route named by the code, the save over the tag read', () => {
    expect(clientStaffSwitchesRoute('acme-vn')).toBe(
      '/api/operator/clients/acme-vn/staff-switches',
    );
    const switches = { ...NO_SWITCHES, avatar: true };
    expect(staffSwitchesReplySchema.safeParse({ switches, version: 'v1' }).success).toBe(true);
    expect(staffSwitchesReplySchema.safeParse({ switches }).success).toBe(false);
    expect(saveStaffSwitchesRequestSchema.safeParse({ switches, version: TAG }).success).toBe(true);
    for (const bad of [{ switches, version: null }, { switches, version: '' }, { switches }]) {
      expect(saveStaffSwitchesRequestSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('A client’s root password is set at a route named by the code, and answers the made one or none', () => {
    expect(rootPasswordRoute('acme-vn')).toBe('/api/operator/clients/acme-vn/root-password');
    expect(rootPasswordReplySchema.safeParse({ made: 'Abcdef1!' }).success).toBe(true);
    expect(rootPasswordReplySchema.safeParse({ made: null }).success).toBe(true);
    expect(rootPasswordReplySchema.safeParse({}).success).toBe(false);
    expect(rootPasswordReplySchema.safeParse({ made: null, password: 'x' }).success).toBe(false);
  });

  it('The operator’s own passkeys are listed by name, when each was added and last used, and the one in use, an older answer reading none of those names and none in use', () => {
    const list = {
      passkeys: [
        { id: 'a', name: 'Mac · Chrome', addedAt: 1, lastUsedAt: 2, current: true },
        { id: 'b', name: null, addedAt: 3, lastUsedAt: null, current: false },
      ],
    };
    expect(passkeyListReplySchema.safeParse(list).data).toEqual(list);
    expect(
      passkeyListReplySchema.parse({ passkeys: [{ id: 'a', addedAt: 1, lastUsedAt: 2 }] }),
    ).toEqual({ passkeys: [{ id: 'a', name: null, addedAt: 1, lastUsedAt: 2, current: false }] });
    expect(passkeyRenameRequestSchema.parse({ name: ' Work laptop ' })).toEqual({
      name: 'Work laptop',
    });
    expect(passkeyRenameRequestSchema.safeParse({ name: '' }).success).toBe(false);
    expect(passkeyRenameRequestSchema.safeParse({ name: 'x'.repeat(41) }).success).toBe(false);
    expect(passkeyRenameRequestSchema.safeParse({ name: 'a', extra: 1 }).success).toBe(false);
    expect(passkeyListReplySchema.safeParse({ passkeys: [{ id: 'a', addedAt: 1 }] }).success).toBe(
      false,
    );
  });

  it('The operator’s view gains its id, read as empty when an older answer has none', () => {
    expect(operatorMeReplySchema.parse({ operator: { name: 'o' } })).toEqual({
      operator: { id: '', name: 'o' },
    });
    expect(operatorMeReplySchema.parse({ operator: { id: 'i', name: 'o' } }).operator.id).toBe('i');
  });

  it('C: The services answer holds the BFF’s build and c-storage’s build with its time, and nothing else', () => {
    const reply = { build: '4e1a9c7', storage: { build: '4e1a9c7', ms: 7 } };
    expect(ROUTES.operatorServices).toBe('/api/operator/services');
    expect(servicesReplySchema.safeParse(reply).data).toEqual(reply);
    expect(servicesReplySchema.safeParse({ ...reply, build: '' }).success).toBe(false);
    expect(servicesReplySchema.safeParse({ ...reply, more: 1 }).success).toBe(false);
    expect(servicesReplySchema.safeParse({ build: 'x' }).success).toBe(false);
    expect(
      servicesReplySchema.safeParse({ ...reply, storage: { build: 'x', ms: -1 } }).success,
    ).toBe(false);
    expect(
      servicesReplySchema.safeParse({ ...reply, storage: { build: 'x', ms: 1.5 } }).success,
    ).toBe(false);
  });

  it('C: Only an answer of the BFF’s own error shape is the BFF answering', () => {
    expect(bffErrorSchema.safeParse({ error: 'Service unavailable' }).success).toBe(true);
    expect(bffErrorSchema.safeParse({ error: 'Conflict', current: null }).success).toBe(true);
    expect(bffErrorSchema.safeParse({ message: 'Service Unavailable' }).success).toBe(false);
    expect(bffErrorSchema.safeParse('<html>502</html>').success).toBe(false);
    expect(bffErrorSchema.safeParse(null).success).toBe(false);
  });
});

describe('the operators of the console', () => {
  const ID = demoId(201);
  const item = (name: string, addedAt: number) => ({
    id: ID,
    name,
    state: 'active' as const,
    addedBy: null,
    addedByTerminal: true,
    addedAt,
    passkeys: 1,
    signedInAt: null,
    you: false,
  });
  const confirm = {
    token: 't.s',
    response: {
      id: 'c',
      rawId: 'c',
      type: 'public-key',
      response: {},
      clientExtensionResults: {},
    },
  };

  it('The roster is read at /api/operator/operators; each line holds the name, state, adder, time, passkeys, last sign-in and who is you, and nothing more', () => {
    expect(ROUTES.operatorOperators).toBe('/api/operator/operators');
    const good = { operators: [item('A', 5), { ...item('B', 6), signedInAt: 9, addedBy: 'A' }] };
    expect(operatorListReplySchema.safeParse(good).data).toEqual(good);
    expect(operatorItemSchema.safeParse({ ...item('A', 5), more: 1 }).success).toBe(false);
    expect(operatorItemSchema.safeParse({ ...item('A', 5), passkeys: -1 }).success).toBe(false);
    expect(operatorItemSchema.safeParse({ ...item('A', 5), state: 'gone' }).success).toBe(false);
  });

  it('The roster runs the one added last first, the same time by name', () => {
    const sorted = [item('b', 1), item('a', 1), item('c', 9)].sort(addedNewestFirst);
    expect(sorted.map((one) => one.name)).toEqual(['c', 'a', 'b']);
  });

  it('A name is trimmed and 1 to 60 characters; two names are one when equal trimmed and without case', () => {
    expect(operatorNameSchema.parse('  Lan Anh ')).toBe('Lan Anh');
    expect(operatorNameSchema.safeParse('   ').success).toBe(false);
    expect(operatorNameSchema.safeParse('x'.repeat(OPERATOR_NAME_MAX)).success).toBe(true);
    expect(operatorNameSchema.safeParse('x'.repeat(OPERATOR_NAME_MAX + 1)).success).toBe(false);
    expect(sameOperatorName(' LAN anh', 'Lan Anh ')).toBe(true);
    expect(sameOperatorName('Lan', 'Lan Anh')).toBe(false);
  });

  it('A Vietnamese name typed precomposed or with combining accents is one name, stored precomposed', () => {
    const precomposed = 'Thu H\u00e0';
    const combining = 'Thu Ha\u0300';
    expect(precomposed).not.toBe(combining);
    expect(sameOperatorName(precomposed, combining)).toBe(true);
    expect(sameOperatorName(' THU H\u00c0 ', combining)).toBe(true);
    expect(operatorNameSchema.parse(` ${combining} `)).toBe(precomposed);
    expect(operatorNameSchema.safeParse('a\u0300'.repeat(OPERATOR_NAME_MAX)).success).toBe(true);
  });

  it('Adding one sends a name with the touch and nothing more, and answers the id and the link once', () => {
    expect(addOperatorRequestSchema.safeParse({ name: 'Thu Hà', confirm }).success).toBe(true);
    expect(addOperatorRequestSchema.safeParse({ name: '', confirm }).success).toBe(false);
    expect(addOperatorRequestSchema.safeParse({ name: 'A' }).success).toBe(false);
    expect(addOperatorRequestSchema.safeParse({ name: 'A', confirm, more: 1 }).success).toBe(false);
    const reply = { id: ID, link: joinLinkPath('t'.repeat(43)) };
    expect(addOperatorReplySchema.safeParse(reply).data).toEqual(reply);
    expect(addOperatorReplySchema.safeParse({ id: 'x', link: 'l' }).success).toBe(false);
    expect(addOperatorReplySchema.safeParse({ ...reply, more: 1 }).success).toBe(false);
  });
});

describe('signUpAddress', () => {
  it('from the operator’s address it is the www name under the rest, from any other origin the page’s own', () => {
    expect(signUpAddress('https://operator.ridge.example.test')).toBe(
      'https://www.ridge.example.test/sign-up',
    );
    expect(signUpAddress('https://operator.ridge.example.test:8443')).toBe(
      'https://www.ridge.example.test:8443/sign-up',
    );
    expect(signUpAddress('http://localhost:5173')).toBe('http://localhost:5173/sign-up');
    expect(signUpAddress('https://d111111abcdef8.cloudfront.net')).toBe(
      'https://d111111abcdef8.cloudfront.net/sign-up',
    );
    expect(signUpAddress('https://operator.example')).toBe('https://operator.example/sign-up');
  });
});

describe('the change of a delivery’s driver', () => {
  it('has its own route under the delivery', () => {
    expect(deliveryRoutes.driver('D1')).toBe('/api/deliveries/D1/driver');
    expect(deliveryRoutes.point('D1')).toBe('/api/deliveries/D1/point');
  });
});

describe('the memo for a delivery’s driver', () => {
  it('has its own route under the delivery', () => {
    expect(deliveryRoutes.driverNote('D1')).toBe('/api/deliveries/D1/driver-note');
  });
});
