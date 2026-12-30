import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../../tests/render';
import { DICTIONARIES } from '../../i18n';
import { flowTone, NOTE_MARKS } from '../../design-system/tokens';
import { NoteMark } from './NoteMark';

describe('NoteMark', () => {
  it('draws “late” on the amber ground with dark words and “urgent” on the danger’s solid with white', () => {
    draw(
      <>
        <NoteMark kind="late" />
        <NoteMark kind="urgent" />
      </>,
      'vi',
    );

    const late = screen.getByText(DICTIONARIES.vi.orders.late);
    const urgent = screen.getByText(DICTIONARIES.vi.orders.urgent);
    expect(late.style.getPropertyValue('--mark-bg')).toBe(NOTE_MARKS.late.ground);
    expect(late.style.getPropertyValue('--mark-ink')).toBe(NOTE_MARKS.late.ink);
    expect(urgent.style.getPropertyValue('--mark-bg')).toBe(flowTone('danger')?.solid);
    expect(urgent.style.getPropertyValue('--mark-ink')).toBe(NOTE_MARKS.urgent.ink);
  });

  it('says a note changed in an information’s blue, with white words', () => {
    draw(<NoteMark kind="changed" />, 'vi');

    const mark = screen.getByText('Vừa đổi');
    expect(mark.style.getPropertyValue('--mark-bg')).toBe(flowTone('info')?.solid);
    expect(mark.style.getPropertyValue('--mark-ink')).toBe(NOTE_MARKS.changed.ink);
  });

  it('draws the words it is given in place of the mark’s own', () => {
    draw(<NoteMark kind="urgent" words="5" />, 'vi');

    expect(screen.getByText('5').getAttribute('data-mark')).toBe('urgent');
    expect(screen.queryByText(DICTIONARIES.vi.orders.urgent)).toBeNull();
  });
});
