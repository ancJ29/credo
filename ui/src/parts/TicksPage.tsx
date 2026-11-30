import type { ReactNode, SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '../components/atoms/ActionButton';
import { ActionRow } from '../components/molecules/ActionRow';
import { FormMessage } from '../components/molecules/FormMessage';
import { Panel } from '../components/organisms/Panel';
import { PageShell } from './PageShell';

/**
 * A page of ticks saved on one button, as the operator draws the staff record's items and a
 * company's sign-in methods: the way back above the title, the intro as its subtitle, what the last
 * save said, then the ticks in one panel over the save and a cancel that goes back. The ticks are
 * the caller's, and so are the words.
 */
export function TicksPage({
  title,
  intro,
  back,
  message,
  saveLabel,
  busy,
  onSubmit,
  children,
}: {
  title: string;
  intro: string;
  back: { href: string; children: string };
  /** What the last save said, in a message above the ticks; none draws none. */
  message?: { kind: 'success' | 'error' | 'warning'; text: string };
  saveLabel: string;
  busy: boolean;
  onSubmit: (event: SubmitEvent) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <PageShell title={title} subtitle={intro} back={back} status="ready">
      <>
        {message && <FormMessage kind={message.kind}>{message.text}</FormMessage>}
        <form onSubmit={onSubmit}>
          <Panel>
            {children}
            <ActionRow>
              <ActionButton meaning="main" submit busy={busy}>
                {saveLabel}
              </ActionButton>
              <ActionButton meaning="other" to={back.href}>
                {t('parts.cancel')}
              </ActionButton>
            </ActionRow>
          </Panel>
        </form>
      </>
    </PageShell>
  );
}
