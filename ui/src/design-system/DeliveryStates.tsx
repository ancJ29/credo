import { IconCircleX, IconPackageExport, IconPhone } from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BarPress } from '../components/atoms/BarPress';
import { OpenPress } from '../components/atoms/OpenPress';
import { AmountBox } from '../components/atoms/AmountBox';
import { CustomerBox } from '../components/atoms/CustomerBox';
import { HeldPhotos } from '../components/atoms/HeldPhotos';
import { LineRows } from '../components/atoms/LineRows';
import { PickLines } from '../components/atoms/PickLines';
import { PicksTable } from '../components/molecules/PicksTable';
import { ToneBox } from '../components/atoms/ToneBox';
import { ActionButton } from '../components/atoms/ActionButton';
import { numberOf, useMoney } from '../number';
import { PICTURE } from './Photos';
import { NOTHING, SAMPLES, useLanguage } from './samples';
import { ICON_SIZES } from './tokens';

/** The parts of a driver's delivery and a delivery note, as the pages draw them, worded by the dictionary where a screen says it. */

/** The bottom bar's presses, in each tone and as wide as the words. */
export const BarPressStates: { name: string; node: ReactNode }[] = [
  { name: 'Each tone', node: <BarPresses /> },
  { name: 'A link, a disabled press and one as wide as its words', node: <BarPressesMore /> },
];

function BarPresses() {
  const { t } = useTranslation();
  return (
    <>
      <BarPress tone="main" icon={<IconPackageExport size={ICON_SIZES.bar} />}>
        {t('myDeliveries.deliver')}
      </BarPress>
      <BarPress tone="plain" icon={<IconPackageExport size={ICON_SIZES.bar} />}>
        {t('myDeliveries.addPhoto')}
      </BarPress>
      <BarPress tone="success" icon={<IconPackageExport size={ICON_SIZES.bar} />}>
        {t('myDeliveries.send')}
      </BarPress>
      <BarPress tone="danger" stepColour="warning" icon={<IconCircleX size={ICON_SIZES.bar} />}>
        {t('myDeliveries.failMain')}
      </BarPress>
      <BarPress tone="outline" auto>
        {t('myDeliveries.fail')}
      </BarPress>
    </>
  );
}

function BarPressesMore() {
  const { t } = useTranslation();
  return (
    <>
      <BarPress tone="main" to="/my-deliveries" icon={<IconPackageExport size={ICON_SIZES.bar} />}>
        {t('myDeliveries.toList')}
      </BarPress>
      <BarPress
        tone="danger"
        disabled
        onClick={NOTHING}
        icon={<IconCircleX size={ICON_SIZES.bar} />}
      >
        {t('myDeliveries.failMain')}
      </BarPress>
      <BarPress
        tone="plain"
        auto
        onClick={NOTHING}
        icon={<IconPackageExport size={ICON_SIZES.bar} />}
      >
        {t('myDeliveries.addPhoto')}
      </BarPress>
    </>
  );
}

/** The press that opens the reasons, closed and open. */
export const OpenPressStates: { name: string; node: ReactNode }[] = [
  { name: 'Closed', node: <Opening start={false} /> },
  { name: 'Open', node: <Opening start /> },
];

function Opening({ start }: { start: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(start);
  return (
    <OpenPress
      stepColour="danger"
      icon={<IconCircleX size={ICON_SIZES.button} aria-hidden />}
      open={open}
      onToggle={() => setOpen(!open)}
    >
      {t('myDeliveries.fail')}
    </OpenPress>
  );
}

/** The money to collect, a sum and the words for none. */
export const AmountBoxStates: { name: string; node: ReactNode }[] = [
  { name: 'A sum', node: <Amount none={false} /> },
  { name: 'Nothing to collect', node: <Amount none /> },
];

function Amount({ none }: { none: boolean }) {
  const { t } = useTranslation();
  const money = useMoney();
  const language = useLanguage();
  const sum = SAMPLES[language].lines.reduce((total, line) => total + line.amount, 0);
  return (
    <AmountBox
      label={t('myDeliveries.collectLabel')}
      amount={none ? t('myDeliveries.noCollect') : money(sum)}
    />
  );
}

/** The rows of a delivery's goods and of a note's lines. */
export const LineRowsStates: { name: string; node: ReactNode }[] = [
  { name: 'Goods with their codes and quantities', node: <Goods /> },
  { name: 'Lines with amounts and a total', node: <Lines /> },
  { name: 'A picked line with its table', node: <Picked /> },
];

/** A line's sizes and colours, the sample's own. */
const PICKED = {
  vi: { black: 'Đen', white: 'Trắng', size: 'Cỡ' },
  en: { black: 'Black', white: 'White', size: 'Size' },
};

function usePicked(sizes: string[], totalled = sizes.length > 1) {
  const { black, white } = PICKED[useLanguage()];
  const row = (name: string, figures: (number | undefined)[]) => ({
    name,
    figures,
    total: figures.reduce<number>((sum, figure) => sum + (figure ?? 0), 0),
  });
  return {
    columns: sizes,
    rows: [
      row(
        black,
        sizes.map((_, at) => (at + 2) * 10),
      ),
      row(
        white,
        sizes.map((_, at) => (at === 0 ? 20 : undefined)),
      ),
    ],
    totalled,
  };
}

function Short() {
  const table = usePicked(['M', 'L', 'XL', '2XL']);
  const [first, ...rest] = table.rows;
  const short = [undefined, 8, undefined, undefined];
  return (
    <PicksTable
      table={{
        ...table,
        rows: [
          {
            ...first,
            figures: first.figures.map((figure, at) => (at === 1 ? 2 : figure)),
            total: first.total - 8,
            short,
          },
          ...rest,
        ],
      }}
    />
  );
}

function Picked() {
  const table = usePicked(['M', 'L', 'XL']);
  return (
    <LineRows
      rows={[
        {
          key: 'a',
          name: 'AT-01',
          line: '100',
          figure: '100',
          picks: <PicksTable table={table} />,
        },
      ]}
    />
  );
}

/** A line's sizes and colours as texts. */
export const PickLinesStates: { name: string; node: ReactNode }[] = [
  { name: 'A text a colour', node: <Texts totals={false} /> },
  { name: 'Each with its total at its end', node: <Texts totals /> },
];

function Texts({ totals }: { totals: boolean }) {
  const { black, white } = PICKED[useLanguage()];
  return (
    <div>
      <PickLines
        texts={[`${black}: M 10, L 20`, `${white}: M 20`]}
        totals={totals ? ['30', '20'] : undefined}
      />
    </div>
  );
}

/** A picked line read as a table. */
export const PicksTableStates: { name: string; node: ReactNode }[] = [
  {
    name: 'Sizes across, colours down, with totals',
    node: <Tabled sizes={['M', 'L', 'XL', '2XL']} />,
  },
  { name: 'One size, so no total', node: <Tabled sizes={['FreeSize']} /> },
  { name: 'Short of what was ordered', node: <Short /> },
  {
    name: 'Too narrow for its columns: a text a colour',
    node: (
      <div style={{ width: 200, maxWidth: '100%' }}>
        <Tabled sizes={['S', 'M', 'L', 'XL', '2XL', '3XL']} />
      </div>
    ),
  },
];

function Tabled({ sizes }: { sizes: string[] }) {
  return <PicksTable table={usePicked(sizes)} />;
}

function Goods() {
  const language = useLanguage();
  return (
    <LineRows
      rows={SAMPLES[language].lines.map(({ name, quantity }, at) => ({
        key: name,
        name,
        line: `SP${String(at + 1).padStart(3, '0')}`,
        figure: `${numberOf(quantity, language)} kg`,
      }))}
    />
  );
}

function Lines() {
  const { t } = useTranslation();
  const money = useMoney();
  const language = useLanguage();
  const { lines } = SAMPLES[language];
  return (
    <LineRows
      rows={[
        ...lines.map(({ name, quantity, amount }) => ({
          key: name,
          name,
          line: numberOf(quantity, language),
          figure: money(amount),
        })),
        {
          key: 'total',
          name: t('orders.total'),
          figure: money(lines.reduce((total, line) => total + line.amount, 0)),
        },
      ]}
    />
  );
}

/** The box that says where a record stands, in two status colours. */
export const ToneBoxStates: { name: string; node: ReactNode }[] = [
  { name: 'Delivered', node: <Tone colour="success" title="orders.state.delivered" /> },
  {
    name: 'A news that must be read',
    node: <Tone colour="danger" title="myDeliveries.unsent" alert />,
  },
];

function Tone({
  colour,
  title,
  alert,
}: {
  colour: 'success' | 'danger';
  title: 'orders.state.delivered' | 'myDeliveries.unsent';
  alert?: true;
}) {
  const { t } = useTranslation();
  return (
    <ToneBox
      stepColour={colour}
      icon={<IconPackageExport size={ICON_SIZES.button} aria-hidden />}
      title={t(title)}
      line={t('myDeliveries.unsentText')}
      {...(alert ? { alert } : {})}
    />
  );
}

/** A person’s card with its acts. */
export const CustomerBoxStates: { name: string; node: ReactNode }[] = [
  { name: 'With its acts', node: <Customer /> },
  { name: 'The address and the phone in one run', node: <Customer joined /> },
];

function Customer({ joined }: { joined?: boolean }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const { person, phone, address } = SAMPLES[language];
  return (
    <CustomerBox
      letters="VA"
      name={person}
      lines={joined ? [`${address} · ${phone}`] : [address, phone]}
      whole={joined ? phone : undefined}
      acts={
        <ActionButton meaning="other" wide icon={<IconPhone size={ICON_SIZES.button} />}>
          {t('myDeliveries.call')}
        </ActionButton>
      }
    />
  );
}

/** The photos held before they are sent: one, and several. */
export const HeldPhotosStates: { name: string; node: ReactNode }[] = [
  { name: 'One photo', node: <Held count={1} /> },
  { name: 'Three photos', node: <Held count={3} /> },
];

function Held({ count }: { count: number }) {
  const { t } = useTranslation();
  const first = { id: 'p0', picture: PICTURE };
  const photos = [
    first,
    ...Array.from({ length: count - 1 }, (_, at) => ({ id: `p${at + 1}`, picture: PICTURE })),
  ];
  const [shown, setShown] = useState(first);
  return (
    <HeldPhotos
      photos={photos}
      shown={shown}
      onShow={(id) =>
        setShown(photos.reduce((found, photo) => (photo.id === id ? photo : found), first))
      }
      onRemove={NOTHING}
      alt={t('myDeliveries.photoAlt')}
      thumb={(n) => t('myDeliveries.photoThumb', { n })}
      remove={t('myDeliveries.removePhoto')}
      caption={t('myDeliveries.photoCount', { count, max: 5 })}
    />
  );
}
