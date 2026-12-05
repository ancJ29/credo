import { can, type Language } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useState } from 'react';
import { ActionRow } from '../../components/atoms/ActionRow';
import { PageState } from '../../components/organisms/PageState';
import { useTranslation } from 'react-i18next';
import { cellsOf, LISTS, type ListKind } from '../../listSheet';
import { useCopy } from '../../copies';
import type { PageProps } from '../../page';
import { CopyAge } from '../../parts/CopyAge';
import { ListTable } from '../../parts/ListTable';
import { PageShell } from '../../parts/PageShell';
import { ActionButton } from '../../components/atoms/ActionButton';
import { PullMark } from '../../components/atoms/PullMark';
import { ListTitleRow } from '../../parts/ListTitleRow';
import { usePhone } from '../../usePhone';
import { usePull } from '../../usePull';

/**
 * The company's customers or products as the browser's copy of the list holds them, in code order,
 * drawn at once. From 768 the toolbar shows its age with a way to check it now, the root's way to
 * import more from Excel and an Add for whoever may edit orders; on a phone a pull checks it, its age shows only when it tells
 * something, no import is drawn and the Add is the title row's "+". Whoever may see orders has these pages (the root alone imports), and the
 * BFF checks the same on every call. A price is shown as the language writes a number.
 */
export function ListPage({ kind, ...page }: PageProps & { kind: ListKind }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const list = LISTS[kind];
  const loaded = useCopy(kind, page);
  const rows = loaded.data ? cellsOf(kind, loaded.data, language) : [];
  const onPhone = usePhone();
  const mayAdd = can(page.user, 'orders.canEdit');
  // A pull checks the copy: its mark stays until the check ends.
  const [pulled, setPulled] = useState(false);
  const refreshing = usePull(() => {
    setPulled(true);
    void loaded.check().finally(() => setPulled(false));
  }, onPhone);
  const body =
    rows.length === 0 ? (
      <PageState state="empty">{t(`lists.${kind}.empty`)}</PageState>
    ) : (
      <ListTable kind={kind} shown={list.shown} rows={rows} language={language} />
    );

  return (
    <PageShell
      title={t(`nav.${kind}`)}
      status={loaded.status}
      onRetry={loaded.reload}
      head={
        onPhone ? (
          <ListTitleRow
            title={t(`nav.${kind}`)}
            add={mayAdd ? { label: t(`lists.${kind}.newButton`), to: `/${kind}/new` } : undefined}
          />
        ) : undefined
      }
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
          {mayAdd && (
            <ActionButton meaning="main" to={`/${kind}/new`}>
              {t(`lists.${kind}.newButton`)}
            </ActionButton>
          )}
        </ActionRow>
      }
    >
      {onPhone ? (
        <Stack gap="xs">
          <PullMark offset={refreshing} checking={pulled} label={t('common.copyRefresh')} />
          {body}
          {loaded.checkedAt !== null && (
            <CopyAge
              checkedAt={loaded.checkedAt}
              failed={loaded.checkFailed}
              checking={loaded.checking}
              onRefresh={loaded.refresh}
              quiet
            />
          )}
        </Stack>
      ) : (
        body
      )}
    </PageShell>
  );
}
