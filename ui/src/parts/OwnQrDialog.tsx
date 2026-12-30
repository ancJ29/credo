import { type FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PasswordBox } from '../components/atoms/PasswordBox';
import { Dialog } from '../components/organisms/Dialog';
import type { PageProps } from '../page';
import { waitWords } from '../waitWords';
import { useSave } from '../useSave';
import { QrWindow, type ShownCode, shownCode } from './QrDialog';

/** The root's own QR code, in one window: the current password first, then the code as the staff's
 * window draws it. The password is forgotten as soon as a code is issued, so a window left open makes no
 * other: a new code goes back to the empty box. */
export function OwnQrDialog({
  page,
  name,
  onClose,
}: {
  page: PageProps;
  name: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [issued, setIssued] = useState<ShownCode | null>(null);
  /** What the box says: nothing typed, a wrong password, or the seconds to wait. */
  const [said, setSaid] = useState<'empty' | 'wrong' | number | null>(null);
  const save = useSave<never>(page);
  // A refusal that is no wrong password (the company's QR sign-in switched off meanwhile) reads as a failure.
  const failed = save.outcome ? t('person.qrFailed') : undefined;

  async function make() {
    save.clear();
    if (password === '') return setSaid('empty');
    setSaid(null);
    const result = await save.run(() => page.api.issueOwnQr(password));
    if (result === null) return;
    if (result.kind === 'issued') {
      setPassword('');
      // Nothing was sent to anybody, so the window says nothing of a code this one took the place of.
      return setIssued({ ...shownCode(result.reply), replaced: undefined });
    }
    setSaid(result.kind === 'wrong' ? 'wrong' : result.seconds);
  }

  if (issued !== null) {
    return (
      <QrWindow
        subject={name}
        note={t('user.qrYours')}
        issued={issued}
        loading={false}
        again={() => setIssued(null)}
        onClose={onClose}
      />
    );
  }
  const under =
    said === null
      ? undefined
      : said === 'empty'
        ? t('ownPassword.currentEmpty')
        : said === 'wrong'
          ? t('ownPassword.wrong')
          : waitWords(t, said);
  return (
    <Dialog
      opened
      onClose={onClose}
      title={t('person.qrTitle')}
      subject={name}
      problem={failed}
      acts={{
        main: { label: t('user.qrMake'), onClick: () => void make(), busy: save.busy },
        others: [{ label: t('parts.cancel'), onClick: onClose }],
      }}
    >
      <PasswordBox
        label={t('ownPassword.current')}
        required
        autoComplete="current-password"
        error={under}
        value={password}
        onChange={(event: FormEvent<HTMLInputElement>) => {
          setSaid(null);
          setPassword(event.currentTarget.value);
        }}
      />
    </Dialog>
  );
}
