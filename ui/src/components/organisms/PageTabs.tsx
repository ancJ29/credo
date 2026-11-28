import { Tabs } from '@mantine/core';
import type { ReactNode } from 'react';
import classes from './PageTabs.module.css';

// One tab of a page: the value that names it, its words and what it shows when open.
export type PageTab = { value: string; label: string; panel: ReactNode };

/** The tabs of one page: a line of tab names over the open tab’s panel. Only the open panel is drawn, so what a panel reads, it reads when its tab opens; on a phone the names scroll sideways. It holds nothing: the screen says which tab is open. */
export function PageTabs({
  tabs,
  value,
  onChange,
}: {
  tabs: readonly PageTab[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Tabs value={value} onChange={(next) => onChange(next as string)} keepMounted={false}>
      <Tabs.List className={classes.list}>
        {tabs.map((tab) => (
          <Tabs.Tab key={tab.value} value={tab.value} className={classes.tab}>
            {tab.label}
          </Tabs.Tab>
        ))}
      </Tabs.List>
      {tabs.map((tab) => (
        <Tabs.Panel key={tab.value} value={tab.value} pt="lg">
          {tab.panel}
        </Tabs.Panel>
      ))}
    </Tabs>
  );
}
