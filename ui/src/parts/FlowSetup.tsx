import type { ClientFlowReply } from '@credo/shared';
import { Stack } from '@mantine/core';
import type { ComponentProps, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FormMessage } from '../components/molecules/FormMessage';
import { PageHeader, type WayBack } from '../components/organisms/PageHeader';
import { FlowView } from './FlowView';

/** The reason a stored line is refused, in the words of the settings file: the reply names it as `<reason> at <where>`. */
function Refused({ problem }: { problem: string }) {
  const { t } = useTranslation();
  const [why, at = ''] = problem.split(' at ');
  return (
    <FormMessage kind="error">
      {t('settings.file.flow', {
        why: t(`settings.file.flowWhy.${why}`, { defaultValue: why }),
        at,
      })}
    </FormMessage>
  );
}

/**
 * A company's steps, read, for the root's app and credo's console alike: the head, the reason a stored line is
 * refused, then the line as one path. The caller reads the line.
 */
export function FlowSetup({
  head,
  doc,
  keys = false,
  stockKept = true,
  under,
  onEdit,
  onAdd,
  onReset,
  children,
}: {
  head: { title: string; back?: WayBack; tag?: string | undefined };
  doc: ClientFlowReply;
  /** Each status's key beside its word, for the one who writes the file (the console). */
  keys?: boolean;
  /** Whether the company keeps stock; where it does not, the page names no goods. Kept where the page does not know (the console). */
  stockKept?: boolean;
  /** A line under each step of the read page; none where the page adds none. */
  under?: ComponentProps<typeof FlowView>['under'];
  /** Opens a step's sheet; none draws no press on the steps. */
  onEdit?: ComponentProps<typeof FlowView>['onEdit'];
  onAdd?: () => void;
  onReset?: () => void;
  /** Drawn under the path. */
  children?: ReactNode;
}) {
  return (
    <Stack gap="lg">
      <PageHeader title={head.title} tag={head.tag} back={head.back} />
      {doc.problem !== undefined && <Refused problem={doc.problem} />}
      <FlowView
        line={doc.line}
        keys={keys}
        stockKept={stockKept}
        under={under}
        onEdit={onEdit}
        onAdd={onAdd}
        onReset={onReset}
      />
      {children}
    </Stack>
  );
}
