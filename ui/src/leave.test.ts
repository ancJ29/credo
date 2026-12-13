import { expect, it } from 'vitest';
import { leave } from './leave';

it('goes to the address given: here a place in this page, which the browser follows without leaving', () => {
  leave('#elsewhere');

  expect(window.location.hash).toBe('#elsewhere');
  window.location.hash = '';
});
