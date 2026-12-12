import { describe, it } from 'vitest';
import { PROOF_SHARES, PROOF_TITLE, proves } from './words-support';

// The proofs' cases of words.test.tsx, the second share of three: the same describe, so the same cases' names.
describe('the app’s own scenes, drawn', () => {
  it.each(PROOF_SHARES[1])(PROOF_TITLE, async (key) => {
    await proves(key);
  });
});
