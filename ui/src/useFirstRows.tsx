import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from './components/atoms/ActionButton';
import { PAGE_SIZE } from './design-system/tokens';

/** A long list read inside a tab or a fold: the first `PAGE_SIZE` of its `count` rows, and "Xem thêm" for the next; `more` is null once every row is drawn. */
export function useFirstRows(count: number) {
  const { t } = useTranslation();
  const [shown, setShown] = useState<number>(PAGE_SIZE);
  const left = count - shown;
  return {
    shown,
    more:
      left > 0 ? (
        <ActionButton meaning="other" onClick={() => setShown(shown + PAGE_SIZE)}>
          {t('pager.more', { count: Math.min(left, PAGE_SIZE) })}
        </ActionButton>
      ) : null,
  };
}
