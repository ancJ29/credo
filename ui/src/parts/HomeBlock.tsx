import { Stack, Text } from '@mantine/core';
import { type ReactNode, useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import { GroupedList } from '../components/molecules/GroupedList';
import { SectionCard } from '../components/organisms/SectionCard';
import { TYPE } from '../design-system/tokens';
import { usePhone } from '../usePhone';
import classes from './HomeBlock.module.css';

/** One row of a home block: what it names, a grey line under it, a figure or a mark at its end, and the page it opens. */
export type HomeRow = { key: string; name: string; line?: string; side?: ReactNode; to: string };

/** What a block tells the home that holds it: whether it has nothing to draw, once it knows. */
export type Report = (block: string, empty: boolean) => void;

/** Tells the home, at each change, whether this block is empty; a block drawn with no home to tell (`report` none) tells no one. */
export function useReportEmpty(report: Report | undefined, block: string, empty: boolean) {
  useEffect(() => report?.(block, empty), [report, block, empty]);
}

/**
 * A block of the home: a title over what it holds. Below 768 it is plain, edge to edge, its rows the phone's rows; from 768 a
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
            {rows.map(({ key, name, line, side, to }) => (
              <Link key={key} to={to} className={classes.row}>
                <span className={classes.who}>
                  <span>{name}</span>
                  {line !== undefined && <span className={classes.line}>{line}</span>}
                </span>
                <span className={classes.side}>{side}</span>
              </Link>
            ))}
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
              rows: rows.map(({ key, name, line, side, to }) => ({
                key,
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
