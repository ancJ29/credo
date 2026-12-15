import { can, type EmployeeDoc, type Language, type StaffSetup, staffConfig } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { ActionButton } from '../../components/atoms/ActionButton';
import { ActionRow } from '../../components/atoms/ActionRow';
import { ColumnChoice } from '../../components/molecules/ColumnChoice';
import { FormMessage } from '../../components/molecules/FormMessage';
import { ListTitleRow } from '../../components/organisms/ListTitleRow';
import { RecordList } from '../../components/organisms/RecordList';
import { putDoc, putPerson } from '../../copies';
import { choiceAfter, choiceDiffers, type Chosen, drawnColumns, ticksOf } from '../../listColumns';
import { useStaff } from '../../sees';
import type { PageProps } from '../../page';
import { pageOfRows } from '../../paging';
import { AddPersonDialog } from '../../parts/AddPersonDialog';
import { CopyAge } from '../../parts/CopyAge';
import { useListNarrowing } from '../../parts/ListNarrowing';
import { PageShell } from '../../parts/PageShell';
import { PersonActDialog } from '../../parts/PersonActDialog';
import { QuickView } from '../../parts/QuickView';
import { SetupReminder } from '../../parts/SetupReminder';
import {
  anySet,
  barFilters,
  cleared,
  SortHeading,
  StaffFilterChips,
  StaffFilterDrawer,
  staffFilters,
} from '../../parts/staffFilters';
import { staffColumns, staffRow } from '../../parts/staffRow';
import { ownColumnKey, staffTable } from '../../parts/staffTable';
import { StaffAge, StaffFoot, StaffNobody, StaffNoMatch, StaffSide } from '../../parts/StaffStates';
import { useQuick } from '../../quick';
import type { PersonAct } from '../../staffActs';
import {
  type Criteria,
  criteriaOf,
  known,
  matches,
  ordered,
  paramsOf,
  stateOf,
} from '../../staffFilter';
import { holdsUnits } from '../../staffNames';
import { saveStaffTemplate } from '../../staffTemplate';
import { useCarried } from '../../useDeletedName';
import { useListState } from '../../useListState';
import { usePhone } from '../../usePhone';
import { usePullMark } from '../../usePull';
import { useWide } from '../../useWide';

/** What the table draws while nothing is read yet. */
const NOTHING_YET: { setup: StaffSetup; people: EmployeeDoc[] } = {
  setup: { departments: [], positions: [], extra: {} },
  people: [],
};

/** The staff, in the given-name order with no sort chosen, narrowed by what the address holds: typed words,
 * a department, a position, a status, and the company's choice fields. Names
 * come from the staff setup as it stands, so a rename follows each person. */
export function StaffListPage({ adding = false, ...page }: PageProps & { adding?: boolean }) {
  const { user } = page;
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const loaded = useStaff(page);
  const { search } = useLocation();
  // A person just deleted from their page, or the quick naming just saved: said once above the list.
  const carried = useCarried();
  const { deleted, saved, made } = carried;
  const [noticeShut, setNoticeShut] = useState(false);
  const { setup, people: docs } = loaded.data ?? NOTHING_YET;
  const everyone = docs.map((doc) => doc.employee);
  const { customFields } = staffConfig(setup);
  // The table's columns are the person's to choose, from a PC's width alone: the company's ticks are where they start, and a filter or a sort set always has its column.
  const wide = useWide();
  const [choice, setChoice] = useState<Chosen>(() => page.shownColumns?.('staff').choice() ?? {});
  const table = staffTable({ user, setup, language, t });
  // A criterion the page cannot show (a department or a field since removed, an option the field
  // lacks, a formula not understood) narrows nothing and is dropped at the next write; before the
  // setup is read, all stand.
  const state = useListState<Criteria>({
    keep: page.lists,
    list: 'staff',
    criteriaOf,
    paramsOf,
    stateOf,
    shown: (read) => (loaded.data ? known(read, setup, customFields, language) : read),
  });
  const { criteria, narrow, rowsShown } = state;
  const held = [
    ...Object.keys({ ...criteria.values, ...criteria.formulas }).map((key) =>
      ownColumnKey({ key }),
    ),
    ...(criteria.sort?.by === 'unit' ? ['unit'] : []),
  ];
  const drawn = drawnColumns(table.columns, wide ? choice : {}, held);
  // The company's own fields the list shows: the columns drawn that are its own, in its order.
  const columns = customFields.filter((field) =>
    drawn.some(({ key }) => key === ownColumnKey(field)),
  );
  // The table's column widths this device kept (read by the table when it is drawn).
  const widthKeep = page.columnWidths?.('staff');
  // In the given-name order with no sort chosen, or the column sorted (ties in the given-name order); under "all" the people
  // who left come last, each group in that order.
  const shownBy = { setup, language, columns, drawn };
  // On a phone the list is two sides, working and locked; a PC's "all" in the address reads as working there, the address left as it is.
  const onPhone = usePhone();
  const seen: Criteria =
    onPhone && criteria.status === 'all' ? { ...criteria, status: 'active' } : criteria;
  const found = everyone.filter((person) => matches(person, seen, shownBy));
  const people = ordered(found, criteria, shownBy);
  /** How many people the list would hold with these criteria changed. */
  const countWith = (patch: Partial<Criteria>) =>
    everyone.filter((person) => matches(person, { ...seen, ...patch }, shownBy)).length;

  const client = useQueryClient();
  const navigate = useNavigate();
  // The quick view open (a person's id) and the dialog an act opened over the list: which act, on whom.
  const quick = useQuick(docs, (doc) => doc.employee.id);
  const [dialog, setDialog] = useState<{ act: PersonAct; id: string } | null>(null);
  const shown = quick.shown;
  const askedDoc = docs.find((doc) => doc.employee.id === dialog?.id);
  const asked = dialog && askedDoc ? { ...dialog, doc: askedDoc } : null;
  // A person who leaves the copy (deleted elsewhere) takes their open quick view and dialog with them: neither finds a document to draw.
  const openPage = (id: string, edit?: boolean) =>
    void navigate(`/staff/${id}`, { state: { list: search, ...(edit ? { edit: true } : {}) } });
  const openAct = (id: string, act: PersonAct) => setDialog({ act, id });

  // From 1200 the table's headings hold the sort and the filters of the company's own fields.
  const filters = staffFilters(seen, everyone, shownBy, t);
  const filtered = anySet(filters);
  // Above a phone: the clear button by the filters is drawn while the search or a filter narrows (never the status or the sort).
  const narrowed = criteria.q.trim() !== '' || filtered;
  // "Bỏ lọc", the bar's and the no-match page's alike, clears every filter and the search (closing its box on a phone), never the status: a status is a view, not a filter.
  const narrowing = useListNarrowing({
    list: state,
    words: {
      search: t('staff.search'),
      hint: t('staff.searchPlaceholder'),
      searchClear: t('staff.searchClear'),
      clear: t('staff.filtersClear'),
      noMatch: t('staff.noMatch'),
    },
    phone: onPhone,
    narrowed,
    alsoCleared: cleared(filters, criteria),
  });

  // Nobody yet: the list's heading and filters give way to the empty state, which carries the acts.
  const nobody = loaded.data !== null && everyone.length === 0;
  // A phone's list (the title row, the search and the filter drawer, the rows) once there are people; before that the page keeps its heading and the empty state's acts.
  const phoneList = onPhone && !nobody;
  // From a tablet's width a page of `size` rows, a page past the last read as the last; on a phone one list with no group heads, the first rows, more at each press of "more".
  const paged = pageOfRows(people, criteria.page, criteria.size);
  const rows = phoneList ? people.slice(0, rowsShown) : paged.rows;
  const pager = narrowing.pager(people.length, paged.page);
  // A pull checks the copy: its mark stays until the check ends. A check that is not a pull (the page's own, on opening) draws none.
  const pullMark = usePullMark(() => loaded.check(), phoneList, t('common.copyRefresh'));

  const canAdd = can(user, 'staff.canCreate');
  const addTo = `/staff/new${search}`;
  const add = canAdd && (
    <ActionButton meaning="main" to={addTo}>
      {t('staff.add')}
    </ActionButton>
  );
  // The root alone imports staff, as the import page's route checks (case-table row 4), and the button is drawn from a PC's width (`lg`, 75em) by the stylesheet, so no phone or tablet shows it and a PC never sees it appear (no one imports a file from a phone or a tablet; the page itself says so at its address).
  const importFile = user.root && (
    <ActionButton meaning="other" to="/staff/import" visibleFrom="lg">
      {t('staff.import')}
    </ActionButton>
  );
  const copyAge = loaded.checkedAt !== null && (
    <CopyAge
      checkedAt={loaded.checkedAt}
      failed={loaded.checkFailed}
      checking={loaded.checking}
      onRefresh={loaded.refresh}
      quiet={onPhone}
    />
  );

  const nobodyYet = (
    <>
      <StaffNobody
        phone={onPhone}
        canAdd={canAdd}
        addTo={addTo}
        importFile={importFile}
        onTemplate={user.root ? () => void saveStaffTemplate(setup, language) : undefined}
        // The hint speaks of departments and positions: a company with neither hears nothing of them.
        hintShown={user.root && page.staffSetupShown !== false && holdsUnits(setup)}
      />
      {onPhone && copyAge}
    </>
  );
  // The list at every width: a phone's plain rows in one group, a tablet's rows or a table of the page.
  const records = (
    <RecordList
      widths={widthKeep?.widths}
      onWidths={widthKeep?.keep}
      words={{
        name: t('staff.colPerson'),
        status: t('staff.colStatus'),
        acts: t('staff.colActs'),
        menu: t('person.moreActs'),
        call: t('staff.call'),
      }}
      nameControl={<SortHeading by="name" sort={criteria.sort} narrow={narrow} />}
      stickyName
      columns={staffColumns({ drawn, filters, sort: criteria.sort, narrow })}
      items={rows.map((person) =>
        staffRow(person, {
          user,
          setup,
          drawn,
          t,
          onQuick: quick.open,
          onOpen: openPage,
          onAct: openAct,
        }),
      )}
      groups={phoneList ? [{ key: 'all', keys: rows.map(({ id }) => id) }] : undefined}
      note={!phoneList && criteria.status === 'all' ? [t('staff.noteLeftLast')] : []}
    />
  );
  const phoneBody = (
    <Stack gap={0}>
      {pullMark}
      <StaffFilterDrawer
        filters={filters}
        lead={narrowing.searchBox}
        countOf={(choosing) => countWith(choosing(seen))}
        narrow={narrow}
      />
      {people.length === 0 ? (
        <StaffNoMatch
          status={seen.status}
          search={criteria.q.trim()}
          filtered={filtered}
          countOn={(status) => countWith({ status })}
          onShowOther={(side) => narrow({ status: side })}
          onClearSearch={narrowing.clearSearch}
          onClear={narrowing.clear}
        />
      ) : (
        records
      )}
      {rowsShown < people.length ? <StaffFoot>{pager}</StaffFoot> : null}
      {copyAge && (rowsShown < people.length ? copyAge : <StaffAge>{copyAge}</StaffAge>)}
    </Stack>
  );
  // A tick applies at once and is kept on this device. Unticking a column takes its filter with it, and the sort where it is the department's.
  const tick = (key: string, ticked: boolean) => {
    const next = choiceAfter(
      choice,
      table.columns.find((column) => column.key === key)!,
      ticked,
    );
    setChoice(next);
    page.shownColumns?.('staff').keep(next);
    if (!ticked) {
      const off =
        key === 'unit'
          ? criteria.sort?.by === 'unit'
            ? { sort: null }
            : undefined
          : filters.find((filter) => filter.key === key)?.choose([]);
      if (off) narrow(off);
    }
  };
  const reset = () => {
    setChoice({});
    page.shownColumns?.('staff').keep({});
  };
  const columnChoice = (
    <ColumnChoice
      words={{
        button: t('column.pick'),
        name: t('column.pickName'),
        reset: t('column.pickReset'),
      }}
      groups={ticksOf(table.columns, table.groups, drawn)}
      onTick={tick}
      onReset={choiceDiffers(table.columns, choice) ? reset : undefined}
    />
  );
  const wideBody = (
    <>
      <Stack gap="xs">
        {narrowing.bar(barFilters(filters, wide, narrow), columnChoice)}
        {!wide && <StaffFilterChips filters={filters} sort={criteria.sort} narrow={narrow} />}
      </Stack>
      {people.length > 0 ? (
        records
      ) : narrowed ? (
        narrowing.noMatch
      ) : (
        <StaffSide phone={false} status={seen.status} />
      )}
      {people.length > 0 && pager}
    </>
  );

  return (
    <PageShell
      title={t('staff.title')}
      status={loaded.status}
      onRetry={loaded.reload}
      head={
        onPhone ? (
          <ListTitleRow
            title={t('staff.title')}
            add={add ? { label: t('staff.add'), to: addTo } : undefined}
          />
        ) : undefined
      }
      actions={
        <ActionRow>
          {copyAge}
          {!nobody && importFile}
          {!nobody && add}
        </ActionRow>
      }
    >
      {deleted !== undefined && (
        <FormMessage kind="saved">{t('staff.deleted', { name: deleted })}</FormMessage>
      )}
      {made === 'none' && <FormMessage kind="info">{t('firstSetup.nothingMade')}</FormMessage>}
      {made !== undefined && made !== 'none' && !noticeShut && (
        <MadeNotice made={made} onClose={() => setNoticeShut(true)} />
      )}
      {saved !== undefined && saved.named > 0 && (
        <FormMessage kind="saved">
          {t(saved.named === 1 ? 'staffNames.savedOne' : 'staffNames.saved', {
            count: saved.named,
          })}
        </FormMessage>
      )}
      {saved !== undefined && saved.skipped > 0 && (
        <FormMessage kind="info">
          {t(saved.skipped === 1 ? 'staffNames.skippedOne' : 'staffNames.skipped', {
            count: saved.skipped,
          })}
        </FormMessage>
      )}
      <SetupReminder
        page={page}
        setup={setup}
        people={everyone}
        hidden={!loaded.data || Object.keys(carried).length > 0}
      />
      {nobody ? nobodyYet : onPhone ? phoneBody : wideBody}
      {shown && (
        <QuickView
          page={page}
          doc={shown}
          setup={setup}
          onClose={quick.close}
          onAct={(act) => {
            quick.close();
            if (act === 'open') openPage(shown.employee.id);
            else if (act === 'edit') openPage(shown.employee.id, true);
            else openAct(shown.employee.id, act);
          }}
        />
      )}
      {adding && <AddPersonDialog page={page} onClose={() => void navigate(`/staff${search}`)} />}
      {asked && (
        <PersonActDialog
          act={asked.act}
          doc={asked.doc}
          page={page}
          onClose={() => setDialog(null)}
          onChanged={(_, next) => putPerson(client, next)}
          onConflict={(theirs) => putDoc(client, 'staff', theirs)}
          onGiven={() => undefined}
        />
      )}
    </PageShell>
  );
}

/** What the first setup made, said once above the list: the departments and the people, and where the people are named; with no people, the departments alone. The cross closes it, and that is all it does. */
function MadeNotice({
  made,
  onClose,
}: {
  made: { departments: number; people: number };
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const departments = t(
    made.departments === 1 ? 'firstSetup.departmentsOfOne' : 'firstSetup.departmentsOf',
    {
      count: made.departments,
    },
  );
  if (made.people === 0) {
    return (
      <FormMessage kind="saved" onClose={onClose}>
        {t('firstSetup.madeDepartments', { departments })}
      </FormMessage>
    );
  }
  return (
    <FormMessage
      kind="saved"
      title={t('firstSetup.made', {
        departments,
        staff: t('firstSetup.staffOf', { count: made.people }),
      })}
      onClose={onClose}
      act={
        <ActionButton meaning="other" to="/staff/names">
          {t('firstSetup.nameThem')}
        </ActionButton>
      }
    >
      {t('firstSetup.madeNext')}
    </FormMessage>
  );
}

/** Adding a person, from the address `/staff/new`: the list with the add dialog open over it, so a link keeps working and closing the dialog returns to the list as it was narrowed. Someone who may add but not see the staff gets the dialog over an empty page, which they leave for the first page they have. */
export function StaffAddPage(page: PageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  if (can(page.user, 'staff.canView')) return <StaffListPage {...page} adding />;
  return (
    <PageShell title={t('staff.title')} status="ready">
      <AddPersonDialog page={page} onClose={() => void navigate('/')} />
    </PageShell>
  );
}
