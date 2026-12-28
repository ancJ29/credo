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
  tally = false,
}: {
  tabs: readonly PageTab[];
  value: string;
  onChange: (value: string) => void;
  /** On a phone, one row of equal columns, each its count large over its name, whatever the names' length; from 768 as without it. */
  tally?: boolean;
}) {
  const phone = useMatches(null, PHONE_QUERY);
  const columns = tally && phone;
  return (
    <Tabs value={value} onChange={(next) => onChange(next as string)} keepMounted={false}>
      <Tabs.List className={columns ? classes.columns : classes.list}>
        {tabs.map((tab) => (
          <Tabs.Tab
            key={tab.value}
            value={tab.value}
            className={
              columns
                ? classes.column
                : tab.count === undefined
                  ? classes.tab
                  : `${classes.tab} ${classes.counted}`
            }
            classNames={{ tabSection: columns ? classes.figure : classes.section }}
            rightSection={
              columns ? (
                // its place is held while the count is not known, so the row does not jump
                <span data-none={tab.count === 0 || undefined}>{tab.count ?? '\u00a0'}</span>
              ) : tab.count === undefined ? undefined : (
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
