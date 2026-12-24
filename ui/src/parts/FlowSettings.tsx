import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/organisms/PageHeader';
import { Loaded } from '../frame/Loaded';
import { type PageProps, useLoad } from '../page';
import { useStaff } from '../sees';
import { FlowSetup } from './FlowSetup';
import { useSectionBack } from './sectionBack';
import { useWhoPresses } from './WhoPresses';

/** The root's Settings > Statuses and rules: the company's own map, read, and changed at "Edit". The page reads the config on its own route, with the version a save goes out over, so a stored config the check refuses is read with its reason and can be saved over. Each step says who may press it (`useWhoPresses`). */
export function FlowSettings(page: PageProps) {
  const { api } = page;
  const { t } = useTranslation();
  const loaded = useLoad(['flow-setup'], () => api.getFlowSetup(), page);
  const head = { title: t('settings.group.flow.name'), back: useSectionBack() };
  const doc = loaded.data;
  const who = useWhoPresses(page, doc?.flow);
  // the departments a status may name as whose turn it is, from the staff's copy; none while it has not answered
  const departments = useStaff(page).data?.setup.departments ?? [];
  return (
    <Stack gap="lg">
      {/* The page draws its own head; until the config reads (or when it fails to), this one keeps the way back. */}
      {!doc && <PageHeader {...head} />}
      <Loaded
        status={doc ? who.status : loaded.status}
        onRetry={() => {
          loaded.reload();
          who.reload();
        }}
      >
        {doc && who.ready && (
          <FlowSetup
            head={head}
            doc={doc}
            languages={page.languages}
            departments={departments}
            stockKept={page.stockKept !== false}
            under={who.under}
            limited={who.limited}
            page={page}
            save={(request) => api.saveFlowSetup(request)}
            put={loaded.put}
          />
        )}
      </Loaded>
      {who.sheet}
    </Stack>
  );
}
