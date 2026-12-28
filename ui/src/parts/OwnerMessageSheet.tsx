import { phoneShown } from '@credo/shared';
import { Stack, Text, Textarea } from '@mantine/core';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { Dialog } from '../components/organisms/Dialog';
import { useMessageCopy } from '../useMessageCopy';
import { usePhone } from '../usePhone';

/** What the operator tells a company's owner, seen once: a company made by the operator or by an
 * approval (`made`, `approved`), or a new password (`again`). */
export type OwnerMessage = {
  kind: 'made' | 'approved' | 'again';
  company: string;
  code: string;
  /** Whom the message greets; a new password's greets nobody. */
  ownerName?: string;
  link: string;
  /** The owner's sign-in phone as digits, or none: the account is then `rootName`. */
  phone: string | null;
  rootName: string;
  /** None where an older back end answered none: the message goes without it. */
  password: string | null;
};

/**
 * The one ready message for a company's owner, in a window held until a press of its own: copying
 * it is the main press, a phone that can share sends it too. While a password has neither been
 * copied nor sent, a press that would leave asks first, and a reload or a closed tab asks by the
 * browser's own question.
 */
export function OwnerMessageSheet({
  message: owner,
  onDone,
  onAnother,
}: {
  message: OwnerMessage;
  onDone: () => void;
  /** Adds the next company; none where no form stands behind. */
  onAnother?: () => void;
}) {
  const { t } = useTranslation();
  const onPhone = usePhone();
  const { company, password, phone } = owner;
  const lines = [
    owner.kind === 'again'
      ? t('operator.messageAgain', { company })
      : t('operator.messageHello', { name: owner.ownerName, company }),
    t('operator.messageLink', { link: owner.link }),
    phone === null
      ? t('operator.messageName', { name: owner.rootName })
      : t('operator.messagePhone', { phone: phoneShown(phone) }),
    ...(password === null ? [] : [t('operator.messagePassword', { password })]),
  ];
  const message = lines.join('\n');
  /** Copied or sent once: the password is then somewhere else too. */
  const [taken, setTaken] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  /** The press that would leave, while its question stands. */
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const { box, copied, refused, copy, clearRefused } = useMessageCopy(message, () =>
    setTaken(true),
  );
  const unsent = password !== null && !taken;
  useEffect(() => {
    if (!unsent) return;
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [unsent]);

  const leave = (press: () => void) => () => (unsent ? setLeaving(() => press) : press());
  // The share sheet is opened inside the press, with nothing awaited before it, and gets the whole
  // message as text: an app that keeps only a link apart would lose the password.
  const share = () => {
    setShareFailed(false);
    navigator.share({ text: message }).then(
      () => setTaken(true),
      (error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) setShareFailed(true);
      },
    );
  };

  const title =
    owner.kind === 'again'
      ? t('operator.rootMadeTitle')
      : t(owner.kind === 'made' ? 'operator.madeTitle' : 'operator.approvedTitle', {
          name: company,
        });
  const intro =
    owner.kind === 'again'
      ? t('operator.rootMadeIntro')
      : t(password === null ? 'operator.approvedBare' : 'operator.approvedIntro', {
          contactName: owner.ownerName,
        });
  if (leaving) {
    const back = () => setLeaving(null);
    return (
      <Dialog
        opened
        sheet
        hold
        onClose={back}
        title={t('operator.leaveTitle')}
        subject={owner.code}
        acts={{
          main: { label: t('operator.leaveBack'), onClick: back },
          others: [{ label: t('operator.leaveAnyway'), onClick: leaving }],
        }}
      >
        <Text>{t('operator.leaveSay')}</Text>
      </Dialog>
    );
  }
  return (
    <Dialog
      opened
      sheet
      wide
      // The password is seen once: nothing but a press of the window's own shuts it.
      hold={password !== null}
      onClose={onDone}
      title={title}
      subject={owner.code}
      acts={{
        main: {
          label: copied ? t('operator.copied') : t('invite.copy'),
          onClick: () => {
            setShareFailed(false);
            copy();
          },
        },
        others: [
          { label: t('parts.done'), onClick: leave(onDone) },
          ...(onAnother ? [{ label: t('operator.another'), onClick: leave(onAnother) }] : []),
          ...(onPhone && typeof navigator.share === 'function'
            ? [{ label: t('invite.send'), onClick: share }]
            : []),
        ],
      }}
    >
      <Stack>
        <Text>{intro}</Text>
        {/* Said over the message, not under it where the window's presses would cover it. */}
        {(refused || shareFailed) && (
          <FormMessage reveal kind="error">
            {refused ? t('operator.messageRefused') : t('invite.sendFailed')}
          </FormMessage>
        )}
        <Textarea
          ref={box}
          label={t('invite.message')}
          value={message}
          readOnly
          autosize
          minRows={4}
          // Copied by the person's own hand, the message or a part of it, counts as copied.
          onCopy={() => {
            setTaken(true);
            clearRefused();
          }}
        />
      </Stack>
    </Dialog>
  );
}
