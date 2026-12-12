import { describe } from 'vitest';
import { everyScreenOnTenColours } from './resolved-support';

// The third share of three of resolved.test.ts's screens, drawn on ten colours.
describe('every screen of the walks page, on ten colours, share 3 of 3', () => {
  everyScreenOnTenColours(2);
});
