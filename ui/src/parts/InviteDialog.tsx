import { type Employee, INVITE_DAYS, notNamed } from '@credo/shared';
import { Stack, Textarea } from '@mantine/core';
import { IconInfoCircle } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Fold } from '../components/atoms/Fold';
import { CopyCard } from '../components/molecules/CopyText';
import { FormMessage } from '../components/molecules/FormMessage';
import { NoteBlock } from '../components/molecules/NoteBlock';
import { Dialog } from '../components/organisms/Dialog';
import { PageState } from '../components/organisms/PageState';
import { ICON_SIZES } from '../design-system/tokens';
import { type PageProps, useLoad } from '../page';
import { personLine, spokenName } from '../staffNames';

/** What a person who has just been added is also given: the sign-in name and first password, folded (none where the password was shown by an earlier press: no fold is drawn), and the act that goes on, given by the caller ("Add another" from the staff list, "Back to the order" from an order). A window that holds a password is shut by its own buttons alone; `done` adds "Done" where `next` does not leave. */
export type InviteAdded = {
  signInName: string;
  password: string | null;
  next: { label: string; onClick: () => void };
  done?: boolean;
};

/** The invitation to one person, in a dialog: the link is made as it opens (the press was the ask), since Safari refuses the share sheet when a call to the server stands between the press and it. It holds the message in a read-only box, the line on its life and its two ways out: the share sheet (`navigator.share`, the sentence as `text` and the link as `url`, so an app that keeps only one keeps the link) where the browser has one, and the copy, which is the main button where it has none (many computers, any plain http address). Where the browser cannot copy either, the box is selected for the person to copy by hand. Closing the share sheet says nothing; any other failure points to the copy. Given `added`, it stands in place of the add's answer: the title says the person is added, the sign-in name and password are in a fold, and the caller's next act is beside the main one. Where the link could not be made the main act reads "Try again" in place of a button that cannot be pressed. The link is held in this state alone. */
export function InviteDialog({
  page,
  person,
  added,
  onClose,
}: {
  page: PageProps;
  person: Pick<Employee, 'id' | 'name' | 'code' | 'shortName'>;
  added?: InviteAdded;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const invite = useLoad(
    ['person-invite', person.id],
    async () => {
      const reply = await page.api.issueInvite(person.id);
      return {
        link: new URL(reply.link, window.location.origin).href,
        replaced: reply.replaced,
      };
    },
    page,
    { fresh: true },
  );
  const name = spokenName(person);
  const link = invite.data?.link ?? null;
  // A person with no name yet is invited as "you": the code is no way to greet anybody.
  const sentence = notNamed(person)
    ? t('staffNames.inviteUnnamed', { company: page.company ?? '' })
    : t('invite.text', { name, company: page.company ?? '' });
  const message = `${sentence}\n${link}`;
  const [copied, setCopied] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const shares = typeof navigator.share === 'function';
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  // Both are called inside the press, with nothing awaited before them.
  const share = () => {
    setShareFailed(false);
    navigator.share({ text: sentence, url: link! }).catch((error: unknown) => {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShareFailed(true);
    });
  };
  const copy = () => {
    setShareFailed(false);
    const done = () => setCopied(true);
    const byHand = () => {
      // Where the browser cannot copy, the message is selected for the person to copy by hand.
      box.current?.select();
      if (document.execCommand?.('copy')) done();
    };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(message).then(done, byHand);
    else byHand();
  };

  const failed = invite.status === 'failed';
  const copyAct = {
    label: copied ? t('operator.copied') : t('invite.copy'),
    onClick: copy,
    disabled: link === null,
  };
  const sendAct = { label: t('invite.send'), onClick: share, disabled: link === null };
  const held = added?.password != null;
  const next = added ? [added.next] : [];
  if (held && added.done) next.push({ label: t('parts.done'), onClick: onClose });
  const retryAct = { label: t('common.retry'), onClick: invite.reload };
  return (
    <Dialog
      opened
      onClose={onClose}
      sheet
      // after an add the foot holds three presses or four: the wide window keeps them on one row
      wide={added !== undefined}
      // The password is shown once: a press beside the window or Escape would lose it.
      hold={held}
      title={added ? t('invite.addedTitle', { name }) : t('invite.title', { name })}
      subject={personLine(person)}
      problem={
        invite.status === 'failed'
          ? t('invite.failed')
          : shareFailed
            ? t('invite.sendFailed')
            : undefined
      }
      acts={{
        main: failed ? retryAct : shares ? sendAct : copyAct,
        // a link not made leaves by a worded press too, where nothing else does
        others: [
          ...(shares && !failed ? [copyAct] : []),
          ...(failed && !added ? [{ label: t('parts.cancel'), onClick: onClose }] : []),
          ...next,
        ],
      }}
    >
      <Stack>
        {link === null ? (
          invite.status === 'loading' && <PageState state="loading" />
        ) : (
          <>
            {invite.data?.replaced && (
              <FormMessage kind="warning">{t('person.signInReplaced')}</FormMessage>
            )}
            <Textarea
              ref={box}
              label={t('invite.message')}
              value={message}
              readOnly
              autosize
              minRows={3}
              onFocus={(event) => event.currentTarget.select()}
            />
            <NoteBlock icon={<IconInfoCircle size={ICON_SIZES.button} />}>
              {`${t('invite.once', { days: INVITE_DAYS })}${added ? '' : ` ${t('invite.others', { name })}`}`}
            </NoteBlock>
          </>
        )}
        {added?.password != null && (
          <Fold title={t('invite.byPassword')}>
            <CopyCard
              rows={[
                {
                  value: added.signInName,
                  label: t('operator.copy'),
                  about: t('addPerson.signInName'),
                  field: t('addPerson.signInName'),
                },
                {
                  value: added.password,
                  label: t('operator.copy'),
                  about: t('addPerson.firstPassword'),
                  field: t('addPerson.firstPassword'),
                },
              ]}
            />
          </Fold>
        )}
      </Stack>
    </Dialog>
  );
}
