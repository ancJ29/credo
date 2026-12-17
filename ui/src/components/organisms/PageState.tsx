import { Anchor, Center, Loader, Stack, Text, Title } from '@mantine/core';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PHONE_QUERY, SPACING, TYPE } from '../../design-system/tokens';
import { useMatches } from '../../useMatches';
import { ActionButton } from '../atoms/ActionButton';
import { FormMessage } from '../molecules/FormMessage';
import classes from './PageState.module.css';

// A hint: the words before a link, the link's own words and where it leads.
type PageHint = { text: string; link: string; to: string };

/** See its gallery entry. */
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
  const onPhone = useMatches(null, PHONE_QUERY);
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
  const phone = onPhone && centred;
  return (
    <Stack
      gap={phone ? 0 : SPACING.xs}
      role="status"
      align={centred ? 'center' : 'flex-start'}
      ta={centred ? 'center' : undefined}
      py={centred && !phone ? SPACING.lg : undefined}
      className={phone ? classes.phone : undefined}
    >
      {state === 'empty' && mark && (
        <span className={classes.mark} aria-hidden>
          {mark}
        </span>
      )}
      {title && (
        <Title
          {...(phone ? TYPE.stateTitle : TYPE.pageTitle)}
          className={phone ? classes.title : undefined}
        >
          {title}
        </Title>
      )}
      {children && (
        <Text {...TYPE.caption} className={phone ? classes.words : undefined}>
          {children}
        </Text>
      )}
      {state === 'empty' && add && (phone ? <div className={classes.acts}>{add}</div> : add)}
      {state === 'empty' && hint && (
        <Text {...TYPE.caption} className={phone ? classes.acts : undefined}>
          {hint.text}{' '}
          <Anchor component={Link} to={hint.to}>
            {hint.link}
          </Anchor>
        </Text>
      )}
    </Stack>
  );
}
