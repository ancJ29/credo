import { can, type Language } from '@credo/shared';
import {} from '@mantine/core';
import { ActionRow } from '../../components/molecules/ActionRow';
import { PageState } from '../../components/organisms/PageState';
import { useTranslation } from 'react-i18next';
import { cellsOf, LISTS, type ListKind } from '../../listSheet';
import { useCopy } from '../../copies';
import type { PageProps } from '../../page';
import { CopyAge } from '../../parts/CopyAge';
import { ListTable } from '../../parts/ListTable';
import { PageShell } from '../../parts/PageShell';
import { ActionButton } from '../../components/atoms/ActionButton';

/**
 * The company's customers or products as the browser's copy of the list holds them, in code order,
 * drawn at once with its age and a way to check it now, with the root's way to
 * import more from Excel and an Add for whoever may edit orders. Whoever may see orders has these pages (the root alone imports), and the
 * BFF checks the same on every call. A price is shown as the language writes a number.
 */
export function ListPage({ kind, ...page }: PageProps & { kind: ListKind }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const list = LISTS[kind];
  const loaded = useCopy(kind, page);
  const rows = loaded.data ? cellsOf(kind, loaded.data, language) : [];

  return (
    <PageShell
      title={t(`nav.${kind}`)}
      status={loaded.status}
      onRetry={loaded.reload}
      actions={
        <ActionRow>
          {loaded.checkedAt !== null && (
            <CopyAge
              checkedAt={loaded.checkedAt}
              failed={loaded.checkFailed}
              checking={loaded.checking}
              onRefresh={loaded.refresh}
            />
          )}
          {page.user.root && (
            <ActionButton meaning="other" to={`/${kind}/import`}>
              {t('lists.import')}
            </ActionButton>
          )}
          {can(page.user, 'orders.canEdit') && (
            <ActionButton meaning="main" to={`/${kind}/new`}>
              {t(`lists.${kind}.newButton`)}
            </ActionButton>
          )}
        </ActionRow>
      }
    >
      {rows.length === 0 ? (
        <PageState state="empty">{t(`lists.${kind}.empty`)}</PageState>
      ) : (
        <ListTable kind={kind} shown={list.shown} rows={rows} language={language} />
      )}
    </PageShell>
  );
}
