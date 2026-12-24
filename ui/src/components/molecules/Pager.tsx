import { Pagination, Select, Text } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import {
  PAGE_SIZE,
  PAGE_SIZES,
  PHONE_QUERY,
  type PageSize,
  TYPE,
  WEIGHTS,
} from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { useMatches } from '../../useMatches';
import classes from './Pager.module.css';

/** See its gallery entry. */
export function Pager({
  total,
  page,
  pageSize,
  shown,
  onPage,
  onSize,
  onMore,
  narrowed = false,
}: {
  total: number;
  page: number;
  pageSize: PageSize;
  shown: number;
  onPage: (page: number) => void;
  onSize: (size: PageSize) => void;
  onMore: () => void;
  /** Whether a search or a filter narrows the list: from a tablet’s width the range is drawn even for one page. */
  narrowed?: boolean;
}) {
  const { t } = useTranslation();
  const [node, watch] = useState<HTMLDivElement | null>(null);
  const phone = useMatches(node, PHONE_QUERY);
  const onePage = total <= PAGE_SIZE;
  if (onePage && (!narrowed || phone)) return null;
  const pages = Math.ceil(total / pageSize);
  const at = Math.min(page, pages);
  const pager = (
    <div className={classes.pager}>
      <Text {...TYPE.caption} fw={WEIGHTS.label}>
        {t('pager.range', {
          from: (at - 1) * pageSize + 1,
          to: Math.min(at * pageSize, total),
          total,
        })}
      </Text>
      <div className={classes.ends}>
        {pages > 1 && (
          <Pagination
            total={pages}
            value={at}
            onChange={onPage}
            size="sm"
            aria-label={t('pager.label')}
            classNames={{ control: classes.control }}
            getControlProps={(control) => ({
              'aria-label': t(control === 'next' ? 'pager.next' : 'pager.previous'),
            })}
            getItemProps={(item) => ({ 'aria-label': t('pager.goTo', { page: item }) })}
          />
        )}
        {!onePage && (
          <Select
            aria-label={t('pager.size')}
            w={90}
            value={String(pageSize)}
            onChange={(value) => {
              onSize(Number(value) as PageSize);
            }}
            data={PAGE_SIZES.map((each) => ({ value: String(each), label: String(each) }))}
          />
        )}
      </div>
    </div>
  );
  // The wrapper only names the window the media query is asked in (a gallery frame is another window); it draws no box of its own.
  return (
    <div ref={watch} className={classes.root}>
      {phone
        ? shown < total && (
            <ActionButton meaning="quiet" wide onClick={onMore}>
              {t('pager.more', { count: total - shown })}
            </ActionButton>
          )
        : pager}
    </div>
  );
}
