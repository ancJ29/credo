import { flowOfLine, type Language } from '@credo/shared';
import { Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { giveActOf } from '../flow';
import { PageHeader } from '../components/organisms/PageHeader';
import { Loaded } from '../frame/Loaded';
import { type PageProps, useLoad } from '../page';
import { FlowSetup } from './FlowSetup';
import { useSectionBack } from './sectionBack';
import { useStepEditor } from './useStepEditor';
import { useWhoPresses } from './WhoPresses';

/** The root's Settings > the order's steps: the company's line, each step's name, button and colour set in its own sheet. The page reads the line on its own route, so a stored line the check refuses is read with its reason. Each step says who may press it (`useWhoPresses`). */
export function FlowSettings(page: PageProps) {
  const { api } = page;
  const { t, i18n } = useTranslation();
  const loaded = useLoad(['flow-setup'], () => api.getFlowSetup(), page);
  const head = { title: t('settings.group.flow.name'), back: useSectionBack() };
  const doc = loaded.data;
  const who = useWhoPresses(
    page,
    doc ? flowOfLine(doc.line) : undefined,
    doc ? giveActOf(doc.line, i18n.language as Language) : undefined,
  );
  const step = useStepEditor({
    doc,
    put: loaded.put,
    save: (request) => api.saveFlowSetup(request),
    languages: page.languages,
    listed: who.listed,
    stepsListed: who.stepsListed,
    stockKept: page.stockKept,
    onSignedOut: page.onSignedOut,
    onForbidden: page.onForbidden,
  });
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
            stockKept={page.stockKept !== false}
            under={who.under}
            onEdit={step.edit}
            onAdd={step.add}
            onReset={step.reset}
          />
        )}
      </Loaded>
      {who.sheet}
      {step.sheet}
    </Stack>
  );
}
