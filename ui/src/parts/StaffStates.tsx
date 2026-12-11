import { Group, Stack } from '@mantine/core';
import { IconPlus, IconUsers } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PageState } from '../../components/organisms/PageState';
import { ICON_SIZES } from '../../design-system/tokens';
import classes from './StaffStates.module.css';

/** The staff list with nobody yet: the mark, the title, the sentence, then the acts (a phone's calm look: "Thêm nhân viên" full width with its "+", the template under it; a tablet's and a PC's, the import, the add and the template side by side) and the hint to the setup. `add` is the add button where the person may add (also the page's own, for the other widths), `addTo` its address. */
export function StaffNobody({
  phone,
  add,
  addTo,
  importFile,
  template,
  hint,
}: {
  phone: boolean;
  add: ReactNode;
  addTo: string;
  importFile: ReactNode;
  template: ReactNode;
  hint?: { text: string; link: string; to: string };
}) {
  const { t } = useTranslation();
  return (
    <PageState
      state="empty"
      look={phone ? 'calm' : undefined}
      title={t('staff.emptyTitle')}
      mark={<IconUsers size={ICON_SIZES.mark} />}
      add={
        phone ? (
          <Stack gap="xs" align="center">
            {add && (
              <ActionButton
                meaning="main"
                to={addTo}
                wide
                icon={<IconPlus size={ICON_SIZES.button} />}
              >
                {t('staff.add')}
              </ActionButton>
            )}
            {template}
          </Stack>
        ) : (
          <Group gap="xs">
            {importFile}
            {add}
            {template}
          </Group>
        )
      }
      hint={hint}
    >
      {t('staff.empty')}
    </PageState>
  );
}

/** A chosen side with no one on it and nothing narrowing: on a phone the calm title with no button (there is nothing to clear), elsewhere a plain line. */
export function StaffSide({ phone, children }: { phone: boolean; children: string }) {
  return phone ? (
    <PageState state="empty" look="calm" title={children} />
  ) : (
    <PageState state="empty">{children}</PageState>
  );
}

/** A phone's nothing found, by what narrows: where the search finds no one on the side shown but `other` people on the other side (with the same search and filters), the search's title over how many there are, with an act that shows that side (the search and the filters stay); else the search alone says the words searched and what to try, with "Bỏ tìm kiếm" (the words go, the filters stay); filters alone say none match and to remove some, with "Bỏ lọc"; both say the search's title over the filters' line, with "Bỏ lọc". `search` is the applied words, trimmed. */
export function StaffNoMatch({
  search,
  filtered,
  other,
  onShowOther,
  onClearSearch,
  onClear,
}: {
  search: string;
  filtered: boolean;
  other?: { side: 'active' | 'inactive'; count: number };
  onShowOther: () => void;
  onClearSearch: () => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const searchOnly = search !== '' && !filtered;
  if (search !== '' && other) {
    const side = other.side === 'inactive' ? 'Locked' : 'Working';
    return (
      <PageState
        state="empty"
        look="calm"
        title={t('staff.noMatchSearch', { q: search })}
        add={
          <ActionButton meaning="other" onClick={onShowOther}>
            {t(`staff.show${side}`)}
          </ActionButton>
        }
      >
        {t(`staff.other${side}${other.count === 1 ? '' : 'Many'}`, { count: other.count })}
      </PageState>
    );
  }
  return (
    <PageState
      state="empty"
      look="calm"
      title={search !== '' ? t('staff.noMatchSearch', { q: search }) : t('staff.noMatchFilters')}
      add={
        <ActionButton meaning="other" onClick={searchOnly ? onClearSearch : onClear}>
          {searchOnly ? t('staff.searchOff') : t('staff.filtersClear')}
        </ActionButton>
      }
    >
      {searchOnly ? t('staff.noMatchSearchTip') : t('staff.noMatchFiltersTip')}
    </PageState>
  );
}

/** The foot of a phone's rows (the "Xem thêm" button): 14 under the last row's hairline and 24 above the page's end. */
export function StaffFoot({ children }: { children: ReactNode }) {
  return (
    <div className={classes.foot} data-foot>
      {children}
    </div>
  );
}

/** The copy's age under a phone's rows where there is no foot: 14 under the last row's hairline, never flush against it. */
export function StaffAge({ children }: { children: ReactNode }) {
  return (
    <div className={classes.age} data-age>
      {children}
    </div>
  );
}
