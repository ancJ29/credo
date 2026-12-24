import {
  type FlowConfig,
  type Language,
  pressRight,
  type PressList,
  type PressesDoc,
  type StaffSetup,
  statusWord,
} from '@credo/shared';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Api } from '../api';
import { useStateWord } from '../flow';
import type { FlowStep } from '../flowView';
import { useSave } from '../useSave';
import { pressWords, stepAsk, stepNotes, whoCounted } from '../whoPresses';
import { StepLine, StepPeople } from './StepPeople';

type Kind = 'order' | 'request';
type Asked = { key: string; title: string; record: Kind };

/**
 * Who presses each step, on the console's page of a company's statuses: each step's line and the sheet it
 * opens, by departments, for the operator has no staff to name. The people a list already names, and leaves
 * out, are counted and kept. A save sends the lists whole over the version read, as the root's page does.
 */
export function useClientPresses({
  api,
  code,
  flow,
  departments,
  doc,
  put,
  onSignedOut,
}: {
  api: Api;
  code: string;
  flow: FlowConfig;
  departments: StaffSetup['departments'];
  doc: PressesDoc;
  put: (doc: PressesDoc) => void;
  onSignedOut: () => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.language as Language;
  const stateWord = useStateWord();
  const write = useSave<PressesDoc>({ onSignedOut }, { refusedOn400: true });
  const [asked, setAsked] = useState<Asked | null>(null);

  const under = (kind: string, step: FlowStep): ReactNode => {
    const of = kind as Kind;
    const ask = stepAsk(flow, of, step);
    if (!ask) return null;
    const { driver, alsoGives } = stepNotes(ask, doc.presses, t);
    const { key, press } = ask;
    if (!key || !press) {
      return <StepLine who={ask.auto ? t('flow.who.auto') : undefined} notes={driver} />;
    }
    const list = doc.presses[key];
    const { who, nobodyLeft } = whoCounted(list, departments, t);
    const name = statusWord(flow, kind, step.key, language) ?? stateWord(step.key);
    const open = () => {
      write.clear();
      setAsked({
        key,
        record: pressRight(press).sees === 'deliveries.canView' ? 'request' : 'order',
        title: t('flow.who.title', {
          button: pressWords(flow, of, step, press, { t, language, name }),
        }),
      });
    };
    return (
      <StepLine
        who={who}
        notes={[...(nobodyLeft ? [t('flow.who.nobodyLeft')] : []), ...driver, ...alsoGives]}
        // a company with no department has nothing to choose, unless a list is there to take off
        onOpen={departments.length === 0 && list === undefined ? undefined : open}
      />
    );
  };

  const save = async (list: PressList | undefined, at: string) => {
    const { [at]: _was, ...others } = doc.presses;
    const presses = list ? { ...others, [at]: list } : others;
    const done = await write.run(
      () => api.setClientPresses(code, { presses, version: doc.version }),
      (current) => current && put(current),
    );
    if (done) {
      put(done.doc);
      setAsked(null);
    }
  };

  const sheet = asked && (
    <StepPeople
      key={asked.key}
      title={asked.title}
      record={asked.record}
      departments={departments}
      people={[]}
      kept
      list={doc.presses[asked.key]}
      busy={write.busy}
      problem={
        write.outcome === null
          ? undefined
          : t(write.outcome.kind === 'conflict' ? 'setup.conflict' : 'setup.saveFailed')
      }
      onSave={(list) => void save(list, asked.key)}
      onClose={() => setAsked(null)}
    />
  );

  return { under, sheet };
}
