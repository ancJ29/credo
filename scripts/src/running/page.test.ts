import { describe, expect, it } from 'vitest';
import { pageWithEncoding, pageWithLinks, pageWithLocalPasskey, pageWithServer } from './page';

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

describe('the page told of its server and its links', () => {
  const page = '<head></head>';

  it('is the page byte for byte where none is given', () => {
    expect(pageWithServer(page, null)).toBe(page);
    expect(pageWithLinks(page, {})).toBe(page);
    expect(pageWithLinks(page, { walks: '', docs: '' })).toBe(page);
  });

  it('carries each as a meta first in the head', () => {
    expect(pageWithServer(page, 'https://app.example.test')).toBe(
      '<head><meta name="credo-server" content="https://app.example.test"></head>',
    );
    expect(pageWithLinks(page, { docs: 'https://docs.example.test/a?b=1&c="d"' })).toBe(
      '<head><meta name="credo-docs" content="https://docs.example.test/a?b=1&amp;c=%22d%22"></head>',
    );
    expect(pageWithLinks(page, { walks: 'https://walks.example.test' })).toBe(
      '<head><meta name="credo-walks" content="https://walks.example.test/"></head>',
    );
  });

  it('refuses a server that is no origin and a link that is not https, and a page with no head', () => {
    expect(() => pageWithServer(page, 'https://app.example.test/')).toThrowError('no https://');
    expect(() => pageWithLinks(page, { walks: 'http://walks.example.test' })).toThrowError(
      'credo-walks: not an https:// address',
    );
    expect(() => pageWithLinks(page, { docs: 'https://' })).toThrowError('credo-docs');
    expect(() => pageWithServer('<div></div>', 'https://app.example.test')).toThrowError(
      'no <head>',
    );
  });
});
