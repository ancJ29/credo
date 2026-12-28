import { cleanup, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { StatusMarked } from './StatusMarked';

const words = DICTIONARIES.vi.orders;

describe('StatusMarked', () => {
  it('confirm-first#4: says how many days the goods have been held after the chip, beside the other marks, and nothing when none is given', () => {
    draw(<StatusMarked status="confirmed" late={false} urgent={false} held={4} />, 'vi');
    expect(screen.getByText(words.heldDays.replace('{{count}}', '4'))).toBeTruthy();
    expect(screen.queryByText(words.late)).toBeNull();
  });

  it('confirm-first#4: draws the chip alone, as it always was, with no held days or none held', () => {
    draw(<StatusMarked status="confirmed" late={false} urgent={false} />, 'vi');
    expect(screen.queryByText(/Giữ/)).toBeNull();
    expect(screen.getByText(words.state.confirmed)).toBeTruthy();
  });

  it('confirm-first#4: draws "Quá hạn" and "Gấp" as before with no held days, and the held days beside them', () => {
    draw(<StatusMarked status="confirmed" late urgent held={null} />, 'vi');
    expect(screen.getByText(words.late)).toBeTruthy();
    expect(screen.getByText(words.urgent)).toBeTruthy();
    expect(screen.queryByText(/Giữ/)).toBeNull();
    cleanup();
    draw(<StatusMarked status="confirmed" late={false} urgent held={5} />, 'vi');
    expect(screen.getByText(words.urgent)).toBeTruthy();
    expect(screen.getByText(words.heldDays.replace('{{count}}', '5'))).toBeTruthy();
  });
});
