import { Anchor, Center, Loader, Stack, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { SPACING, TYPE } from '../../design-system/tokens';
import { ActionButton } from '../atoms/ActionButton';
import { FormMessage } from '../molecules/FormMessage';
import classes from './PageState.module.css';

// A hint: the words before a link, the link's own words and where it leads.
type PageHint = { text: string; link: string; to: string };

/** What a whole page shows in the place of its body when its data is not a list or a record: loading, failed with a retry, forbidden, nothing, empty with an add and, under it, a hint of words and one link, or not found. Nothing and empty are drawn centred: the title over its grey line, then the add and the hint; given a `mark` (a list with nobody yet: the list’s icon) the empty state begins with it in a round pale mark of 64 px. A failed load is an error message with a default-look retry under it, the rest a title over words, spoken as a status; the loader is named and with a least height. */
export function PageState({
  state,
  title,
  onRetry,
  add,
  hint,
  mark,
  children,
}: {
  state: 'loading' | 'failed' | 'forbidden' | 'nothing' | 'empty' | 'notFound';
  title?: string;
  onRetry?: () => void;
  add?: ReactNode;
  hint?: PageHint;
  mark?: ReactNode;
  children?: string;
}) {
  const { t } = useTranslation();
  if (state === 'loading') {
    return (
      <Center mih={240}>
        <Loader aria-label={t('common.loading')} />
      </Center>
    );
  }
  if (state === 'failed') {
    return (
      <Stack align="flex-start">
        <FormMessage kind="error">{children ?? t('common.loadFailed')}</FormMessage>
        {onRetry && (
          <ActionButton meaning="other" onClick={onRetry}>
            {t('common.retry')}
          </ActionButton>
        )}
      </Stack>
    );
  }
  const centred = state === 'empty' || state === 'nothing';
  return (
    <Stack
      gap={SPACING.xs}
      role="status"
      align={centred ? 'center' : 'flex-start'}
      ta={centred ? 'center' : undefined}
      py={centred ? SPACING.lg : undefined}
    >
      {state === 'empty' && mark && (
        <span className={classes.mark} aria-hidden>
          {mark}
        </span>
      )}
      {title && <Title {...TYPE.pageTitle}>{title}</Title>}
      {children && <Text {...TYPE.caption}>{children}</Text>}
      {state === 'empty' && add}
      {state === 'empty' && hint && (
        <Text {...TYPE.caption}>
          {hint.text}{' '}
          <Anchor component={Link} to={hint.to}>
            {hint.link}
          </Anchor>
        </Text>
      )}
    </Stack>
  );
}
