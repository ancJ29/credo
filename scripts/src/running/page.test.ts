import { describe, expect, it } from 'vitest';
import { pageWithEncoding, pageWithLocalPasskey } from './page';

const META = '<meta name="credo-body-encoding" content="on">';

describe('the page as it is served for a body encoding', () => {
  it('is the page byte for byte when off, with or without a head', () => {
    for (const html of ['<html><head></head></html>', '<div id="root"></div>', '']) {
      expect(pageWithEncoding(html, 'off')).toBe(html);
    }
  });

  it('gets the meta first in the head when on, whatever the head’s attributes or case', () => {
    expect(pageWithEncoding('<html><head><title>t</title></head></html>', 'on')).toBe(
      `<html><head>${META}<title>t</title></head></html>`,
    );
    expect(pageWithEncoding('<html><HEAD lang="en">\n<title>t</title></HEAD></html>', 'on')).toBe(
      `<html><HEAD lang="en">${META}\n<title>t</title></HEAD></html>`,
    );
  });

  it('puts the meta in the head and not in a header element, and refuses a page with no head', () => {
    expect(pageWithEncoding('<header></header><head></head>', 'on')).toBe(
      `<header></header><head>${META}</head>`,
    );
    expect(() => pageWithEncoding('<header></header>', 'on')).toThrowError('no <head>');
    expect(() => pageWithEncoding('<div></div>', 'on')).toThrowError('no <head>');
  });
});

describe('the page as it is served for the local passkey', () => {
  const LOCAL_META = '<meta name="credo-local-passkey" content="cred-id_1">';

  it('gets the meta first in the head, whatever the head’s attributes, and is refused with no head', () => {
    expect(pageWithLocalPasskey('<html><head><title>t</title></head></html>', 'cred-id_1')).toBe(
      `<html><head>${LOCAL_META}<title>t</title></head></html>`,
    );
    expect(pageWithLocalPasskey('<html><HEAD lang="en"></HEAD></html>', 'cred-id_1')).toBe(
      `<html><HEAD lang="en">${LOCAL_META}</HEAD></html>`,
    );
    expect(() => pageWithLocalPasskey('<header></header>', 'cred-id_1')).toThrowError('no <head>');
  });

  it('Guard: the deploy’s writer, on or off, writes no local passkey meta', () => {
    for (const mode of ['on', 'off'] as const) {
      expect(pageWithEncoding('<html><head></head></html>', mode)).not.toContain('credo-local');
    }
  });
});
