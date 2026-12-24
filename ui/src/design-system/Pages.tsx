import {
  FileInput,
  Group,
  Paper,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  Box,
} from '@mantine/core';
import { PasswordBox } from '../components/atoms/PasswordBox';
import {
  IconBuildingStore,
  IconFingerprint,
  IconKey,
  IconLockOpen,
  IconLogin,
  IconNote,
  IconPackage,
  IconPhone,
  IconPlus,
  IconQrcode,
  IconSend,
  IconTrash,
  IconUser,
} from '@tabler/icons-react';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  avatarLetters,
  colourSlotOfName,
  type CustomerDoc,
  type CustomField,
  type EmployeeDoc,
  NO_FIELDS,
  type PasskeyItem,
  type ProductDoc,
  type StaffSetup,
  staffConfig,
  STARTING_SHOWN,
  ALL_SHOWN,
} from '@credo/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { ActionButton } from '../components/atoms/ActionButton';
import { AddAct } from '../components/molecules/AddAct';
import { QuickActs, type QuickAct } from '../components/atoms/QuickActs';
import { type EditAct, RecordActs } from '../components/molecules/RecordActs';
import type { RecordCard } from '../components/organisms/PageHeader';
import { SaveMessage } from '../components/organisms/SaveMessage';
import { PersonPermissions } from '../parts/PersonPermissions';
import { HistoryView } from '../parts/PersonHistory';
import { PersonProfile } from '../parts/PersonProfile';
import { PersonSignIn } from '../parts/PersonSignIn';
import { useCodeBox } from '../parts/useCodeBox';
import type { PageProps } from '../page';
import { type Draft, draftOf } from '../profileDraft';
import { makeQueryClient } from '../queries';
import { usePhone } from '../usePhone';
import { PersonAvatar } from '../components/atoms/PersonAvatar';
import { UnitWords } from '../components/atoms/UnitWords';
import { MenuRow } from '../components/atoms/MenuRow';
import { StatusBadge, type Status } from '../components/atoms/StatusBadge';
import { ActionRow } from '../components/atoms/ActionRow';
import { CopyText } from '../components/molecules/CopyText';
import { DataTable } from '../components/molecules/DataTable';
import { DetailField } from '../components/molecules/DetailField';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { PageHeader } from '../components/organisms/PageHeader';
import { PageTabs } from '../components/organisms/PageTabs';
import { SaveBar } from '../components/organisms/SaveBar';
import { PageState } from '../components/organisms/PageState';
import { Panel } from '../components/organisms/Panel';
import { shownDay } from '../day';
import { cellsOf, type ListKind, type Shown, textIn } from '../listSheet';
import { priceOf, useMoney } from '../number';
import { RecordLines } from '../components/organisms/RecordLines';
import { useEditingLines, useSampleLines } from './LinesStates';
import { KindRecords } from '../parts/KindRecords';
import { kindTable } from '../parts/kindTable';
import { drawnColumns } from '../listColumns';
import { PasskeyList } from '../parts/PasskeyList';
import { BrandPreview } from '../parts/BrandPreview';
import { IconPreview } from '../parts/IconPreview';
import { IdentityFields } from '../parts/IdentityFields';
import { PictureField } from '../parts/PictureField';
import { FieldPair } from '../parts/DetailCards';

import { PageShell } from '../parts/PageShell';
import { OrderSample } from './OrderPhoneSample';
import { DAY, NUMBER, totalOf } from './noteSample';
import { Settings } from '../parts/Settings';
import { CustomerForm } from '../parts/CustomerForm';
import { ListSettings } from '../parts/ListSettings';
import { ProductForm } from '../parts/ProductForm';
import { QuantityBox } from '../parts/QuantityBox';
import { RecordPicker } from '../parts/RecordPicker';
import { CustomerBlock, MovePanel } from '../parts/OrderParts';
import { OwnHead } from '../parts/OwnHead';
import { MenuGroup } from '../components/atoms/MenuGroup';
import { PricesAsk } from '../parts/PricesAsk';
import { PricesPage, ReconcilePage, StockPage } from '../parts/PricesPage';
import { SettingsLanding } from '../parts/SettingsLanding';
import { settingsAddress } from '../settingsGroups';
import { RecordSections, SectionCard } from '../components/organisms/SectionCard';
import {
  addDays,
  drawIcon,
  MAX_LOGO_BYTES,
  phoneShown,
  PICTURE_KINDS,
  type PictureKind,
  type Pictures,
  pngOf,
  storedDeflate,
  type TenantConfig,
} from '@credo/shared';
import { FilterBar } from './Fields';
import { PhoneStaffList } from './PhoneParts';
import { SheetSample, StaffRecords } from './StaffRecords';
import { WaitingRows } from './SignUpStates';
import { ColourButtons } from '../parts/ColourButtons';
import { CompanyListSample } from './CompanyListSample';
import { PALETTES } from './palettes';
import { PICTURE, PICTURE_ON_COLOUR } from './Photos';
import { DangerZone } from '../components/organisms/DangerZone';
import { InPlace } from './InPlace';
import { NOTHING, SAMPLES, useLanguage, SAMPLE_SLOT } from './samples';
import { spokenName } from '../staffNames';
import { ICON_SIZES, TONES, TYPE } from './tokens';

/** The office's delivery request on a phone, from the screen's own parts: the way back over the card (the day its line, no code), the call under it, the driver as a field and the order it came from as one press (an open register row with no head), then the customer and the goods each a fold with its grey line, the cancel the register's red row. The width is the frame's own. */
function OfficeRequestSample() {
  const { t, i18n } = useTranslation();
  const language = useLanguage();
  const words = SAMPLES[language];
  const money = useMoney();
  const sample = useSampleLines();
  const collect = t('orders.collect', {
    total: t('orders.money', { amount: priceOf(totalOf(language), language) }),
  });
  const acts: QuickAct[] = [
    {
      key: 'call',
      label: t('staff.call'),
      icon: <IconPhone size={ICON_SIZES.button} />,
      href: `tel:${words.phone.replace(/\s/g, '')}`,
      only: 'phone',
    },
  ];
  return (
    <Stack p="md">
      <PageShell
        title={t('orders.requestTitle', { number: NUMBER })}
        back={{ href: '#', children: t('reconcile.back') }}
        card={{
          words: t('orders.forDay', { day: shownDay(DAY, i18n.language as 'vi' | 'en') }),
          parent: t('nav.short.deliveries'),
        }}
        recordStatus="waiting"
        status="ready"
      >
        <QuickActs label={t('orders.requestActs')} acts={acts} />
        <SectionCard fold bare title={t('orders.driver')}>
          <DetailField label={t('orders.driver')} value={words.people[1].name} />
          <MenuRow inset to="/48b74d079/gallery/pages" line="DH-261216-001">
            {t('orders.fromOrder')}
          </MenuRow>
        </SectionCard>
        <SectionCard fold title={t('orders.customer')} line={words.people[0].name}>
          <CustomerBlock
            customer={{
              id: 'sample',
              code: 'KH-0001',
              name: words.people[0].name,
              extra: { phone: words.phone, address: words.shopAddress },
            }}
          />
        </SectionCard>
        <SectionCard fold title={t('orders.lines')} line={collect}>
          <RecordLines
            headings={{
              product: t('orders.product'),
              unit: t('orders.unit'),
              price: t('orders.price'),
              quantity: t('orders.quantity'),
              amount: t('orders.amount'),
            }}
            lines={sample.lines}
            total={{ label: t('orders.total'), amount: money(sample.total) }}
          />
        </SectionCard>
        <MovePanel
          title={t('orders.moveDay')}
          label={t('orders.moveDayLabel')}
          minDay={DAY}
          maxDay={addDays(DAY, 60)}
          current={DAY}
          day={DAY}
          busy={false}
          onDay={NOTHING}
          onMove={NOTHING}
        />
        <DangerZone
          collapsible
          rows={[
            {
              title: t('orders.cancelRequest'),
              line: t('orders.cancelRequestText'),
              icon: <IconTrash size={ICON_SIZES.field} />,
              onAct: NOTHING,
            },
          ]}
        />
      </PageShell>
    </Stack>
  );
}

/** The office's request on a phone: its own state, spread at the end of the record page's. */
const OfficeRequestStates = [
  {
    name: 'A delivery request on a phone',
    node: <OfficeRequestSample />,
    phone: true as const,
  },
];

/** A customer the list page's samples hold: its code, and the words of the sample people. */
function customersOf(language: 'vi' | 'en') {
  const words = SAMPLES[language];
  return words.people.map((person, index) => ({
    id: `c${index + 1}`,
    code: `KH-00${index + 1}`,
    name: person.name,
    phone: person.phone,
    address: words.shopAddress,
    own: index === 1 ? {} : { group: ['dealer', 'contractor', 'retail'][index % 3] },
  }));
}

/** The products the list page's samples hold, as the list's cells show them in the picked language: a code, a name, a unit, a price and the stock. */
function productsOf(language: 'vi' | 'en') {
  const sample = (
    id: string,
    name: string,
    unit: string,
    price: number,
    stocked: boolean,
    brand?: string,
  ) => ({
    v: 'sample',
    record: { id, code: `VT-00${id}`, name, unit, price, stocked, extra: brand ? { brand } : {} },
  });
  return cellsOf(
    'products',
    {
      records: [
        sample('1', 'Xi măng PCB40', 'bao', 95000, true, 'Hà Tiên'),
        sample('2', 'Sơn nước ngoại thất 18 L', 'thùng', 1890000, true),
        sample('3', 'Gạch ốp lát 60×60', 'hộp', 320000, false, 'Dulux'),
      ],
    },
    language,
  );
}

/** The acts beside a list's title: the import the other, the add the main, unless the page's empty state holds the add. */
function ListActs({ kind, add }: { kind: ListKind; add: boolean }) {
  const { t } = useTranslation();
  return (
    <ActionRow>
      <ActionButton meaning="other" to={`/${kind}/import`}>
        {t('lists.import')}
      </ActionButton>
      {add && (
        <ActionButton meaning="main" to={`/${kind}/new`}>
          {t(`lists.${kind}.newButton`)}
        </ActionButton>
      )}
    </ActionRow>
  );
}

/** The list page as the customers' list draws it, in the state the load is in: the records in `KindRecords` (`own`: with the company's own fields marked for the list as columns after the address), none said by PageState with its add, or the load's loading and failed. */
function ListState({
  state,
  kind = 'customers',
}: {
  state: 'list' | 'own' | 'empty' | 'loading' | 'failed';
  kind?: ListKind;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const own = state === 'own' ? KIND_SAMPLES[kind].fields : [];
  const { columns } = kindTable({ kind, fields: own, language, t });
  return (
    <Stack p="md">
      <PageShell
        title={t(`nav.${kind}`)}
        actions={<ListActs kind={kind} add={state !== 'empty'} />}
        status={state === 'loading' || state === 'failed' ? state : 'ready'}
      >
        {state === 'empty' ? (
          <PageState
            state="empty"
            add={
              <ActionButton meaning="main" to={`/${kind}/new`}>
                {t(`lists.${kind}.newButton`)}
              </ActionButton>
            }
          >
            {t(`lists.${kind}.empty`)}
          </PageState>
        ) : (
          <KindRecords
            kind={kind}
            rows={KIND_SAMPLES[kind].rows(language)}
            mayEdit
            sort={null}
            onSort={NOTHING}
            columns={drawnColumns(columns, {}, [])}
          />
        )}
      </PageShell>
    </Stack>
  );
}

type Staffer = { id: string; code: string; name: string; phone: string; status: Status };

/** The people a staff list draws, each with the status its chip shows. */
function staffOf(language: 'vi' | 'en') {
  const words = SAMPLES[language];
  return words.people.map((person, index): Staffer => ({
    id: `s${index + 1}`,
    code: `NV-00${index + 1}`,
    name: person.name,
    phone: person.phone,
    status: index === 2 ? 'inactive' : 'active',
  }));
}

/** The staff list filtered to one status: the filter bar over the table, its status a chip column. */
function Filtered() {
  const { t } = useTranslation();
  const language = useLanguage();
  const people = staffOf(language).filter((person) => person.status === 'active');
  return (
    <Stack p="md">
      <PageShell
        title={t('staff.title')}
        status="ready"
        actions={
          <ActionRow>
            <ActionButton meaning="other" to="/staff/import">
              {t('staff.import')}
            </ActionButton>
            <ActionButton meaning="main" to="/staff/new">
              {t('staff.add')}
            </ActionButton>
          </ActionRow>
        }
      >
        <FilterBar />
        <DataTable
          columns={[
            { heading: t('staff.colName') },
            { heading: t('staff.colCode') },
            { heading: t('staff.colPhone') },
            { heading: t('staff.colStatus') },
          ]}
          rows={people.map((person) => ({
            key: person.id,
            cells: [person.name, person.code, person.phone, <StatusBadge status={person.status} />],
          }))}
        />
      </PageShell>
    </Stack>
  );
}

/** The staff list as the staff page draws it: the title, the filters, the records at the width of the frame it stands in (the table, the rows or the cards) with the note under them, and the quick view over it when `quickView` says so. */
function StaffList({ quickView }: { quickView?: boolean }) {
  const { t } = useTranslation();
  return (
    <Stack p="md">
      <PageShell
        title={t('staff.title')}
        status="ready"
        actions={
          <ActionRow>
            <ActionButton meaning="other" to="/staff/import">
              {t('staff.import')}
            </ActionButton>
            <ActionButton meaning="main" to="/staff/new">
              {t('staff.add')}
            </ActionButton>
          </ActionRow>
        }
      >
        <FilterBar />
        <StaffRecords />
        {quickView && <SheetSample openAtStart />}
      </PageShell>
    </Stack>
  );
}

/** The list page's sixteen states: a list, filtered with a status, empty, loading, failed, the staff list as a table with its quick acts, as rows, with its quick view open and, on a phone, from the phone's parts (the title row, the status switch with its counts, the chips and the grouped rows), then the console's list of companies waiting for approval and a refusal asked. */
export const ListPageStates = [
  { name: 'A list', node: <ListState state="list" />, pc: true as const },
  { name: 'Filtered, with a status', node: <Filtered />, pc: true as const },
  { name: 'Empty', node: <ListState state="empty" />, pc: true as const },
  { name: 'Loading', node: <ListState state="loading" />, pc: true as const },
  { name: 'Failed', node: <ListState state="failed" />, pc: true as const },
  { name: 'Staff, quick acts', node: <StaffList />, pc: true as const },
  { name: 'Staff, rows', node: <StaffList />, tablet: true as const },
  { name: 'Staff, quick view open', node: <StaffList quickView />, pc: true as const },
  { name: 'At the phone', node: <PhoneStaffList />, phone: true as const },
  { name: 'Waiting for approval', node: <WaitingRows />, pc: true as const },
  { name: 'A refusal asked', node: <WaitingRows asked />, pc: true as const },
  { name: 'An approval made', node: <WaitingRows approved />, pc: true as const },
  { name: 'Customers, rows', node: <ListState state="list" />, tablet: true as const },
  { name: 'Customers, own columns', node: <ListState state="own" />, pc: true as const },
  { name: 'Products', node: <ListState state="list" kind="products" />, pc: true as const },
  {
    name: 'Products, rows',
    node: <ListState state="list" kind="products" />,
    tablet: true as const,
  },
  {
    name: 'Products, own columns',
    node: <ListState state="own" kind="products" />,
    pc: true as const,
  },
];

/** The customer a record page's sample reads, its own values: a code, a name, a number, an address and a note. */
const SAMPLE_CUSTOMER: CustomerDoc = {
  v: 'sample',
  record: {
    id: 'sample-customer',
    code: 'KH-003',
    name: 'Anh Tuấn, thầu xây nhà',
    extra: {
      phone: '0908220003',
      address: '25 Lê Lợi, Gò Vấp',
      note: 'Giao sau 15 giờ, gọi trước khi đến.',
      group: 'dealer',
    },
  },
};

/** The company's own fields of its customers a record page's sample draws: a choice with a value, and a text with none. */
const SAMPLE_OWN_FIELDS: CustomField[] = [
  {
    key: 'group',
    label: { vi: 'Nhóm khách hàng', en: 'Customer group' },
    kind: 'choice',
    options: [
      { value: 'dealer', label: { vi: 'Đại lý', en: 'Dealer' } },
      { value: 'contractor', label: { vi: 'Nhà thầu', en: 'Contractor' } },
      { value: 'retail', label: { vi: 'Khách lẻ', en: 'Retail' } },
    ],
    inList: true,
  },
  {
    key: 'taxId',
    label: { vi: 'Mã số thuế', en: 'Tax id' },
    kind: 'text',
    options: [],
    inList: false,
  },
];

/** The product a record page's sample reads, its own values: a code, a name, a unit, a price, the stock and a note. */
const SAMPLE_PRODUCT: ProductDoc = {
  v: 'sample',
  record: {
    id: 'sample-product',
    code: 'VT-006',
    name: 'Sơn nước ngoại thất 18 L',
    unit: 'thùng',
    price: 1890000,
    stocked: true,
    extra: { note: 'Hàng nặng, cần xe có nâng.' },
  },
};

/** The company's own fields of its products a record page's sample draws (the demo's two): a text shown in the list and a number. */
const SAMPLE_PRODUCT_FIELDS: CustomField[] = [
  {
    key: 'brand',
    label: { vi: 'Thương hiệu', en: 'Brand' },
    kind: 'text',
    options: [],
    inList: true,
  },
  {
    key: 'weight',
    label: { vi: 'Khối lượng (kg)', en: 'Weight (kg)' },
    kind: 'number',
    options: [],
    inList: false,
  },
];

/** The product of the sample above holding values for those fields. */
const SAMPLE_PRODUCT_OWN: ProductDoc = {
  ...SAMPLE_PRODUCT,
  record: { ...SAMPLE_PRODUCT.record, extra: { ...SAMPLE_PRODUCT.record.extra, brand: 'Dulux' } },
};

/** What the list and record samples differ by in each list kind, one record keyed by the kind: the rows and the company's own fields of its list, the record its page reads, the subtitle under the name, and the form drawn for it. A kind added to `LISTS` without an entry is a type error. */
const KIND_SAMPLES: Record<
  ListKind,
  {
    rows: (language: 'vi' | 'en') => Shown[];
    fields: CustomField[];
    record: { code: string; name: string };
    subtitle: string;
    form: (given: {
      editing: boolean;
      reader?: boolean;
      own?: boolean;
      danger: ReactNode;
      onUndo: () => void;
    }) => ReactNode;
  }
> = {
  customers: {
    rows: customersOf,
    fields: SAMPLE_OWN_FIELDS,
    record: SAMPLE_CUSTOMER.record,
    subtitle: `${SAMPLE_CUSTOMER.record.code} · ${phoneShown(textIn(SAMPLE_CUSTOMER.record.extra['phone']))}`,
    form: ({ editing, reader, danger, onUndo }) => (
      <CustomerForm
        key={String(editing)}
        doc={SAMPLE_CUSTOMER}
        fields={SAMPLE_OWN_FIELDS}
        editing={editing && !reader}
        saving={false}
        danger={danger}
        onUndo={onUndo}
        onSave={NOTHING}
      />
    ),
  },
  products: {
    rows: productsOf,
    fields: SAMPLE_PRODUCT_FIELDS,
    record: SAMPLE_PRODUCT.record,
    subtitle: SAMPLE_PRODUCT.record.code,
    form: ({ editing, reader, own, danger, onUndo }) => (
      <ProductForm
        key={String(editing)}
        doc={own ? SAMPLE_PRODUCT_OWN : SAMPLE_PRODUCT}
        fields={own ? SAMPLE_PRODUCT_FIELDS : []}
        editing={editing && !reader}
        saving={false}
        danger={danger}
        onUndo={onUndo}
        onSave={NOTHING}
      />
    ),
  },
};

/** A customer's or a product's page as the app draws it, from the forms themselves: the staff's page, read first at every width, "Sửa" beside the name (the pencil on a phone; the call is the number's own in the contact row), the note and the danger zone at the side, boxes only after "Sửa" and its undo "Hủy"; one who may not change the record reads it with no "Sửa". The pencil and "Hủy" work. */
function RecordListSample({
  kind,
  editing: start,
  danger,
  reader,
  own,
}: {
  kind: ListKind;
  /** A product with the company's own fields after its note. */
  own?: boolean;
  editing: boolean;
  /** The page of someone who may not change the record: it reads, with no "Sửa". */
  reader?: boolean;
  /** The page of someone who holds the delete right: the danger zone at its end, with the one red act. */
  danger?: boolean;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(start);
  const sample = KIND_SAMPLES[kind];
  const head = sample.record;
  const edit: EditAct = {
    editing,
    edit: t('person.edit'),
    stop: t('person.stopEdit'),
    onEdit: () => setEditing(true),
    onStop: () => setEditing(false),
  };
  const card: RecordCard = {
    code: head.code,
    parent: t(`nav.${kind}`),
    edit: reader ? undefined : edit,
  };
  const zone = danger ? (
    <DangerZone
      collapsible
      rows={[
        {
          title: t(`lists.${kind}.delete`),
          icon: <IconTrash size={ICON_SIZES.field} />,
          onAct: NOTHING,
        },
      ]}
    />
  ) : undefined;
  return (
    <Stack p="md" maw={960}>
      <PageShell
        title={head.name}
        subtitle={sample.subtitle}
        actions={reader ? undefined : <RecordActs acts={[]} edit={edit} />}
        back={{ href: '#', children: t(`lists.${kind}.back`) }}
        card={card}
        status="ready"
      >
        <RecordSections editing={editing} nothing={t('person.nothingYet')}>
          {sample.form({
            editing,
            reader,
            own,
            danger: editing ? undefined : zone,
            onUndo: () => setEditing(false),
          })}
        </RecordSections>
      </PageShell>
    </Stack>
  );
}

/** The customer's and the product's pages: each read first, then with its boxes open after "Sửa"; a product with the company's own fields; a product read by someone who may not change it. */
const RecordListStates = [
  {
    name: 'A customer on a phone',
    node: <RecordListSample kind="customers" editing={false} />,
    phone: true as const,
  },
  {
    name: 'A product on a phone',
    node: <RecordListSample kind="products" editing={false} />,
    phone: true as const,
  },
  {
    name: 'A product being edited on a phone',
    node: <RecordListSample kind="products" editing />,
    phone: true as const,
  },
  {
    name: 'A product read by someone who may not change it',
    node: <RecordListSample kind="products" editing={false} reader />,
    pc: true as const,
  },
  {
    name: 'A customer being edited',
    node: <RecordListSample kind="customers" editing />,
    pc: true as const,
  },
  {
    name: 'A product being edited',
    node: <RecordListSample kind="products" editing />,
    pc: true as const,
  },
  {
    name: 'A product with the company’s own fields after its note',
    node: <RecordListSample kind="products" editing={false} own />,
    pc: true as const,
  },
  {
    name: 'A customer read, with the company’s own fields at the side',
    node: <RecordListSample kind="customers" editing={false} />,
    pc: true as const,
  },
];

/** The form page as the staff member's add draws it: the way back above the title, fields in titled blocks two a row, one main at the foot; `refused` adds a whole-form message above the blocks and the code's refusal on its field. */
function NewRecord({ refused }: { refused: boolean }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack p="md">
      <PageShell
        title={t('addPerson.title')}
        status="ready"
        back={{ href: '/staff', children: t('staff.back') }}
      >
        <Stack gap="lg">
          {refused && <FormMessage kind="error">{t('addPerson.failed')}</FormMessage>}
          <SectionCard icon={<IconUser size={ICON_SIZES.inline} />} title={t('addPerson.basic')}>
            <FieldPair>
              <TextInput label={t('addPerson.name')} required defaultValue={words.person} />
              <TextInput label={t('addPerson.shortName')} defaultValue={words.shortName} />
              <TextInput
                label={t('addPerson.code')}
                error={refused && t('addPerson.codeInvalid')}
                defaultValue={refused ? '!' : ''}
              />
              <Select
                label={t('addPerson.department')}
                searchable
                data={[t('staff.noDepartment'), words.departmentValue]}
                defaultValue={t('staff.noDepartment')}
              />
            </FieldPair>
          </SectionCard>
          <SectionCard
            icon={<IconPhone size={ICON_SIZES.inline} />}
            title={t('addPerson.contacts')}
          >
            <FieldPair>
              <TextInput label={t('addPerson.phone')} type="tel" defaultValue={words.phone} />
              <TextInput label={t('addPerson.personalPhone')} type="tel" />
            </FieldPair>
          </SectionCard>
          <SectionCard icon={<IconNote size={ICON_SIZES.inline} />} title={t('addPerson.noteCard')}>
            <Textarea label={t('addPerson.note')} />
          </SectionCard>
          <ActionButton meaning="main" submit>
            {t('addPerson.submit')}
          </ActionButton>
        </Stack>
      </PageShell>
    </Stack>
  );
}

/** A form of one block, as the own password's: the head the own pages share, the words under it, the block's fields, one main. */
function OneBlock() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack p="md" gap="md" maw={560}>
      <OwnHead title={t('ownPassword.title')} parent="profile" />
      <Text c="dimmed">{t('ownPassword.text')}</Text>
      <Paper withBorder p="md">
        <Stack gap="sm">
          <PasswordBox label={t('ownPassword.current')} defaultValue={words.secretValue} />
          <PasswordBox label={t('ownPassword.new')} description={words.passwordHint} />
          <PasswordBox label={t('ownPassword.again')} />
          <ActionButton meaning="main" submit>
            {t('ownPassword.submit')}
          </ActionButton>
        </Stack>
      </Paper>
    </Stack>
  );
}

/** What the add made: the message, the credentials read-only in their block, the main to open it. */
function Made() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  return (
    <Stack p="md">
      <PageShell title={t('addPerson.madeTitle')} status="ready">
        <Stack gap="lg">
          <FormMessage kind="success">{t('addPerson.madeIntro')}</FormMessage>
          <SectionCard
            icon={<IconLogin size={ICON_SIZES.inline} />}
            title={t('addPerson.madeCard')}
          >
            <FieldPair>
              <TextInput label={t('addPerson.signInName')} value={words.codeValue} readOnly />
              <TextInput label={t('addPerson.firstPassword')} value={words.secretValue} readOnly />
            </FieldPair>
          </SectionCard>
          <Stack gap="xs" align="flex-start">
            <ActionButton meaning="main" to="/staff/s1">
              {t('addPerson.open')}
            </ActionButton>
            <ActionButton meaning="other" to="/staff/new">
              {t('addPerson.another')}
            </ActionButton>
          </Stack>
        </Stack>
      </PageShell>
    </Stack>
  );
}

/** The form page's four states: a new record, refused, one block, and made. */
export const FormPageStates = [
  { name: 'A new record', node: <NewRecord refused={false} /> },
  { name: 'Refused', node: <NewRecord refused /> },
  { name: 'One block', node: <OneBlock /> },
  { name: 'Made', node: <Made /> },
];

const IMPORT_ROWS = [
  { line: 2, person: 0, ready: true },
  { line: 3, person: 1, ready: true },
  { line: 4, person: 2, ready: false },
];

/** Choose, as the import draws its first step: the words under the title, the template, the file field and the one main. */
function Choose() {
  const { t } = useTranslation();
  return (
    <Stack p="md" gap="lg">
      <PageHeader title={t('import.title')} />
      <Panel>
        <Stack gap="lg">
          <Stack gap="xs" align="flex-start">
            <ActionButton meaning="other">{t('import.template')}</ActionButton>
          </Stack>
          <FileInput
            accept=".xlsx,.csv"
            label={t('import.file')}
            fileInputProps={{ 'aria-label': t('import.file') }}
            placeholder={t('import.pickFile')}
          />
          <Text>{t('import.chosen', { name: 'staff.xlsx' })}</Text>
          <ActionButton meaning="main">{t('import.read')}</ActionButton>
        </Stack>
      </Panel>
    </Stack>
  );
}

/** The preview, as the import draws its second step: what will be added counted, each row's result in the tone of its meaning, the one main to add them. */
function Preview() {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const held = IMPORT_ROWS.filter((row) => row.ready).length;
  return (
    <Stack p="md" gap="lg">
      <PageHeader title={t('import.previewTitle')} />
      <Text>
        {t('import.summary', {
          held,
          total: IMPORT_ROWS.length,
          refused: IMPORT_ROWS.length - held,
        })}
      </Text>
      <DataTable
        columns={[
          { heading: t('import.colRow'), number: true },
          { heading: t('staff.colName') },
          { heading: t('import.colResult') },
        ]}
        rows={IMPORT_ROWS.map((row) => ({
          key: String(row.line),
          cells: [
            row.line,
            words.people[row.person].name,
            row.ready ? (
              <Text key="result" c={TONES.success}>
                {t('import.willAdd')}
              </Text>
            ) : (
              <Text key="result" c={TONES.danger}>
                {t('import.refusedDepartment', { name: words.departmentValue })}
              </Text>
            ),
          ],
        }))}
      />
      <ActionRow>
        <ActionButton meaning="main">{t('import.add', { count: held })}</ActionButton>
        <ActionButton meaning="other">{t('import.another')}</ActionButton>
      </ActionRow>
    </Stack>
  );
}

/** Done, as the import draws its last step: what was added, what was skipped, and the one main back to the list. */
function ImportDone() {
  const { t } = useTranslation();
  return (
    <Stack p="md" gap="lg">
      <PageHeader title={t('import.doneTitle')} />
      <FormMessage kind="success">{t('import.doneAdded', { count: 2 })}</FormMessage>
      <FormMessage kind="warning">{t('import.doneRefused', { count: 1 })}</FormMessage>
      <Text>{t('import.doneSignIn')}</Text>
      <ActionRow>
        <ActionButton meaning="main" to="/staff">
          {t('staff.back')}
        </ActionButton>
      </ActionRow>
    </Stack>
  );
}

/** The import page's three states: choose, the preview, and done. */
export const ImportPageStates = [
  { name: 'Choose', node: <Choose /> },
  { name: 'The preview', node: <Preview /> },
  { name: 'Done', node: <ImportDone /> },
];

/** The phone's More as the company's menu draws it: the pages its bar leaves out in one group of plain rows when there are any, then the person's own link and sign-out last in another, each a row. */
function MenuPage({ others }: { others: boolean }) {
  const { t } = useTranslation();
  return (
    <Stack p="md" gap="md">
      <PageHeader title={t('nav.more')} level="list" />
      {others && (
        <MenuGroup>
          <MenuRow icon={IconBuildingStore} to="/customers">
            {t('nav.customers')}
          </MenuRow>
          <MenuRow icon={IconPackage} to="/products">
            {t('nav.products')}
          </MenuRow>
        </MenuGroup>
      )}
      <MenuGroup>
        <MenuRow to="/me">{t('user.profile')}</MenuRow>
      </MenuGroup>
      <MenuGroup>
        <MenuRow>{t('user.signOut')}</MenuRow>
      </MenuGroup>
    </Stack>
  );
}

/** The menu page's two states, both at the phone's width: the company's More, and More with no other pages. */
export const MenuPageStates = [
  { name: 'The company’s More', node: <MenuPage others />, phone: true as const },
  { name: 'No other pages', node: <MenuPage others={false} />, phone: true as const },
];

/** The company and its code the confirm page's samples name: the gallery's own, no real client's. */
const CLIENT_CODE = 'sample-shop';
/** A one-time password the made state shows once: made up for the sample. */
const MADE_PASSWORD = 'k7Tq-92xv-Lm4d';

/** The confirm page before the act: what will happen first, the standing warning at a delete, the code to type, then the last press and the way back. */
function Confirm({ erase }: { erase: boolean }) {
  const { t } = useTranslation();
  const { shop } = SAMPLES[useLanguage()];
  const [typed, setTyped] = useState('');
  return (
    <Stack p="md" gap="lg">
      <PageShell
        title={t(erase ? 'operator.deleteCompany' : 'operator.rootPassword')}
        subtitle={erase ? undefined : t('operator.rootIntro', { name: shop })}
        back={{ href: '#', children: t('nav.clients') }}
        status="ready"
      >
        {erase && (
          <FormMessage kind="error" standing title={t('operator.undoneTitle')}>
            {t('operator.deleteClientIntro', { name: shop })}
          </FormMessage>
        )}
        <Panel>
          <Stack gap="lg">
            <TextInput
              label={t(erase ? 'operator.deleteClientCodeLabel' : 'operator.rootCodeLabel')}
              description={t(erase ? 'operator.deleteClientCodeHint' : 'operator.rootCodeHint', {
                code: CLIENT_CODE,
              })}
              autoCapitalize="none"
              autoComplete="off"
              required
              value={typed}
              onChange={(event) => setTyped(event.currentTarget.value)}
            />
            <Text {...TYPE.caption}>{t('passkey.willAsk')}</Text>
            <ActionRow>
              <ActionButton meaning="other" to="/operator/clients">
                {t('parts.cancel')}
              </ActionButton>
              <ActionButton
                meaning={erase ? 'danger' : 'main'}
                submit
                disabled={erase && typed !== CLIENT_CODE}
              >
                {t(erase ? 'operator.deleteClientMake' : 'operator.rootSet')}
              </ActionButton>
            </ActionRow>
          </Stack>
        </Panel>
      </PageShell>
    </Stack>
  );
}

/** The confirm page after the act: the success, the made value in its framed card, large, with the copy button at the row’s end, and the way back. */
function ConfirmMade() {
  const { t } = useTranslation();
  return (
    <Stack p="md" gap="lg">
      <PageShell
        title={t('operator.rootMadeTitle')}
        back={{ href: '#', children: t('nav.clients') }}
        status="ready"
      >
        <FormMessage kind="success">{t('operator.rootMadeIntro')}</FormMessage>
        <Panel>
          <CopyText
            value={MADE_PASSWORD}
            label={t('operator.copy')}
            about={t('operator.rootMadePassword')}
            field={t('operator.rootMadePassword')}
          />
        </Panel>
        <ActionRow>
          <ActionButton meaning="main" to="/operator/clients">
            {t('operator.back')}
          </ActionButton>
        </ActionRow>
      </PageShell>
    </Stack>
  );
}

/** The add-a-passkey page before the press: what a passkey is and that the password stays, then the one press. */
function PasskeyToAdd() {
  const { t } = useTranslation();
  return (
    <Stack p="md" gap="lg">
      <OwnHead title={t('ownPasskey.title')} parent="passkeys" />
      <ActionRow>
        <ActionButton meaning="main" submit>
          {t('ownPasskey.submit')}
        </ActionButton>
        <ActionButton meaning="other" to="/passkeys">
          {t('ownPasskeys.title')}
        </ActionButton>
      </ActionRow>
    </Stack>
  );
}

/** The add-a-passkey page after the touch: the success, and how to use the passkey next time. */
function PasskeyAdded() {
  const { t } = useTranslation();
  return (
    <Stack p="md" gap="lg">
      <OwnHead title={t('ownPasskey.title')} parent="passkeys" />
      <FormMessage kind="success">{t('ownPasskey.added')}</FormMessage>
      <Text>{t('ownPasskey.addedText')}</Text>
      <ActionRow>
        <ActionButton meaning="other" to="/passkeys">
          {t('ownPasskeys.title')}
        </ActionButton>
      </ActionRow>
    </Stack>
  );
}

/** The days the passkey samples show: fixed at noon UTC, no real person's. */
const PASSKEY_DAYS = [
  Date.UTC(2026, 9, 5, 12),
  Date.UTC(2026, 10, 3, 12),
  Date.UTC(2026, 10, 20, 12),
];

/** The three passkeys the list's samples hold: the one in use, one never used, one made before names that reads as unnamed. */
const PASSKEYS: PasskeyItem[] = [
  {
    id: 'pk-1',
    name: 'iPhone · Safari',
    addedAt: PASSKEY_DAYS[0],
    lastUsedAt: PASSKEY_DAYS[1],
    current: true,
  },
  {
    id: 'pk-2',
    name: 'Windows · Chrome',
    addedAt: PASSKEY_DAYS[1],
    lastUsedAt: null,
    current: false,
  },
  { id: 'pk-3', name: null, addedAt: PASSKEY_DAYS[2], lastUsedAt: PASSKEY_DAYS[2], current: false },
];

/** A person's own passkeys, `OwnPasskeysPage`'s screen drawn from its own part (`PasskeyList`, a test holds the two together): the head, the line under it and the list with its menu. `asked` opens the removal's question over the page, `removed` says so above the list and draws one row fewer, `renaming` opens the rename's box, `empty` draws no list and the way to add one. */
function OwnPasskeysSample({
  state,
}: {
  state: 'list' | 'asked' | 'removed' | 'renaming' | 'empty';
}) {
  const { t } = useTranslation();
  const phone = usePhone();
  const nothing = () => Promise.resolve();
  const rows = state === 'removed' ? PASSKEYS.slice(0, 2) : PASSKEYS;
  return (
    <Stack p="md" gap="lg">
      <OwnHead
        title={t('ownPasskeys.title')}
        parent="profile"
        phoneAct={<AddAct to="/passkey" label={t('ownPasskey.submit')} />}
        act={
          state !== 'empty' && (
            <ActionButton meaning="other" to="/passkey">
              {t('ownPasskey.submit')}
            </ActionButton>
          )
        }
      />
      {state === 'removed' && <FormMessage kind="success">{t('ownPasskeys.removed')}</FormMessage>}
      {state === 'empty' ? (
        <PageState
          state="empty"
          title={t('ownPasskeys.none')}
          mark={<IconFingerprint size={ICON_SIZES.mark} />}
          add={
            <ActionButton
              meaning="main"
              to="/passkey"
              wide={phone}
              icon={phone ? <IconPlus size={ICON_SIZES.button} /> : undefined}
            >
              {t('ownPasskey.submit')}
            </ActionButton>
          }
        />
      ) : (
        <PasskeyList
          passkeys={rows}
          busy={false}
          onRename={nothing}
          onRemove={nothing}
          removal={{
            confirm: t('ownPasskeys.removeConfirm'),
            lines: [t('ownPasskeys.removeAsk')],
          }}
          opened={
            state === 'asked'
              ? { id: 'pk-2', dialog: 'remove' }
              : state === 'renaming'
                ? { id: 'pk-1', dialog: 'rename' }
                : undefined
          }
        />
      )}
    </Stack>
  );
}

/** The Sign-in tab's passkeys line on a person's page, the root's: how many they hold, and under it the danger zone's row that opens the confirm; `asked` opens the confirm over the page, drawn once pressed. */
function PersonPasskeys({ asked }: { asked: boolean }) {
  const { t } = useTranslation();
  const name = spokenName({ name: SAMPLES[useLanguage()].person, shortName: undefined });
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  return (
    <Stack p="md" gap="lg">
      <SectionCard
        icon={<IconFingerprint size={ICON_SIZES.inline} />}
        title={t('person.passkeysTitle')}
      >
        <Stack gap="sm" align="flex-start">
          <DetailField label={t('person.passkeysCount')} value="2" />
        </Stack>
      </SectionCard>
      <DangerZone
        rows={[
          {
            title: asked ? t('person.passkeysAsk', { name }) : t('person.passkeysRemoveAll'),
            line: t('person.passkeysLine'),
            icon: <IconFingerprint size={ICON_SIZES.field} />,
            onAct: () => setOpened(true),
          },
        ]}
      />
      <Dialog
        opened={opened}
        onClose={close}
        title={t('person.passkeysAsk', { name })}
        acts={{
          main: { label: t('person.passkeysConfirm', { name }), onClick: close },
          others: [{ label: t('person.passkeysCancel'), onClick: close }],
          danger: true,
        }}
        confirm={{
          tone: 'danger',
          icon: <IconFingerprint size={ICON_SIZES.mark} />,
          lines: [t('person.passkeysSignOut', { name }), t('person.passkeysGone')],
        }}
      />
    </Stack>
  );
}

/** The confirm page's twelve states: a delete, a change, and made, then the add-a-passkey page's two and the passkey list's five at the phone's width, then the root's passkeys line on a person's page and its confirm at a PC's. */
export const ConfirmPageStates = [
  { name: 'A delete', node: <Confirm erase /> },
  { name: 'A change', node: <Confirm erase={false} /> },
  { name: 'Made', node: <ConfirmMade /> },
  { name: 'A passkey to add', node: <PasskeyToAdd />, phone: true as const },
  { name: 'A passkey added', node: <PasskeyAdded />, phone: true as const },
  { name: 'Your passkeys', node: <OwnPasskeysSample state="list" />, phone: true as const },
  { name: 'A removal asked', node: <OwnPasskeysSample state="asked" />, phone: true as const },
  { name: 'A passkey removed', node: <OwnPasskeysSample state="removed" />, phone: true as const },
  {
    name: 'Renaming a passkey',
    node: <OwnPasskeysSample state="renaming" />,
    phone: true as const,
  },
  { name: 'No passkey yet', node: <OwnPasskeysSample state="empty" />, phone: true as const },
  {
    name: 'A person’s passkeys',
    node: (
      <InPlace>
        <PersonPasskeys asked={false} />
      </InPlace>
    ),
  },
  {
    name: 'Their removal asked',
    node: (
      <InPlace>
        <PersonPasskeys asked />
      </InPlace>
    ),
  },
];

/** A person's page as the screen draws it, from its own parts (the head's card and acts, the profile, the sign-in and the history the screen draws, the register's folds, the permissions with their source): read first, editing in place with the bar, a save that lost (the newer values under the fields), on a phone, editing on a phone and a locked person on a phone. The width is the frame's own. */
type RecordState = 'read' | 'editing' | 'lost' | 'phone' | 'phoneEditing' | 'phoneLocked';

/** The ids of the sample person's department. */
const SAMPLE_UNIT = '00000000000000000000000001';

/** The id of the colleague the sample person did an act on. */
const SAMPLE_OTHER = '00000000000000000000000002';

/** The day the sample's history is read on, and its three acts: what was done to the sample person, by whom and when. */
const SAMPLE_TODAY = '2027-02-14';
const SAMPLE_ACTS = [
  { id: 'edit', action: 'employee.save', at: '2027-02-14T09:30:00', changed: ['phone'] },
  { id: 'qr', action: 'employee.qr', at: '2027-02-14T08:12:00' },
  { id: 'code', action: 'employee.code', at: '2027-02-13T16:05:00' },
] as const;

function RecordPage({ state }: { state: RecordState }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const phone = usePhone();
  const locked = state === 'phoneLocked';
  const editedAtFirst = state === 'editing' || state === 'lost' || state === 'phoneEditing';
  const [editing, setEditing] = useState(editedAtFirst);
  const [tab, setTab] = useState('profile');
  // The person, the company's setup and the page's props, as the screen is given them: the real parts draw from these.
  const department = { id: SAMPLE_UNIT, name: words.departmentValue };
  const setup: StaffSetup = {
    departments: [
      {
        ...department,
        colourSlot: colourSlotOfName(department.name),
        permissions: { 'staff.canView': true, 'orders.canView': true },
        extra: {},
      },
    ],
    positions: [],
    fields: { ...NO_FIELDS, email: true, qr: true, passkey: true },
    extra: {},
  };
  const doc: EmployeeDoc = {
    employee: {
      id: SAMPLE_UNIT,
      code: words.codeValue,
      name: words.person,
      department,
      position: null,
      email: words.email,
      permissions: {},
      archived: locked,
      extra: { phone: words.phone },
    },
    version: 'v1',
    signIn: { name: words.codeValue, ready: true },
  };
  const { customFields } = staffConfig(setup);
  const [draft, setDraft] = useState<Draft>(() => ({
    ...draftOf(doc, customFields, 'vi'),
    ...(editedAtFirst ? { phone: '0901234000' } : {}),
  }));
  const [queries] = useState(() => makeQueryClient());
  const lost = state === 'lost';
  const changed = draft.phone !== draftOf(doc, customFields, 'vi').phone;
  const page = {
    user: { name: words.person, root: true, permissions: {} },
    today: () => SAMPLE_TODAY,
    onSignedOut: NOTHING,
    onForbidden: NOTHING,
    api: {
      personHistory: () =>
        Promise.resolve({
          lines: SAMPLE_ACTS.map((act) => ({
            ...act,
            by: words.people[1].name,
            changed: 'changed' in act ? [...act.changed] : undefined,
          })),
          next: null,
        }),
      personHistoryBy: () =>
        Promise.resolve({
          lines: [
            {
              id: 'did',
              action: 'employee.password',
              at: '2027-02-13T10:00:00',
              target: SAMPLE_OTHER,
            },
          ],
          next: null,
        }),
    },
  } as unknown as PageProps;
  const dangerRows = [
    {
      title: t('person.delete'),
      line: t('person.deleteLine'),
      icon: <IconTrash size={ICON_SIZES.field} />,
      onAct: NOTHING,
    },
  ];
  const codeBox = useCodeBox({
    first: doc.employee.code,
    kind: 'person',
    tried: false,
    taken: false,
    holderOf: () => null,
  });
  const profile = (
    <Stack gap="lg">
      {lost && (
        <SaveMessage
          outcome="conflict"
          words={{
            saved: t('person.saved'),
            failed: t('person.saveFailed'),
            forbidden: t('person.saveForbidden'),
            conflict: t('person.conflict'),
            reload: t('person.conflictReload'),
          }}
          onReload={NOTHING}
        />
      )}
      <PersonProfile
        employee={doc.employee}
        setup={setup}
        seesPersonal={false}
        editing={editing}
        root={false}
        draft={draft}
        onChange={(next) => setDraft((was) => ({ ...was, ...next }))}
        refusedOwn={[]}
        refusedPersonal={[]}
        newer={lost ? { phone: '0903 111 999' } : {}}
        today={SAMPLE_TODAY}
        codeBox={codeBox}
        danger={!editing ? <DangerZone rows={dangerRows} collapsible /> : undefined}
      />
      {editing && changed && (
        <SaveBar
          fields={[t('person.phone')]}
          problem={null}
          busy={false}
          onUndo={() => {
            setDraft(draftOf(doc, customFields, 'vi'));
            setEditing(false);
          }}
        />
      )}
    </Stack>
  );
  const signIn = (
    <PersonSignIn
      doc={doc}
      setup={setup}
      ready
      passkeys={2}
      emailAct={locked ? undefined : { words: t('person.emailChange'), onPress: NOTHING }}
    />
  );
  const permissions = (
    <PersonPermissions
      own={{ 'staff.canEdit': true }}
      below={[{ 'staff.canView': true, 'orders.canView': true }]}
      fields={editing && changed ? [t('person.phone')] : []}
      busy={false}
      onChange={NOTHING}
      onUndo={NOTHING}
      onSave={NOTHING}
      editing={editing}
    />
  );
  const history = (
    <QueryClientProvider client={queries}>
      <HistoryView
        page={page}
        id={doc.employee.id}
        version={doc.version}
        nameOf={() => ({ name: words.people[1].name, code: '' })}
      />
    </QueryClientProvider>
  );
  const tabs = [
    { value: 'profile', label: t('person.tab.profile'), panel: profile },
    { value: 'signIn', label: t('person.tab.signIn'), panel: signIn },
    ...(locked
      ? []
      : [{ value: 'permissions', label: t('person.tab.permissions'), panel: permissions }]),
    { value: 'history', label: t('person.tab.history'), panel: history },
  ];
  // The acts of the head, one list: the PC's buttons (`RecordActs`) and the phone's row under the card (`QuickActs`), a locked person's unlock instead of the sign-in acts.
  const quick: QuickAct[] = editing
    ? []
    : [
        ...(locked
          ? [
              {
                key: 'unlock',
                label: t('person.switchOn'),
                icon: <IconLockOpen size={ICON_SIZES.button} />,
                onClick: NOTHING,
              },
            ]
          : [
              {
                key: 'invite',
                label: t('invite.act'),
                icon: <IconSend size={ICON_SIZES.button} />,
                onClick: NOTHING,
                tight: true,
              },
              {
                key: 'qr',
                label: t('person.openQr'),
                icon: <IconQrcode size={ICON_SIZES.button} />,
                onClick: NOTHING,
                tight: true,
              },
              {
                key: 'password',
                label: t('person.openPassword'),
                icon: <IconKey size={ICON_SIZES.button} />,
                onClick: NOTHING,
                tight: true,
              },
            ]),
      ];
  const edit: EditAct | undefined = locked
    ? undefined
    : {
        editing,
        edit: t('person.edit'),
        stop: t('person.stopEdit'),
        onEdit: () => setEditing(true),
        onStop: () => setEditing(false),
      };
  const card: RecordCard = {
    code: words.codeValue,
    words: words.shortNameTwo,
    unit: { department: words.departmentValue, slot: SAMPLE_SLOT, position: words.staffMember },
    parent: t('staff.title'),
    edit,
  };
  const line = (
    <UnitWords
      before={`${words.shortNameTwo} · ${words.codeValue} · ${words.phone}`}
      department={words.departmentValue}
      slot={SAMPLE_SLOT}
      position={words.staffMember}
    />
  );
  return (
    <Stack p="md" maw={960}>
      <PageShell
        title={words.person}
        actions={
          <RecordActs
            acts={quick}
            edit={edit}
            menu={{
              label: t('person.moreActs'),
              acts: [{ label: t('person.emailChange'), onClick: NOTHING }],
            }}
          />
        }
        back={{ href: '#', children: t('staff.back') }}
        card={card}
        recordStatus={locked ? 'inactive' : undefined}
        subtitle={line}
        lead={
          <PersonAvatar
            name={words.person}
            letters={avatarLetters(words.person)}
            slot={SAMPLE_SLOT}
            locked={locked}
            place="page"
            onChange={edit && (!phone || editing) ? NOTHING : undefined}
          />
        }
        status="ready"
      >
        {phone && quick.length > 0 && <QuickActs label={t('person.acts')} acts={quick} />}
        <RecordSections editing={editing} nothing={t('person.nothingYet')}>
          <PageTabs tabs={tabs} value={tab} onChange={setTab} />
        </RecordSections>
      </PageShell>
    </Stack>
  );
}

/** The customer's page and the product's, for whoever holds the delete right: the danger zone at the page's end, the one act "Xóa khách hàng" or "Xóa sản phẩm" as the person page's zone draws a delete (the red button from 768, red words in a folded row on a phone). */
const RecordDeleteStates = [
  {
    name: 'A customer who may delete',
    node: <RecordListSample kind="customers" editing={false} danger />,
    pc: true as const,
  },
  {
    name: 'A product who may delete',
    node: <RecordListSample kind="products" editing={false} danger />,
    pc: true as const,
  },
  {
    name: 'A product who may delete, on a phone',
    node: <RecordListSample kind="products" editing={false} danger />,
    phone: true as const,
  },
];

/** The record page's six states: read first, editing in place with the bar, a save that lost, on a phone, editing on a phone and a locked person on a phone; then the customer's and the product's on a phone. */
export const RecordPageStates = [
  { name: 'Read first', node: <RecordPage state="read" />, pc: true as const },
  { name: 'On a phone', node: <RecordPage state="phone" />, phone: true as const },
  { name: 'Editing with the bar', node: <RecordPage state="editing" />, pc: true as const },
  { name: 'Editing on a phone', node: <RecordPage state="phoneEditing" />, phone: true as const },
  { name: 'A save that lost', node: <RecordPage state="lost" />, pc: true as const },
  { name: 'Locked on a phone', node: <RecordPage state="phoneLocked" />, phone: true as const },
  ...orderStates(),
  ...RecordListStates,
  ...OfficeRequestStates,
  ...draftStates(),
  ...RecordDeleteStates,
];

/** A draft being edited on a phone, from the screen's own parts: the card with its cancel in the pencil's place, every row open with its boxes (the day read, the customer's select; the product, its quantity and its add, the goods with a moved price said and each line's removal), no quick acts, the save full width at the foot. */
function DraftEditingSample() {
  const { t, i18n } = useTranslation();
  const language = useLanguage();
  const words = SAMPLES[language];
  const money = useMoney();
  const { lines, total } = useEditingLines();
  const shown = shownDay(DAY, i18n.language as 'vi' | 'en');
  return (
    <Stack p="md">
      <PageShell
        title={t('orders.orderTitle', { number: 'DH-261216-001' })}
        recordStatus="draft"
        back={{ href: '#', children: t('orders.back') }}
        card={{
          words: words.people[0].name,
          parent: t('nav.orders'),
          edit: {
            editing: true,
            edit: t('orders.correct'),
            stop: t('person.stopEdit'),
            onEdit: NOTHING,
            onStop: NOTHING,
          },
        }}
        status="ready"
      >
        <RecordSections editing nothing={t('person.nothingYet')}>
          <SectionCard fold title={t('orders.details')}>
            <DetailField label={t('orders.day')} value={shown} />
            <RecordPicker
              label={t('orders.customer')}
              placeholder={t('orders.chooseCustomer')}
              records={words.people.map((one, index) => ({
                id: String(index),
                name: one.name,
                line: one.phone,
                words: [one.name],
                phone: one.phone,
              }))}
              value="0"
              onChange={NOTHING}
              noMatch={t('lists.customers.noMatch')}
              add={{
                bare: t('lists.customers.newButton'),
                onAdd: NOTHING,
              }}
            />
          </SectionCard>
          <SectionCard fold title={t('orders.lines')}>
            <RecordPicker
              label={t('orders.product')}
              placeholder={t('orders.chooseProduct')}
              clearable
              records={words.lines.map((one, index) => ({
                id: String(index),
                name: one.name,
                line: money(one.amount / one.quantity),
                words: [one.name],
                phone: '',
              }))}
              value=""
              onChange={NOTHING}
              noMatch={t('lists.products.noMatch')}
              add={{
                bare: t('lists.products.newButton'),
                onAdd: NOTHING,
              }}
            />
            <Group align="flex-end" wrap="nowrap">
              <QuantityBox
                text=""
                onText={NOTHING}
                onEnter={NOTHING}
                onLeave={NOTHING}
                bad={false}
              />
              <ActionButton meaning="other" disabled>
                {t('orders.addLine')}
              </ActionButton>
            </Group>
            <RecordLines
              headings={{
                product: t('orders.product'),
                unit: t('orders.unit'),
                price: t('orders.price'),
                quantity: t('orders.quantity'),
                amount: t('orders.amount'),
              }}
              lines={lines}
              total={{ label: t('orders.total'), amount: money(total) }}
            />
          </SectionCard>
        </RecordSections>
        <ActionButton meaning="main" wide>
          {t('orders.saveDraft')}
        </ActionButton>
      </PageShell>
    </Stack>
  );
}

/** The draft's two states on a phone: read first, with the pencil, and being edited. */
function draftStates() {
  return [
    {
      name: 'A draft on a phone',
      node: <OrderSample draft />,
      phone: true as const,
    },
    {
      name: 'A draft being edited on a phone',
      node: <DraftEditingSample />,
      phone: true as const,
    },
  ];
}

/** The order's states on a phone: an order read, and the step that confirms a draft asked in its dialog. */
function orderStates() {
  return [
    { name: 'An order on a phone', node: <OrderSample />, phone: true as const },
    { name: 'Confirming on a phone', node: <OrderSample confirming />, phone: true as const },
  ];
}

/** The settings' pages as the company's own draws them, by the app's `Settings`: Branding as stored, saved (the mark by the title), refused (why above and under the logo, over a change still unsaved) and with a formatted name; and Languages. */
function SettingsSample({
  state,
}: {
  state: 'basics' | 'saved' | 'refused' | 'formatted' | 'languages';
}) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const formatted = state === 'formatted';
  const group = state === 'languages' ? 'languages' : 'branding';
  const config: TenantConfig = {
    name: words.shop,
    colour: PALETTES[0].shades[7],
    whiteHeader: !formatted,
    whiteMenu: false,
    menuIcons: false,
    languages: ['vi', 'en'],
    defaultLanguage: 'vi',
    formattedName: formatted ? words.shopFormatted : '',
    description: formatted ? words.shopDescription : '',
  };
  // The two icons are the drawn ones the back end makes where none is uploaded, here uploaded to show a picture each.
  const drawn = useMemo(
    () => ({
      logo: PICTURE,
      'logo-on-colour': PICTURE_ON_COLOUR,
      'tab-icon': drawnIconUrl(words.shop, 64),
      'app-icon': drawnIconUrl(words.shop, 192),
    }),
    [words.shop],
  );
  const [held, setHeld] = useState<Partial<Record<PictureKind, string | null>>>({});
  const pictures = Object.fromEntries(
    PICTURE_KINDS.map((kind) => {
      const address = held[kind] === undefined ? drawn[kind] : held[kind];
      return [kind, address === null ? undefined : { address, version: '1' }];
    }),
  ) as Pictures;
  return (
    <Box p="md">
      <Settings
        status="ready"
        config={config}
        group={group}
        outcome={state === 'saved' || state === 'refused' ? state : null}
        saving={false}
        onSave={NOTHING}
        onRetry={NOTHING}
        onReload={NOTHING}
        pictures={pictures}
        onPicture={(kind, picture) => setHeld((was) => ({ ...was, [kind]: picture }))}
        pictureOutcome={null}
        head={{
          title: t(`settings.group.${group}.name`),
          back: { href: settingsAddress(), children: t('settings.title') },
        }}
        typed={state === 'refused' ? { ...config, name: `${words.shop} 2` } : undefined}
        logoRefusal={state === 'refused' ? 'logoTooLarge' : undefined}
      />
    </Box>
  );
}

/** The settings landing as the page draws it, by how many sections are open: four (the company's own two and two of the switches, reconciling closed by credo: one group of rows with no label), three (the root's ticks leave Branding, Languages and Prices) or eleven (the root's: the four groups under their labels), one row with an unsaved change. */
function SettingsLandingSample({ open = 'four' }: { open?: 'three' | 'four' | 'eleven' }) {
  const words = SAMPLES[useLanguage()];
  return (
    <Stack p="md">
      <SettingsLanding
        config={{
          name: words.shop,
          colour: PALETTES[1].shades[7],
          whiteHeader: false,
          whiteMenu: false,
          menuIcons: false,
          languages: ['vi', 'en'],
          defaultLanguage: 'vi',
          formattedName: '',
          description: '',
          prices: false,
        }}
        unsaved={['languages']}
        user={open === 'eleven' ? { name: 'root', root: true, permissions: {} } : undefined}
        shown={
          open === 'three'
            ? { ...STARTING_SHOWN, languages: true, prices: true }
            : open === 'four'
              ? { ...ALL_SHOWN, reconcile: false }
              : undefined
        }
      />
    </Stack>
  );
}

/** The page of one switch, prices', stock's or reconciling's: on, and off with its change marked. */
function SwitchPageSample({
  field,
  off,
}: {
  field: 'prices' | 'stock' | 'reconcile';
  off: boolean;
}) {
  const words = SAMPLES[useLanguage()];
  const config: TenantConfig = {
    name: words.shop,
    colour: PALETTES[1].shades[7],
    whiteHeader: false,
    whiteMenu: false,
    menuIcons: false,
    languages: ['vi'],
    defaultLanguage: 'vi',
    formattedName: '',
    description: '',
  };
  const [draft, setDraft] = useState<TenantConfig>({ ...config, [field]: !off });
  const Page = { prices: PricesPage, stock: StockPage, reconcile: ReconcilePage }[field];
  return (
    <Stack p="md" maw={960}>
      <Page
        draft={draft}
        changed={draft[field] === false ? [field] : []}
        change={(next) => setDraft({ ...draft, ...next })}
      />
    </Stack>
  );
}

/** The question about prices, opened by a press: nothing is saved here, the answer is kept at once. */
function PricesAskSample() {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  return (
    <InPlace>
      <ActionButton meaning="other" onClick={() => setOpened(true)}>
        {t('settings.prices.askTitle')}
      </ActionButton>
      {opened && (
        <PricesAsk onChoose={() => Promise.resolve(true)} onClose={() => setOpened(false)} />
      )}
    </InPlace>
  );
}

/** The palette's buttons for a colour that is none of the six: none checked, a tag beside the heading naming the company's own. */
function OwnColourSample() {
  const [colour, setColour] = useState('#2f7d6d');
  return (
    <Stack p="md" maw={600}>
      <ColourButtons colour={colour} onPick={setColour} />
    </Stack>
  );
}

/** The settings page's states: the landing, a group as the basics, saved, refused, and a formatted name with its description, a colour of the company's own, and the customers' and the products' own fields as rows. */
export const SettingsPageStates = [
  { name: 'The landing', node: <SettingsLandingSample /> },
  { name: 'The console’s company page', node: <CompanyListSample /> },
  { name: 'The landing, three open', node: <SettingsLandingSample open="three" /> },
  { name: 'The landing, eleven open', node: <SettingsLandingSample open="eleven" /> },
  { name: 'The basics', node: <SettingsSample state="basics" /> },
  { name: 'Saved', node: <SettingsSample state="saved" /> },
  { name: 'On a phone', node: <SettingsSample state="basics" />, phone: true as const },
  { name: 'On a phone, saved', node: <SettingsSample state="saved" />, phone: true as const },
  { name: 'Refused', node: <SettingsSample state="refused" /> },
  { name: 'A formatted name', node: <SettingsSample state="formatted" /> },
  { name: 'The languages', node: <SettingsSample state="languages" /> },
  { name: 'A colour of its own', node: <OwnColourSample /> },
  { name: 'The prices, required', node: <SwitchPageSample field="prices" off={false} /> },
  { name: 'The prices, optional and edited', node: <SwitchPageSample field="prices" off /> },
  { name: 'The stock, on', node: <SwitchPageSample field="stock" off={false} /> },
  { name: 'The stock, off and edited', node: <SwitchPageSample field="stock" off /> },
  { name: 'Reconciling, on', node: <SwitchPageSample field="reconcile" off={false} /> },
  { name: 'Reconciling, off and edited', node: <SwitchPageSample field="reconcile" off /> },
  { name: 'The prices question', node: <PricesAskSample /> },
  {
    name: 'The customers’ own fields',
    node: (
      <Stack p="md" maw={960}>
        <ListSettings
          head={{ title: 'Khách hàng', back: { href: '#', children: 'Cài đặt' } }}
          setup={{ customFields: SAMPLE_OWN_FIELDS }}
          saving={false}
          outcome={null}
          onSave={NOTHING}
          onRefused={NOTHING}
          onReload={NOTHING}
        />
      </Stack>
    ),
  },
  {
    name: 'The products’ own fields',
    node: (
      <Stack p="md" maw={960}>
        <ListSettings
          head={{ title: 'Sản phẩm', back: { href: '#', children: 'Cài đặt' } }}
          setup={{ customFields: SAMPLE_PRODUCT_FIELDS }}
          saving={false}
          outcome={null}
          onSave={NOTHING}
          onRefused={NOTHING}
          onReload={NOTHING}
        />
      </Stack>
    ),
  },
];

/** The preview of the header and the sign-in card, in a brick colour with a logo, with the white header, with no logo, with a formatted name, and with the logo for the coloured header. */
export const BrandPreviewStates = [
  {
    name: 'A coloured header',
    node: (
      <Stack w={480} maw="100%">
        <BrandPreview name="An Phat" logo={PICTURE} brand={PALETTES[2].shades[7]} />
      </Stack>
    ),
  },
  {
    name: 'A white header',
    node: (
      <Stack w={480} maw="100%">
        <BrandPreview name="An Phat" logo={PICTURE} brand={PALETTES[1].shades[7]} whiteHeader />
      </Stack>
    ),
  },
  {
    name: 'A card with no logo',
    node: (
      <Stack w={480} maw="100%">
        <BrandPreview name="An Phat" brand={PALETTES[0].shades[7]} />
      </Stack>
    ),
  },
  { name: 'A formatted name', node: <FormattedPreview /> },
  {
    name: 'A logo for the coloured header',
    node: (
      <Stack w={480} maw="100%">
        <BrandPreview
          name="An Phat"
          logo={PICTURE}
          headerLogo={PICTURE}
          headerLogoOnColour={PICTURE_ON_COLOUR}
          brand={PALETTES[2].shades[7]}
        />
      </Stack>
    ),
  },
  {
    name: 'Two mark letters',
    node: (
      <Stack w={480} maw="100%">
        <BrandPreview name="Thanh Hoa" letters="TH" brand={PALETTES[2].shades[7]} />
      </Stack>
    ),
  },
];

/** The preview with a formatted name and a description, on a coloured header: the colours give way there and show on the card. */
function FormattedPreview() {
  const words = SAMPLES[useLanguage()];
  return (
    <Stack w={480} maw="100%">
      <BrandPreview
        name={words.shop}
        logo={PICTURE}
        formatted={words.shopFormatted}
        description={words.shopDescription}
        brand={PALETTES[2].shades[7]}
      />
    </Stack>
  );
}

/** The company's drawn icon, `side` pixels square, as a PNG data URL: the pixels the back end draws where none is uploaded. */
function drawnIconUrl(name: string, side: number) {
  const png = pngOf(
    drawIcon({ name, code: 'an-phat', colour: PALETTES[2].shades[7] }, side),
    storedDeflate,
  );
  let binary = '';
  for (const byte of png) binary += String.fromCharCode(byte);
  return `data:image/png;base64,${btoa(binary)}`;
}

/** The preview of the tab icon and the phone-app icon: one uploaded, the drawn ones, and a long name cut at one line. */
function IconPreviewSample({ shown }: { shown: 'uploaded' | 'drawn' | 'long' }) {
  const words = SAMPLES[useLanguage()];
  const name = shown === 'long' ? `${words.shop} ${words.shopDescription}` : words.shop;
  const [tab, app] =
    shown === 'uploaded' ? [PICTURE, PICTURE] : [drawnIconUrl(name, 64), drawnIconUrl(name, 192)];
  return <IconPreview name={name} tabIcon={tab} appIcon={app} />;
}

/** The preview of the two icons, uploaded, drawn from the colour and the first letter, and with a name too long for one line. */
export const IconPreviewStates = [
  { name: 'Uploaded', node: <IconPreviewSample shown="uploaded" /> },
  { name: 'Drawn', node: <IconPreviewSample shown="drawn" /> },
  { name: 'A long name', node: <IconPreviewSample shown="long" /> },
];

/** The identity fields as the gallery draws them: what is typed is kept, so the preview of the formatted name redraws. */
function IdentityFieldsSample({ formatted }: { formatted?: boolean }) {
  const words = SAMPLES[useLanguage()];
  const [identity, setIdentity] = useState({
    name: words.shop,
    formattedName: formatted ? words.shopFormatted : '',
    description: formatted ? words.shopDescription : '',
  });
  return (
    <Stack w={480} maw="100%">
      <IdentityFields
        {...identity}
        onChange={(field, value) => setIdentity((was) => ({ ...was, [field]: value }))}
      />
    </Stack>
  );
}

/** The identity fields empty, and with a formatted name and a description. */
export const IdentityFieldsStates = [
  { name: 'Empty', node: <IdentityFieldsSample /> },
  { name: 'A formatted name', node: <IdentityFieldsSample formatted /> },
];

/** The picture field as the gallery draws it: its picture goes when removed and returns when a file is chosen, whatever the file. */
function PictureFieldSample({
  picture: first,
  refused,
  saved,
}: {
  picture?: string;
  refused?: boolean;
  saved?: boolean;
}) {
  const { t } = useTranslation();
  const [picture, setPicture] = useState(first);
  return (
    <Stack w={480} maw="100%">
      <PictureField
        label={t('settings.logoOnColour')}
        picture={picture}
        none={t('settings.logoOnColourNone')}
        letter="A"
        brand={PALETTES[0].shades[7]}
        choose={t('settings.logoOnColourChoose')}
        remove={t('settings.logoOnColourRemove')}
        message={
          refused
            ? { kind: 'error', text: t('settings.logoTooLarge', { max: MAX_LOGO_BYTES / 1024 }) }
            : saved
              ? { kind: 'saved', text: t('settings.saved') }
              : undefined
        }
        onChoose={() => setPicture(PICTURE_ON_COLOUR)}
        onRemove={() => setPicture(undefined)}
      />
    </Stack>
  );
}

/** The picture field with a picture, with none, with a refusal under it and with its outcome said. */
export const PictureFieldStates = [
  { name: 'With a picture', node: <PictureFieldSample picture={PICTURE_ON_COLOUR} /> },
  { name: 'None', node: <PictureFieldSample /> },
  { name: 'Refused', node: <PictureFieldSample picture={PICTURE_ON_COLOUR} refused /> },
  { name: 'Saved', node: <PictureFieldSample picture={PICTURE_ON_COLOUR} saved /> },
];
