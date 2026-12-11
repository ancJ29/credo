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

/** What a whole page shows in the place of its body when its data is not a list or a record: loading, failed with a retry, forbidden, nothing, empty with an add and, under it, a hint of words and one link, or not found. Nothing and empty are drawn centred: the title over its grey line, then the add and the hint; given a `mark` (a list with nobody yet: the list’s icon) the empty state begins with it in a round pale mark of 64 px. Given `look="calm"` (the staff list's, on a phone) the centred block has 48 px above and below and 28 at the sides, its title at 18 and semibold in the text's ink, 12 under the mark, its words 6 under the title at 14 and its acts 18 under them. A failed load is an error message with a default-look retry under it, the rest a title over words, spoken as a status; the loader is named and with a least height. */
export function PageState({
  state,
  title,
  onRetry,
  add,
  hint,
  mark,
  look,
  children,
}: {
  state: 'loading' | 'failed' | 'forbidden' | 'nothing' | 'empty' | 'notFound';
  title?: string;
  onRetry?: () => void;
  add?: ReactNode;
  hint?: PageHint;
  mark?: ReactNode;
  look?: 'calm';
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
  const calm = look === 'calm' && centred;
  return (
    <Stack
      gap={calm ? 0 : SPACING.xs}
      role="status"
      align={centred ? 'center' : 'flex-start'}
      ta={centred ? 'center' : undefined}
      py={centred && !calm ? SPACING.lg : undefined}
      className={calm ? classes.calm : undefined}
      data-look={calm ? 'calm' : undefined}
    >
      {state === 'empty' && mark && (
        <span className={classes.mark} aria-hidden>
          {mark}
        </span>
      )}
      {title && (
        <Title
          {...TYPE.pageTitle}
          className={calm ? classes.title : undefined}
          style={calm ? { '--title-fz': 'var(--mantine-font-size-lg)' } : undefined}
        >
          {title}
        </Title>
      )}
      {children && (
        <Text {...TYPE.caption} className={calm ? classes.words : undefined}>
          {children}
        </Text>
      )}
      {state === 'empty' && add && (calm ? <div className={classes.acts}>{add}</div> : add)}
      {state === 'empty' && hint && (
        <Text {...TYPE.caption} className={calm ? classes.acts : undefined}>
          {hint.text}{' '}
          <Anchor component={Link} to={hint.to}>
            {hint.link}
          </Anchor>
        </Text>
      )}
    </Stack>
  );
}
