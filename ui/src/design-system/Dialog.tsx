import { Stack, Text, Textarea, TextInput } from '@mantine/core';
import { IconPower } from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { Countdown } from '../components/atoms/Countdown';
import { Fold } from '../components/atoms/Fold';
import { CopyText } from '../components/molecules/CopyText';
import { Dialog } from '../components/organisms/Dialog';
import { QrCode } from '../components/atoms/QrCode';
import { contractOf } from './Contract';
import { InPlace } from './InPlace';
import { SAMPLES, useLanguage } from './samples';
import { ICON_SIZES } from './tokens';

const SAMPLE_LINK = 'https://an-phat.example/login?qr=a.b';
const MINUTE = 60_000;

/** One state of the dialog, drawn by the part itself and opened by a press: its title, its subject, what it holds and its foot, as a screen of the staff says them. */
function DialogSample({ name }: { name: string }) {
  const { t } = useTranslation();
  const words = SAMPLES[useLanguage()];
  const [opened, setOpened] = useState(false);
  const [endsAt] = useState(() => Date.now() + 9 * MINUTE);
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
          <TextInput label={t('addPerson.code')} description={t('addPerson.codeHint')} />
          <Fold title={t('addPerson.more')}>
            <Stack>
              <TextInput label={t('addPerson.shortName')} />
              <Textarea label={t('addPerson.note')} />
            </Stack>
          </Fold>
        </Stack>
      </Dialog>
    );
  else if (name === 'A countdown' || name === 'As a bottom sheet')
    draw = (
      <Dialog
        {...shared}
        sheet={name === 'As a bottom sheet'}
        title={t('person.qrTitle')}
        acts={{
          main: { label: t('parts.done'), onClick: close },
          others: [{ label: t('person.qrNewConfirm'), onClick: close }],
        }}
      >
        <Stack align="center">
          <QrCode value={SAMPLE_LINK} label={t('person.qrImage')} />
          <Countdown
            endsAt={endsAt}
            total={15 * MINUTE}
            warnUnder={2 * MINUTE}
            ended={t('person.qrEnded')}
          />
          <CopyText
            value={SAMPLE_LINK}
            label={t('operator.copyLink')}
            about={t('person.qrTitle')}
            field={t('person.qrLink')}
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
          lines: [
            t('person.switchOffSignOut', { name: words.shortName }),
            t('person.switchOffKept'),
          ],
        }}
      />
    );
  else
    draw = (
      <Dialog
        {...shared}
        title={t('person.codeTitle')}
        problem={name === 'A refusal' ? t('person.codeFailed') : undefined}
        acts={{ main: { label: t('person.codeSet'), onClick: close }, others: [cancel] }}
      >
        <TextInput label={t('person.codeNew')} defaultValue="EMP-0012" />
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
