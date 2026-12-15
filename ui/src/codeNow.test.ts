import { describe, expect, it } from 'vitest';
import { type CodesNow, personWords } from './codeNow';

const codes: CodesNow = (_kind, { id, code }) => (id === 'p1' ? 'EMP-0099' : code);

describe('a person a document names', () => {
  it('is today’s code beside the name as it was written', () => {
    expect(personWords({ id: 'p1', code: 'EMP-0001', name: 'Nguyễn Thị Lan' }, codes)).toBe(
      'EMP-0099 · Nguyễn Thị Lan',
    );
  });

  it('is today’s code once where they were not named when it was written, their old code being the name', () => {
    expect(personWords({ id: 'p1', code: 'EMP-0001', name: 'EMP-0001' }, codes)).toBe('EMP-0099');
    expect(personWords({ id: 'p2', code: 'EMP-0002', name: 'EMP-0002' }, codes)).toBe('EMP-0002');
  });
});
