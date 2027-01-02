import { flowOfLine, type OrderDoc } from '@credo/shared';
import { Stack, Text, Textarea, TextInput } from '@mantine/core';
import { IconPower } from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Fold } from '../components/atoms/Fold';
import { CopyText } from '../components/molecules/CopyText';
import { Dialog } from '../components/organisms/Dialog';
import { GoodsCount } from '../parts/GoodsCount';
import { ShortSheet } from '../parts/ShortAnswer';
import { QrCode } from '../components/atoms/QrCode';
import { contractOf } from './Contract';
import { InPlace } from './InPlace';
import { NOTHING, SAMPLES, useLanguage } from './samples';
import { ICON_SIZES } from './tokens';

const SAMPLE_LINK = 'https://an-phat.example/login?qr=a.b';

/** A sample order of two products, and a company that counts its goods. */
const COUNT_FLOW = flowOfLine({
  steps: [
    { key: 'found', word: { vi: 'Có hàng', en: 'In' } },
    { key: 'short', aside: true, word: { vi: 'Thiếu hàng', en: 'Short' } },
    { key: 'counted', word: { vi: 'Đã kiểm', en: 'Counted' } },
    { key: 'awaited', aside: true, word: { vi: 'Chờ hàng', en: 'Waiting' } },
  ],
  rest: 'awaited',
  count: 'found',
});
const sampleCounted = (customer: string, short: boolean): OrderDoc =>
  ({
    v: '1',
    record: {
      id: 'O20261230SAMPLE',
      number: 'DH-261230-001',
      state: 'confirmed',
      status: short ? 'short' : 'found',
      request: null,
      customer: { walkIn: true, name: customer, extra: {} },
      lines: [
        { productId: 'a', code: 'AT-02', name: 'Áo thun', unit: 'cái', quantity: 50 },
        { productId: 'b', code: 'AB-01', name: 'Áo bra', unit: 'cái', quantity: 12 },
      ],
      ...(short
        ? {
            count: {
              at: 0,
              by: { id: null, name: customer },
              short: [{ productId: 'b', quantity: 8 }],
            },
          }
        : {}),
    },
  }) as unknown as OrderDoc;

/** The count's window or the answer's sheet, opened by a press. */
function CountSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  const counting = name === 'A count of goods';
  const shared = {
    doc: sampleCounted(words.person, !counting),
    busy: false,
    outcome: null,
    onTheirs: NOTHING,
    onClose: close,
  };
  return (
    <>
      <ActionButton meaning="other" onClick={() => setOpened(true)}>
        {counting ? t('orders.count') : t('orders.shortChoose')}
      </ActionButton>
      {opened && counting && <GoodsCount {...shared} onCount={close} />}
      {opened && !counting && (
        <ShortSheet
          {...shared}
          flow={COUNT_FLOW}
          waitStep={COUNT_FLOW.kinds['order']!.statuses.at(-1)!.word.vi}
          answers={['part', 'wait', 'drop']}
          prices={false}
          onAnswer={close}
        />
      )}
    </>
  );
}

/** One state of the dialog, drawn by the part itself and opened by a press: its title, its subject, what it holds and its foot, as a screen of the staff says them. */
function DialogSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  const cancel = { label: t('parts.cancel'), onClick: close };
  const subject = `${words.person} · EMP-0001`;
  const shared = { opened, onClose: close, subject };
  let draw: ReactNode;
  if (name === 'A made value shown once')
    draw = (
      <Dialog
        {...shared}
        title={t('person.passwordSet')}
        acts={{ main: { label: t('parts.done'), onClick: close } }}
      >
        <Stack>
          <CopyText
            value="Lan-7429-Kho!"
            label={t('operator.copy')}
            about={t('person.password')}
            field={t('person.passwordShown')}
          />
          <Text>{t('person.passwordOnce')}</Text>
        </Stack>
      </Dialog>
    );
  else if (name === 'A form with a fold')
    draw = (
      <Dialog
        {...shared}
        subject={undefined}
        title={t('addPerson.title')}
        acts={{ main: { label: t('addPerson.submit'), onClick: close }, others: [cancel] }}
      >
        <Stack>
          <TextInput label={t('addPerson.name')} required defaultValue={words.person} />
          <TextInput label={t('addPerson.code')} />
          <Fold title={t('addPerson.more')}>
            <Stack>
              <TextInput label={t('addPerson.shortName')} />
              <Textarea label={t('addPerson.note')} />
            </Stack>
          </Fold>
        </Stack>
      </Dialog>
    );
  else if (name === 'As a bottom sheet')
    draw = (
      <Dialog
        {...shared}
        sheet
        title={t('person.qrTitle')}
        acts={{
          main: { label: t('parts.done'), onClick: close },
          others: [{ label: t('person.qrNewConfirm'), onClick: close }],
        }}
      >
        <Stack align="center">
          <QrCode value={SAMPLE_LINK} label={t('person.qrImage')} />
          <CopyText
            value={SAMPLE_LINK}
            label={t('operator.copyLink')}
            about={t('person.qrTitle')}
          />
        </Stack>
      </Dialog>
    );
  else if (name === 'A confirm')
    draw = (
      <Dialog
        opened={opened}
        onClose={close}
        title={t('person.switchOffTitle')}
        subject={subject}
        acts={{
          main: { label: t('person.switchOffConfirm'), onClick: close },
          others: [cancel],
          danger: true,
        }}
        confirm={{
          tone: 'danger',
          icon: <IconPower size={ICON_SIZES.mark} />,
          lines: [t('person.switchOffSignOut', { name: words.shortName })],
        }}
      />
    );
  else
    draw = (
      <Dialog
        {...shared}
        title={t('person.emailTitle')}
        problem={name === 'A refusal' ? t('person.emailFailed') : undefined}
        acts={{
          main: {
            label: t('parts.save'),
            onClick: close,
            colour: name === 'A main in a colour' ? 'hue-2' : undefined,
          },
          others: [cancel],
        }}
      >
        <TextInput label={t('person.emailNew')} defaultValue="lan@example.com" />
      </Dialog>
    );
  return (
    <>
      <ActionButton meaning="other" onClick={() => setOpened(true)}>
        {name}
      </ActionButton>
      {draw}
    </>
  );
}

/** The dialog at each state its contract names, each closed until a press opens it; the phone's, in a frame as wide as a phone. */
export const DialogStates: {
  name: string;
  node: ReactNode;
  phone?: true;
  tall?: true;
}[] = contractOf('Dialog')!.states.map(({ name }) => {
  const phone = name === 'On a phone' || name === 'As a bottom sheet';
  if (name === 'A count of goods' || name === 'A shortage’s answers')
    return { name, node: <CountSample name={name} />, phone: true as const, tall: true as const };
  // A phone's frame stands as tall as a page, for the screen or the sheet it opens; a computer's dialog opens in a box of its own.
  return phone
    ? { name, node: <DialogSample name={name} />, phone: true as const, tall: true as const }
    : {
        name,
        node: (
          <InPlace>
            <DialogSample name={name} />
          </InPlace>
        ),
      };
});
