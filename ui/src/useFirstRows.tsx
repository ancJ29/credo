import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from './components/atoms/ActionButton';
import { PAGE_SIZE } from './design-system/tokens';

/** A long list read inside a tab, a fold or a sheet: the first `size` of its `count` rows (`PAGE_SIZE` unless given), and "Xem thêm" for the next; `more` is null once every row is drawn. `least` rows are drawn from the start, so that a row chosen far down is there. */
export function useFirstRows(
  count: number,
  { size = PAGE_SIZE, least = 0 }: { size?: number; least?: number } = {},
) {
  const { t } = useTranslation();
  const [shown, setShown] = useState<number>(() => Math.max(1, Math.ceil(least / size)) * size);
  const left = count - shown;
  return {
    shown,
    more:
      left > 0 ? (
        <ActionButton meaning="other" onClick={() => setShown(shown + size)}>
          {t('pager.more', { count: Math.min(left, size) })}
        </ActionButton>
      ) : null,
  };
}
