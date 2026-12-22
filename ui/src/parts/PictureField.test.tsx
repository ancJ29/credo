import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { PictureField } from './PictureField';

const WORDS = {
  label: 'Logo',
  none: 'No logo',
  letter: 'A',
  brand: '#047857',
  choose: 'Upload',
  remove: 'Remove',
};

describe('PictureField', () => {
  it('draws its label, the picture beside its choose and remove, and hides the picture from a reader', () => {
    const { container } = draw(
      <PictureField {...WORDS} picture="/logo.png" onChoose={vi.fn()} onRemove={vi.fn()} />,
    );

    expect(screen.getByText('Logo')).toBeDefined();
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/logo.png');
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('');
    expect(screen.queryByText('No logo')).toBeNull();
    expect(screen.getByRole('button', { name: 'Upload' })).toBeDefined();
    // the picture is saved, so its removal is a delete: red words, no fill
    expect(screen.getByRole('button', { name: 'Remove' }).getAttribute('data-meaning')).toBe(
      'quietDanger',
    );
  });

  it('with no picture it says none, offers no remove and draws no message', () => {
    const { container } = draw(<PictureField {...WORDS} onChoose={vi.fn()} onRemove={vi.fn()} />);

    expect(container.querySelector('img')).toBeNull();
    const mark = screen.getByRole('img', { name: 'No logo' });
    expect(mark.textContent).toBe('A');
    expect(mark.style.background).toBe('rgb(4, 120, 87)');
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('the drawn mark’s letter is in the ink that reads on the colour it is drawn on, a draft colour too', () => {
    const { rerender } = draw(<PictureField {...WORDS} onChoose={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getByRole('img', { name: 'No logo' }).style.color).toBe('rgb(255, 255, 255)');

    rerender(<PictureField {...WORDS} brand="#ffd54f" onChoose={vi.fn()} onRemove={vi.fn()} />);

    expect(screen.getByRole('img', { name: 'No logo' }).style.color).not.toBe('rgb(255, 255, 255)');
  });

  it('shows the words it is given on its button, and names the button by the longer words', () => {
    draw(<PictureField {...WORDS} chooseText="Pick" onChoose={vi.fn()} onRemove={vi.fn()} />);

    const button = screen.getByRole('button', { name: 'Upload' });
    expect(button.textContent).toBe('Pick');
  });

  it('shows the remove words it is given and names the act by the longer words, beside the choose act in one row', () => {
    const { container } = draw(
      <PictureField
        {...WORDS}
        picture="/logo.png"
        removeText="Del"
        onChoose={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    const button = screen.getByRole('button', { name: 'Remove' });
    expect(button.textContent).toBe('Del');
    const acts = [...container.querySelectorAll('button')];
    expect(acts.map((one) => one.parentElement)).toEqual([
      acts[0].parentElement,
      acts[0].parentElement,
    ]);
  });

  it('shows the whole remove words where no shorter ones are given', () => {
    draw(<PictureField {...WORDS} picture="/logo.png" onChoose={vi.fn()} onRemove={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Remove' }).textContent).toBe('Remove');
  });

  it('tells its screen the file chosen and the remove pressed', () => {
    const onChoose = vi.fn();
    const onRemove = vi.fn();
    const { container } = draw(
      <PictureField {...WORDS} picture="/logo.png" onChoose={onChoose} onRemove={onRemove} />,
    );
    const file = new File(['x'], 'mark.png', { type: 'image/png' });

    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    expect(onChoose).toHaveBeenCalledWith(file);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it('says a refusal as an alert and an outcome as a status', () => {
    const refused = draw(
      <PictureField
        {...WORDS}
        message={{ kind: 'error', text: 'Too large' }}
        onChoose={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain('Too large');
    refused.unmount();

    draw(
      <PictureField
        {...WORDS}
        message={{ kind: 'saved', text: 'Saved' }}
        onChoose={vi.fn()}
        onRemove={vi.fn()}
      />,
    );
    expect(screen.getByRole('status').textContent).toContain('Saved');
  });

  it('draws its label as a box label, 14 px at the label weight, never the held small grey capitals', () => {
    draw(<PictureField {...WORDS} onChoose={vi.fn()} onRemove={vi.fn()} />);

    const label = screen.getByText('Logo');
    expect(label.getAttribute('data-size')).toBe('sm');
    expect(label.getAttribute('style')).toContain('500');
    expect(label.getAttribute('style')).not.toContain('uppercase');
    expect(label.getAttribute('style')).not.toContain('dimmed');
  });
});
