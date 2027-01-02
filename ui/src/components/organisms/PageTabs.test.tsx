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

  it('draws a count as a pill after a tab’s name, and a tab without one as its name alone', () => {
    draw(
      <PageTabs
        tabs={[
          { ...tabs[0], count: 0 },
          { ...tabs[1], count: 12 },
          { value: 'three', label: 'Three', panel: <p>Third panel</p> },
        ]}
        value="one"
        onChange={vi.fn()}
      />,
    );

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'One0',
      'Two12',
      'Three',
    ]);
    expect(screen.getByRole('tab', { name: 'Three' }).querySelector('[class*="pill"]')).toBeNull();
    // a counted tab is marked, for the room in its pill on a phone; one without a count is not
    expect(screen.getAllByRole('tab').map((tab) => tab.className.includes('counted'))).toEqual([
      true,
      true,
      false,
    ]);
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
});
