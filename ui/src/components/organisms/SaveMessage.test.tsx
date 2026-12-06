import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { SaveMessage } from './SaveMessage';

const words = {
  saved: 'Saved',
  failed: 'Not saved',
  forbidden: 'Not allowed',
  refused: 'Refused',
  conflict: 'Someone saved first',
  reload: 'Reload',
};

describe('SaveMessage', () => {
  it('says nothing for no outcome', () => {
    draw(<SaveMessage outcome={null} words={words} onReload={vi.fn()} />);

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('a save done is a status note in its words', () => {
    draw(<SaveMessage outcome="saved" words={words} onReload={vi.fn()} />);

    expect(screen.getByRole('status').textContent).toBe('Saved');
  });

  it.each([
    ['failed', 'Not saved'],
    ['forbidden', 'Not allowed'],
    ['refused', 'Refused'],
  ] as const)('%s is an alert in its own words', (outcome, said) => {
    draw(<SaveMessage outcome={outcome} words={words} onReload={vi.fn()} />);

    expect(screen.getByRole('alert').textContent).toBe(said);
  });

  it('a refusal the record has no words for says nothing', () => {
    draw(
      <SaveMessage outcome="refused" words={{ ...words, refused: undefined }} onReload={vi.fn()} />,
    );

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a conflict is a warning with its reload, which a press calls', async () => {
    const onReload = vi.fn();
    draw(<SaveMessage outcome="conflict" words={words} onReload={onReload} />);

    expect(screen.getByRole('alert').textContent).toContain('Someone saved first');
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(onReload).toHaveBeenCalledOnce();
  });
});
