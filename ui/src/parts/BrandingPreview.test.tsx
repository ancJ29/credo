import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { BrandingPreview, PreviewAct, PreviewSheet } from './BrandingPreview';

const words = DICTIONARIES.vi.settings;

const preview = (dirty = false) => (
  <BrandingPreview name="Minh Phát" brand="#2f7d6d" tabIcon="" appIcon="" dirty={dirty} />
);

describe('BrandingPreview', () => {
  it('draws the preview on the page at a width beside the form, titled, with the note while the form differs', () => {
    draw(preview(true), 'vi');

    expect(screen.getByRole('heading', { name: words.preview })).toBeTruthy();
    expect(screen.getByText(words.previewChanged)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('on a phone draws nothing on the page, and nothing where no title row holds the act', () => {
    atWidth('phone');
    draw(preview(), 'vi');

    expect(document.querySelector('[data-preview]')).toBeNull();
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('on a tablet too nothing stands on the page: the preview waits for the act', () => {
    atWidth('rows');
    draw(preview(), 'vi');

    expect(document.querySelector('[data-preview]')).toBeNull();
  });

  it('on a phone the drawer the title row’s act opens holds the preview and closes by its own button', async () => {
    atWidth('phone');
    const close = vi.fn();
    draw(
      <PreviewSheet.Provider value={{ opened: true, close }}>
        {preview(true)}
      </PreviewSheet.Provider>,
      'vi',
    );

    const drawer = await screen.findByRole('dialog');
    expect(drawer.textContent).toContain('Minh Phát');
    expect(drawer.textContent).toContain(words.previewChanged);
    await userEvent.click(screen.getByRole('button', { name: words.previewClose }));
    expect(close).toHaveBeenCalled();
  });

  it('on a phone with the drawer shut it draws no dialog, and the act keeps its words and says it opens a dialog', async () => {
    atWidth('phone');
    const open = vi.fn();
    draw(
      <PreviewSheet.Provider value={{ opened: false, close: vi.fn() }}>
        <PreviewAct onOpen={open} />
        {preview()}
      </PreviewSheet.Provider>,
      'vi',
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    const act = screen.getByRole('button', { name: words.preview });
    expect(act.textContent).toBe(words.preview);
    expect(act.getAttribute('aria-haspopup')).toBe('dialog');
    await userEvent.click(act);
    expect(open).toHaveBeenCalledOnce();
  });
});
