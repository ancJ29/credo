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
  /** The page the row opens; none (a PC's row whose page is a phone's) draws its words with no link. */
  to?: string;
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
      <SectionCard title={title} asWritten>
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
              const words = (
                <>
                  {lead === undefined ? (
                    who
                  ) : (
                    <span className={classes.led}>
                      {lead}
                      {who}
                    </span>
                  )}
                  <span className={classes.side}>{side}</span>
                </>
              );
              return to === undefined ? (
                <div key={key} className={classes.row}>
                  {words}
                </div>
              ) : (
                <Link key={key} to={to} className={classes.row}>
                  {words}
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
      <Text component="h3" {...TYPE.rowTitle}>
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
                // only a PC's row has no page, and a PC draws no phone's row
                onOpen: () => void navigate(to!),
              })),
            },
          ]}
        />
      )}
    </Stack>
  );
}
