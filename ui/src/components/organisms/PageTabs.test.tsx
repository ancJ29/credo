import { readFileSync } from 'node:fs';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../../tests/render';
import { PageTabs } from './PageTabs';

const tabs = [
  { value: 'one', label: 'One', panel: <p>First panel</p> },
  { value: 'two', label: 'Two', panel: <p>Second panel</p> },
];

describe('PageTabs', () => {
  it('draws the tab names in order and only the open tab’s panel', () => {
    draw(<PageTabs tabs={tabs} value="two" onChange={vi.fn()} />);

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['One', 'Two']);
    expect(screen.getByRole('tab', { name: 'Two' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Second panel')).toBeTruthy();
    expect(screen.queryByText('First panel')).toBeNull();
  });

  it('says which tab was pressed and holds nothing itself, then draws the panel the screen opens', async () => {
    const onChange = vi.fn();
    const Screen = () => {
      const [open, setOpen] = useState('one');
      return (
        <PageTabs
          tabs={tabs}
          value={open}
          onChange={(next) => {
            onChange(next);
            setOpen(next);
          }}
        />
      );
    };
    draw(<Screen />);

    await userEvent.click(screen.getByRole('tab', { name: 'Two' }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith('two');
    expect(screen.getByText('Second panel')).toBeTruthy();
    expect(screen.queryByText('First panel')).toBeNull();
  });

  it('mounts a panel only when its tab opens, so what it reads is read then', async () => {
    const mounted = vi.fn();
    const Reads = () => {
      mounted();
      return <p>Reads</p>;
    };
    const Screen = () => {
      const [open, setOpen] = useState('one');
      return (
        <PageTabs
          tabs={[tabs[0], { value: 'two', label: 'Two', panel: <Reads /> }]}
          value={open}
          onChange={setOpen}
        />
      );
    };
    draw(<Screen />);
    expect(mounted).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('tab', { name: 'Two' }));

    expect(mounted).toHaveBeenCalled();
  });

  it('draws every name whole when they are many and long, in the one list and the one order', () => {
    const long = [
      { value: 'a', label: 'Chờ lấy hàng · 1', panel: <p>A</p> },
      { value: 'b', label: 'Đang giao · 0', panel: <p>B</p> },
      { value: 'c', label: 'Đã giao · 5', panel: <p>C</p> },
      { value: 'd', label: 'Chờ khách xác nhận lại địa chỉ giao · 1', panel: <p>D</p> },
    ];
    draw(<PageTabs tabs={long} value="a" onChange={vi.fn()} />);

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(
      long.map((tab) => tab.label),
    );
    expect(screen.getAllByRole('tablist')).toHaveLength(1);
  });

  it('holds its row the same where the names fit, and lets them wrap where they do not: no sideways scroll, no name cut', () => {
    const css = readFileSync('src/components/organisms/PageTabs.module.css', 'utf8');
    const rule = (selector: string) =>
      new RegExp(`(?:^|\\n)\\${selector}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';

    expect(rule('.list')).toContain('flex-wrap: wrap');
    expect(css).not.toMatch(/overflow-x|nowrap/);
    expect(rule('.tab')).toContain('white-space: normal');
    expect(rule('.tab')).toContain('max-width: 100%');
    expect(rule('.tab')).not.toMatch(/flex-shrink:\s*0/);
  });
});
