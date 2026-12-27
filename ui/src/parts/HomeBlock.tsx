import { Stack, Text } from '@mantine/core';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { GroupedList } from '../components/molecules/GroupedList';
import { SectionCard } from '../components/organisms/SectionCard';
import { TYPE } from '../design-system/tokens';
import { usePhone } from '../usePhone';
import classes from './HomeBlock.module.css';

/** One row of a home block: what it names, a grey line under it, a figure or a mark at its end, and the page it opens. */
export type HomeRow = {
  key: string;
  /** What stands before the name (a stop's number); none draws the row as it is without. */
  lead?: ReactNode;
  name: string;
  line?: ReactNode;
  side?: ReactNode;
  to: string;
};

/**
 * A block of the home: a title over what it holds. On a phone it is plain, edge to edge, its rows the phone's rows; from a tablet up a
 * card, its rows each a link. `children` come before the rows (a card of the block).
 */
export function HomeBlock({
  title,
  rows = [],
  children,
}: {
  title: string;
  rows?: HomeRow[];
  children?: ReactNode;
}) {
  const phone = usePhone();
  const navigate = useNavigate();
  if (!phone) {
    return (
      <SectionCard title={title}>
        <Stack gap="sm">
          {children}
          <div>
            {rows.map(({ key, lead, name, line, side, to }) => {
              const who = (
                <span className={classes.who}>
                  <span>{name}</span>
                  {line !== undefined && <span className={classes.line}>{line}</span>}
                </span>
              );
              return (
                <Link key={key} to={to} className={classes.row}>
                  {lead === undefined ? (
                    who
                  ) : (
                    <span className={classes.led}>
                      {lead}
                      {who}
                    </span>
                  )}
                  <span className={classes.side}>{side}</span>
                </Link>
              );
            })}
          </div>
        </Stack>
      </SectionCard>
    );
  }
  return (
    <Stack gap="xs" component="section" aria-label={title}>
      <Text component="h3" {...TYPE.groupLabel}>
        {title}
      </Text>
      {children}
      {rows.length > 0 && (
        <GroupedList
          groups={[
            {
              key: title,
              rows: rows.map(({ key, lead, name, line, side, to }) => ({
                key,
                lead,
                leadFirst: lead !== undefined,
                name,
                line,
                tag: side,
                onOpen: () => void navigate(to),
              })),
            },
          ]}
        />
      )}
    </Stack>
  );
}
