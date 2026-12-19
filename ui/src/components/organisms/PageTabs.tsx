import { Tabs } from '@mantine/core';
import type { ReactNode } from 'react';
import { PHONE_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import classes from './PageTabs.module.css';

// One tab of a page: the value that names it, its words and what it shows when open.
export type PageTab = { value: string; label: string; panel: ReactNode };

/** The tabs of one page: a line of tab names over the open tab’s panel. Only the open panel is drawn, so what a panel reads, it reads when its tab opens; names that do not fit one row wrap onto the next, each whole. On a phone the panel starts 8 px under the names, so a ruled list of rows sits close to them. It holds nothing: the screen says which tab is open. */
export function PageTabs({
  tabs,
  value,
  onChange,
}: {
  tabs: readonly PageTab[];
  value: string;
  onChange: (value: string) => void;
}) {
  const phone = useMatches(null, PHONE_QUERY);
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
        <Tabs.Panel key={tab.value} value={tab.value} pt={phone ? 'xs' : 'lg'}>
          {tab.panel}
        </Tabs.Panel>
      ))}
    </Tabs>
  );
}
