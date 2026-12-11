import { Group, Stack } from '@mantine/core';
import { IconPlus, IconUsers } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { PageState } from '../components/organisms/PageState';
import { ICON_SIZES } from '../design-system/tokens';
import classes from './StaffStates.module.css';

/** The staff list with nobody yet: the mark, the title, the sentence, then the acts (a phone's calm look: "Thêm nhân viên" full width with its "+", the template under it; a tablet's and a PC's, the import, the add and the template side by side) and the hint to the setup. `canAdd` says the add is there (drawn here, to `addTo`), `onTemplate` the template's save (none: no template button), `hintShown` the hint to the staff setup. */
export function StaffNobody({
  phone,
  canAdd,
  addTo,
  importFile,
  onTemplate,
  hintShown,
}: {
  phone: boolean;
  canAdd: boolean;
  addTo: string;
  importFile: ReactNode;
  onTemplate?: () => void;
  hintShown: boolean;
}) {
  const { t } = useTranslation();
  const add = canAdd && (
    <ActionButton
      meaning="main"
      to={addTo}
      wide={phone}
      icon={phone ? <IconPlus size={ICON_SIZES.button} /> : undefined}
    >
      {t('staff.add')}
    </ActionButton>
  );
  const template = onTemplate && (
    <ActionButton meaning="other" onClick={onTemplate}>
      {t('staff.template')}
    </ActionButton>
  );
  return (
    <PageState
      state="empty"
      look={phone ? 'calm' : undefined}
      title={t('staff.emptyTitle')}
      mark={<IconUsers size={ICON_SIZES.mark} />}
      add={
        phone ? (
          <Stack gap="xs" align="center">
            {add}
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
      hint={
        hintShown
          ? { text: t('staff.emptyHint'), link: t('staff.emptyHintLink'), to: '/settings/staff' }
          : undefined
      }
    >
      {t('staff.empty')}
    </PageState>
  );
}

/** The side of the staff a list shows. */
type Shown = 'active' | 'inactive' | 'all';

/** A chosen side with no one on it and nothing narrowing: on a phone the calm title with no button (there is nothing to clear), elsewhere a plain line. `status` is the side shown. */
export function StaffSide({ phone, status }: { phone: boolean; status: Shown }) {
  const { t } = useTranslation();
  const words = t(status === 'inactive' ? 'staff.noLocked' : 'staff.noWorking');
  return phone ? (
    <PageState state="empty" look="calm" title={words} />
  ) : (
    <PageState state="empty">{words}</PageState>
  );
}

/** A phone's list with no one on the side shown, by what narrows: nothing narrows, the side's own words; where the search finds no one on this side but some on the other side (`countOn` their number, with the same search and filters), the search's title over how many there are, with an act that shows that side (the search and the filters stay); else the search alone says the words searched and what to try, with "Bỏ tìm kiếm" (the words go, the filters stay); filters alone say none match and to remove some, with "Bỏ lọc"; both say the search's title over the filters' line, with "Bỏ lọc". `search` is the applied words, trimmed; `status` the side shown. */
export function StaffNoMatch({
  status,
  search,
  filtered,
  countOn,
  onShowOther,
  onClearSearch,
  onClear,
}: {
  status: Shown;
  search: string;
  filtered: boolean;
  countOn: (status: 'active' | 'inactive') => number;
  onShowOther: (side: 'active' | 'inactive') => void;
  onClearSearch: () => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  if (search === '' && !filtered) return <StaffSide phone status={status} />;
  const searchOnly = search !== '' && !filtered;
  const other = status === 'inactive' ? 'active' : 'inactive';
  const otherCount = search !== '' ? countOn(other) : 0;
  if (otherCount > 0) {
    const side = other === 'active' ? 'Working' : 'Locked';
    return (
      <PageState
        state="empty"
        look="calm"
        title={t('staff.noMatchSearch', { q: search })}
        add={
          <ActionButton meaning="other" onClick={() => onShowOther(other)}>
            {t(`staff.show${side}`)}
          </ActionButton>
        }
      >
        {t(`staff.other${side}${otherCount === 1 ? '' : 'Many'}`, { count: otherCount })}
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
