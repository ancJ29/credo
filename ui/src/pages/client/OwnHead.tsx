import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Box } from '@mantine/core';
import { TitleRow } from '../../components/molecules/TitleRow';
import { PageHeader } from '../../components/organisms/PageHeader';

/** The head of a signed-in person's own page (the password, the passkeys, the add of one): on a phone the title row with the way back to More, the page's main icon act at its end, over the title; on a PC the title with its act beside it. */
export function OwnHead({
  title,
  phoneAct,
  act,
}: {
  title: string;
  /** The page's icon act on a phone, the last in the title row. */
  phoneAct?: ReactNode;
  /** The page's act on a PC, beside the title. */
  act?: ReactNode;
}) {
  const { t } = useTranslation();
  // Both heads are drawn and the stylesheet hides one, so the first paint is already the right one.
  return (
    <>
      <Box hiddenFrom="sm">
        <TitleRow
          back={{ to: '/more', label: t('nav.more'), words: t('nav.more') }}
          acts={phoneAct}
        />
        <PageHeader title={title} />
      </Box>
      <Box visibleFrom="sm">
        <PageHeader title={title} actions={act} />
      </Box>
    </>
  );
}
