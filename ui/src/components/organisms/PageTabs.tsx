import { Tabs } from '@mantine/core';
import type { ReactNode } from 'react';
import { PHONE_QUERY } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import classes from './PageTabs.module.css';

// One tab of a page: the value that names it, its words, what it shows when open and, where it has one, its count.
export type PageTab = { value: string; label: string; panel: ReactNode; count?: number };

/** See its gallery entry. */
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
          <Tabs.Tab
            key={tab.value}
            value={tab.value}
            className={tab.count === undefined ? classes.tab : `${classes.tab} ${classes.counted}`}
            classNames={{ tabSection: classes.section }}
            rightSection={
              tab.count === undefined ? undefined : (
                <span className={classes.pill}>{tab.count}</span>
              )
            }
          >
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
