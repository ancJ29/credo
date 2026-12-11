import { describe, expect, it } from 'vitest';
import { inOrder } from './order';

describe('inOrder', () => {
  it('puts Vietnamese words in Vietnamese order and numbers by their value', () => {
    expect(['Đặng', 'Dương', 'An'].sort(inOrder)).toEqual(['An', 'Dương', 'Đặng']);
    expect(['Phòng 10', 'Phòng 9'].sort(inOrder)).toEqual(['Phòng 9', 'Phòng 10']);
  });
});
