import { DEFAULT_FLOW } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/organisms/PageHeader';
import { useCopy } from '../copies';
import { Loaded } from '../frame/Loaded';
import type { PageProps } from '../page';
import { settingsAddress } from '../settingsGroups';
import { FlowView } from './FlowView';

/** The root's Settings > Statuses and rules: the company's own map, read only (credo changes it in the settings file). The page waits for the company's copy, so a company that set nothing is told so only once it is known. */
export function FlowSettings(page: PageProps) {
  const { t } = useTranslation();
  const copy = useCopy('list-fields', page);
  return (
    <Stack gap="lg">
      <PageHeader
        title={t('settings.group.flow.name')}
        subtitle={t('flow.readOnly')}
        back={{ href: settingsAddress(), children: t('settings.title') }}
      />
      <Loaded status={copy.status} onRetry={copy.reload}>
        <FlowView config={copy.data?.flow ?? DEFAULT_FLOW} />
      </Loaded>
    </Stack>
  );
}
