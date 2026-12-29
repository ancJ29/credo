import { describe, expect, it } from 'vitest';
import { outsideAddresses, outsideLinks } from './outsideLinks';

const LABELS = { walks: 'Walks', docs: 'Docs' };

describe('the links out of the console', () => {
  it('draws one for each address given that is https, walks then docs', () => {
    expect(
      outsideLinks(
        { walks: 'https://walks.example.test/', docs: 'https://docs.example.test/' },
        LABELS,
      ),
    ).toEqual([
      { href: 'https://walks.example.test/', label: 'Walks' },
      { href: 'https://docs.example.test/', label: 'Docs' },
    ]);
  });

  it('draws none for an address not given, empty or not https', () => {
    expect(outsideLinks(undefined, LABELS)).toEqual([]);
    expect(outsideLinks({ walks: '', docs: '' }, LABELS)).toEqual([]);
    expect(
      outsideLinks({ walks: 'http://walks.example.test/', docs: 'javascript:alert(1)' }, LABELS),
    ).toEqual([]);
    expect(outsideLinks({ docs: 'https://docs.example.test/' }, LABELS)).toEqual([
      { href: 'https://docs.example.test/', label: 'Docs' },
    ]);
  });
});

describe('where the console’s two addresses come from', () => {
  const built = { walks: 'https://built.example.test/w', docs: '' };
  const page = (head: string) =>
    new DOMParser().parseFromString(`<head>${head}</head>`, 'text/html');

  it('is the build’s where the served page carries no meta', () => {
    expect(outsideAddresses(page(''), built)).toEqual(built);
  });

  it('is the served page’s meta where it carries one', () => {
    const served = page(
      '<meta name="credo-walks" content="https://walks.example.test/"><meta name="credo-docs" content="https://docs.example.test/">',
    );
    expect(outsideAddresses(served, built)).toEqual({
      walks: 'https://walks.example.test/',
      docs: 'https://docs.example.test/',
    });
  });
});
